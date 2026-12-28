import { createHash } from 'crypto';
import type { WebPodcast } from './podcastDeduplicator';
import { fetchAndParsePodcastRss } from '../rssParser';
import { mapRawCategoryToTurkishId, sanitizeEpisodeTimestamp } from '../../utils/podcastCategories';
import { normalizeTurkishText, calculateRelevanceScore, turkishIncludes } from '../../utils/turkishSearch';

export interface IndexedEpisode {
  /** Stable key: `${showId}::${stableGuidHash}` — never includes volatile signed query params */
  id: string;
  showId: string;
  showTitle: string;
  showPublisher: string;
  showCoverUrl: string;
  feedUrl: string;
  language: string;
  categories: string[];
  normalizedCategories: string[];
  title: string;
  description: string;
  audioUrl: string;
  durationSeconds: number;
  publishedDate: string;
  pubDateMillis: number;
  indexedAt: number;
}

export interface FeedFreshnessMeta {
  feedUrl: string;
  showId: string;
  etag?: string;
  lastModified?: string;
  lastSuccessfulRefreshAt: number;
  lastAttemptAt: number;
  lastVerifiedEpisodeDate: number;
  errorCount: number;
  ttlMs: number;
  episodeCount: number;
}

/**
 * Strip signed/volatile query parameters so an episode keeps a stable ID
 * even when CDN tokens rotate (e.g. CloudFront/Megaphone/Spotify signatures).
 */
export function computeStableEpisodeKey(showId: string, rawGuid?: string, audioUrl?: string): string {
  let seed = (rawGuid || '').trim();
  if (!seed && audioUrl) {
    try {
      const u = new URL(audioUrl.trim());
      seed = `${u.hostname.toLowerCase()}${u.pathname}`;
    } catch {
      seed = audioUrl.split('?')[0].trim();
    }
  }
  if (!seed) seed = `${showId}-unknown`;
  const digest = createHash('sha1').update(seed.toLowerCase()).digest('hex').slice(0, 16);
  return `${showId}::${digest}`;
}

const FREQUENT_TTL_MS = 20 * 60 * 1000; // 20 min for frequently updated / top feeds
const DEFAULT_TTL_MS = 60 * 60 * 1000;  // 60 min for standard feeds
const MAX_INDEXED_EPISODES = 2500;

const episodeStore = new Map<string, IndexedEpisode>();
const feedMetaStore = new Map<string, FeedFreshnessMeta>();
const inFlightRefreshes = new Map<string, Promise<boolean>>();

let lastIndexUpdatedAt = 0;

export function getFeedFreshnessMeta(feedUrl: string): FeedFreshnessMeta | undefined {
  return feedMetaStore.get(feedUrl.trim().toLowerCase());
}

export function getAllFeedFreshnessStats() {
  return {
    trackedFeeds: feedMetaStore.size,
    indexedEpisodes: episodeStore.size,
    lastIndexUpdatedAt,
    freshFeeds: Array.from(feedMetaStore.values()).filter((m) => m.lastSuccessfulRefreshAt > 0).length,
    errorFeeds: Array.from(feedMetaStore.values()).filter((m) => m.errorCount > 0).length,
  };
}

export function upsertEpisodesForShow(
  show: Pick<WebPodcast, 'id' | 'title' | 'author' | 'image' | 'feedUrl' | 'language' | 'categories'>,
  episodes: Array<{
    id?: string;
    guid?: string;
    title: string;
    description: string;
    audioUrl: string;
    durationSeconds: number;
    publishedDate: string;
    pubDateMillis: number;
    coverUrl?: string;
  }>
): number {
  const now = Date.now();
  const normalizedCategories = mapRawCategoryToTurkishId(show.categories);
  let newestVerified = 0;
  let count = 0;

  for (const ep of episodes) {
    if (!ep.title || !ep.audioUrl) continue;
    const stableId = computeStableEpisodeKey(show.id, ep.guid || ep.id, ep.audioUrl);
    const verifiedTs = sanitizeEpisodeTimestamp(ep.pubDateMillis);
    if (verifiedTs > newestVerified) newestVerified = verifiedTs;

    episodeStore.set(stableId, {
      id: stableId,
      showId: show.id,
      showTitle: show.title,
      showPublisher: show.author || show.title,
      showCoverUrl: ep.coverUrl || show.image || '',
      feedUrl: show.feedUrl,
      language: show.language || 'tr',
      categories: show.categories || [],
      normalizedCategories,
      title: ep.title.trim(),
      description: (ep.description || '').slice(0, 600),
      audioUrl: ep.audioUrl,
      durationSeconds: Number.isFinite(ep.durationSeconds) && ep.durationSeconds > 0 ? Math.round(ep.durationSeconds) : 0,
      publishedDate: verifiedTs > 0 ? ep.publishedDate : '',
      pubDateMillis: verifiedTs,
      indexedAt: now,
    });
    count++;
  }

  // Bound memory growth cleanly: prune oldest indexed items beyond cap
  if (episodeStore.size > MAX_INDEXED_EPISODES) {
    const entries = Array.from(episodeStore.entries()).sort(
      (a, b) => (b[1].pubDateMillis || 0) - (a[1].pubDateMillis || 0)
    );
    episodeStore.clear();
    for (let i = 0; i < Math.min(entries.length, MAX_INDEXED_EPISODES); i++) {
      episodeStore.set(entries[i][0], entries[i][1]);
    }
  }

  lastIndexUpdatedAt = now;
  return newestVerified;
}

/**
 * Refresh a single RSS feed using conditional ETag / Last-Modified headers,
 * staggered TTL, and separate tracking of lastSuccessfulRefreshAt vs lastVerifiedEpisodeDate.
 */
export async function refreshSingleFeedIfStale(
  show: WebPodcast,
  options: { force?: boolean; frequent?: boolean; timeoutMs?: number } = {}
): Promise<boolean> {
  if (!show.feedUrl) return false;
  const key = show.feedUrl.trim().toLowerCase();
  const now = Date.now();
  const existing = feedMetaStore.get(key);
  const ttlMs = options.frequent ? FREQUENT_TTL_MS : DEFAULT_TTL_MS;

  if (!options.force && existing && existing.lastAttemptAt > 0 && (now - existing.lastAttemptAt) < existing.ttlMs) {
    return existing.lastSuccessfulRefreshAt > 0;
  }

  const pending = inFlightRefreshes.get(key);
  if (pending) return pending;

  const task = (async () => {
    const meta: FeedFreshnessMeta = existing || {
      feedUrl: show.feedUrl,
      showId: show.id,
      lastSuccessfulRefreshAt: 0,
      lastAttemptAt: now,
      lastVerifiedEpisodeDate: 0,
      errorCount: 0,
      ttlMs,
      episodeCount: 0,
    };
    meta.lastAttemptAt = now;
    meta.ttlMs = ttlMs;
    feedMetaStore.set(key, meta);

    try {
      const result = await fetchAndParsePodcastRss(show.feedUrl, {
        etag: meta.etag,
        lastModified: meta.lastModified,
        timeoutMs: options.timeoutMs || 5500,
      });

      if (result.notModified) {
        meta.lastSuccessfulRefreshAt = Date.now();
        meta.errorCount = 0;
        feedMetaStore.set(key, meta);
        return true;
      }

      if (result.success && result.episodes.length > 0) {
        const newest = upsertEpisodesForShow(show, result.episodes.slice(0, 25));
        meta.lastSuccessfulRefreshAt = Date.now();
        meta.errorCount = 0;
        meta.episodeCount = result.episodes.length;
        if (newest > 0) {
          meta.lastVerifiedEpisodeDate = newest;
          show.releaseDateMillis = newest;
          show.latestEpisodeDate = new Date(newest).toISOString();
        }
        if (result.etag) meta.etag = result.etag;
        if (result.lastModified) meta.lastModified = result.lastModified;
        feedMetaStore.set(key, meta);
        return true;
      }

      meta.errorCount += 1;
      // Exponential backoff on failing feeds so we never hammer dead RSS hosts
      meta.ttlMs = Math.min(6 * 60 * 60 * 1000, ttlMs * Math.pow(2, Math.min(meta.errorCount, 3)));
      feedMetaStore.set(key, meta);
      return false;
    } catch {
      meta.errorCount += 1;
      meta.ttlMs = Math.min(6 * 60 * 60 * 1000, ttlMs * Math.pow(2, Math.min(meta.errorCount, 3)));
      feedMetaStore.set(key, meta);
      return false;
    } finally {
      inFlightRefreshes.delete(key);
    }
  })();

  inFlightRefreshes.set(key, task);
  return task;
}

/**
 * Staggered background-safe batch sync for top/stale feeds with bounded concurrency.
 * Never scans hundreds of feeds on every request.
 */
export async function syncStaleTopFeeds(
  shows: WebPodcast[],
  options: { maxFeeds?: number; concurrency?: number; timeoutMs?: number } = {}
): Promise<number> {
  const maxFeeds = options.maxFeeds ?? 8;
  const concurrency = options.concurrency ?? 4;
  const now = Date.now();

  const stale = shows
    .filter((s) => Boolean(s.feedUrl))
    .filter((s) => {
      const meta = feedMetaStore.get(s.feedUrl.trim().toLowerCase());
      if (!meta) return true;
      return (now - meta.lastAttemptAt) >= meta.ttlMs;
    })
    .slice(0, maxFeeds);

  if (stale.length === 0) return 0;

  let refreshed = 0;
  let cursor = 0;

  const workers = Array.from({ length: Math.min(concurrency, stale.length) }, async () => {
    while (cursor < stale.length) {
      const show = stale[cursor++];
      const ok = await refreshSingleFeedIfStale(show, {
        frequent: true,
        timeoutMs: options.timeoutMs ?? 4000,
      });
      if (ok) refreshed++;
    }
  });

  await Promise.all(workers);
  return refreshed;
}

export interface EpisodeSearchQueryOptions {
  query: string;
  sort?: 'relevant' | 'newest';
  duration?: 'all' | 'short' | 'medium' | 'long';
  date?: 'all' | '7d' | '30d' | '1y';
  category?: string;
  language?: string;
  limit?: number;
  offset?: number;
}

export interface EpisodeSearchResult {
  items: IndexedEpisode[];
  total: number;
  limit: number;
  offset: number;
  indexedShows: number;
  indexedEpisodes: number;
  lastUpdatedAt: number;
}

/**
 * Searches the shared in-memory episode index (never fetches hundreds of feeds live).
 * Handles Turkish normalization and hyphenated terms (e.g., "S-400" / "s400", "yapay zekâ").
 */
export function searchIndexedEpisodes(options: EpisodeSearchQueryOptions): EpisodeSearchResult {
  const rawQuery = (options.query || '').trim();
  const limit = Math.max(1, Math.min(60, options.limit || 25));
  const offset = Math.max(0, options.offset || 0);
  const sort = options.sort === 'newest' ? 'newest' : 'relevant';
  const duration = options.duration || 'all';
  const dateFilter = options.date || 'all';
  const categoryFilter = (options.category || 'all').toLowerCase().trim();
  const langFilter = (options.language || 'all').toLowerCase().trim();

  const indexedShows = new Set(Array.from(episodeStore.values()).map((e) => e.showId)).size;

  if (!rawQuery) {
    return {
      items: [],
      total: 0,
      limit,
      offset,
      indexedShows,
      indexedEpisodes: episodeStore.size,
      lastUpdatedAt: lastIndexUpdatedAt,
    };
  }

  const now = Date.now();
  const minDateMs =
    dateFilter === '7d'
      ? now - 7 * 24 * 60 * 60 * 1000
      : dateFilter === '30d'
      ? now - 30 * 24 * 60 * 60 * 1000
      : dateFilter === '1y'
      ? now - 365 * 24 * 60 * 60 * 1000
      : 0;

  const normQueryNoPunct = normalizeTurkishText(rawQuery).replace(/[\s-]+/g, '');

  const scored: Array<{ ep: IndexedEpisode; score: number }> = [];

  for (const ep of episodeStore.values()) {
    if (minDateMs > 0 && (!ep.pubDateMillis || ep.pubDateMillis < minDateMs)) continue;

    if (duration === 'short' && (ep.durationSeconds <= 0 || ep.durationSeconds > 15 * 60)) continue;
    if (duration === 'medium' && (ep.durationSeconds <= 15 * 60 || ep.durationSeconds > 45 * 60)) continue;
    if (duration === 'long' && ep.durationSeconds <= 45 * 60) continue;

    if (categoryFilter && categoryFilter !== 'all') {
      const catMatch =
        ep.normalizedCategories.includes(categoryFilter) ||
        ep.categories.some((c) => turkishIncludes(c, categoryFilter));
      if (!catMatch) continue;
    }

    if (langFilter && langFilter !== 'all') {
      if (!(ep.language || '').toLowerCase().startsWith(langFilter)) continue;
    }

    let score = calculateRelevanceScore(
      ep.title,
      ep.showTitle,
      ep.categories.join(' '),
      ep.description,
      rawQuery
    );

    // Extra hyphen/space-insensitive match for terms like "S-400" vs "S400"
    if (score === 0 && normQueryNoPunct.length >= 3) {
      const haystack = normalizeTurkishText(`${ep.title} ${ep.description} ${ep.showTitle}`).replace(/[\s-]+/g, '');
      if (haystack.includes(normQueryNoPunct)) {
        score = 350;
      }
    }

    if (score > 0) {
      scored.push({ ep, score });
    }
  }

  if (sort === 'newest') {
    scored.sort((a, b) => {
      const diff = (b.ep.pubDateMillis || 0) - (a.ep.pubDateMillis || 0);
      if (diff !== 0) return diff;
      return b.score - a.score;
    });
  } else {
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.ep.pubDateMillis || 0) - (a.ep.pubDateMillis || 0);
    });
  }

  const total = scored.length;
  const items = scored.slice(offset, offset + limit).map((s) => s.ep);

  return {
    items,
    total,
    limit,
    offset,
    indexedShows,
    indexedEpisodes: episodeStore.size,
    lastUpdatedAt: lastIndexUpdatedAt,
  };
}

/**
 * Generates a lightweight short snippet centered around the matched query term.
 */
export function buildEpisodeSnippet(description: string, query: string, maxLen = 150): string {
  const clean = (description || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;

  const normDesc = normalizeTurkishText(clean);
  const normQ = normalizeTurkishText(query);
  const idx = normQ ? normDesc.indexOf(normQ) : -1;
  if (idx < 0) {
    return `${clean.slice(0, maxLen).trim()}…`;
  }
  const start = Math.max(0, idx - 45);
  const end = Math.min(clean.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

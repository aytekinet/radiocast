import { CURATED_TURKISH_PODCASTS } from '../../data/curatedTurkishPodcasts';
import GENERATED_CATALOG from '../../data/generatedPodcastCatalog.json';
import { fetchPodcastIndexTrending, fetchPodcastIndexRecent, searchPodcastIndexByTerm } from './podcastIndexClient';
import { fetchApplePodcastsByKeyword } from './applePodcastClient';
import { buildUnifiedPodcastCatalog, WebPodcast } from './podcastDeduplicator';
import { syncStaleTopFeeds, getFeedFreshnessMeta } from './episodeIndexService';
import { getFromCache, setToCache } from '../cache';
import { turkishIncludes } from '../../utils/turkishSearch';
import { matchesPodcastCategory, sanitizeEpisodeTimestamp } from '../../utils/podcastCategories';

let globalCatalogMemory: WebPodcast[] = [];
let lastCatalogBuildTime = 0;
let lastFeedSyncAt = 0;
const CATALOG_REBUILD_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes
const FEED_SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes staggered top-feed sync

function getStaticBaseCatalog(): WebPodcast[] {
  return buildUnifiedPodcastCatalog(
    CURATED_TURKISH_PODCASTS,
    [],
    GENERATED_CATALOG as any[]
  );
}

function applyVerifiedDatesAndSort(catalog: WebPodcast[]): WebPodcast[] {
  for (const show of catalog) {
    const meta = show.feedUrl ? getFeedFreshnessMeta(show.feedUrl) : undefined;
    if (meta && meta.lastVerifiedEpisodeDate > 0) {
      const safe = sanitizeEpisodeTimestamp(meta.lastVerifiedEpisodeDate);
      if (safe > 0) {
        show.lastVerifiedEpisodeDate = safe;
        show.releaseDateMillis = safe;
        show.latestEpisodeDate = new Date(safe).toISOString();
      }
    } else {
      show.releaseDateMillis = sanitizeEpisodeTimestamp(show.releaseDateMillis);
    }
  }
  return [...catalog].sort((a, b) => (b.releaseDateMillis || 0) - (a.releaseDateMillis || 0));
}

export async function getOrBuildPodcastCatalog(forceRefresh = false): Promise<WebPodcast[]> {
  const now = Date.now();
  if (!forceRefresh && globalCatalogMemory.length > 0 && (now - lastCatalogBuildTime) < CATALOG_REBUILD_INTERVAL_MS) {
    // Opportunistically refresh stale top feeds in staggered bursts (non-blocking if recent)
    if ((now - lastFeedSyncAt) >= FEED_SYNC_INTERVAL_MS) {
      lastFeedSyncAt = now;
      syncStaleTopFeeds(globalCatalogMemory, { maxFeeds: 6, concurrency: 3, timeoutMs: 3500 }).catch(() => {});
    }
    return applyVerifiedDatesAndSort(globalCatalogMemory);
  }

  const cached = getFromCache<WebPodcast[]>('podcast_global_catalog_v4');
  if (!forceRefresh && cached && Array.isArray(cached) && cached.length > 0) {
    globalCatalogMemory = cached;
    lastCatalogBuildTime = now;
    return applyVerifiedDatesAndSort(globalCatalogMemory);
  }

  // Pre-seed memory with static base catalog so calls never return empty or timeout
  globalCatalogMemory = getStaticBaseCatalog();
  lastCatalogBuildTime = now;

  try {
    const fetchPromise = Promise.allSettled([
      fetchPodcastIndexTrending('tr', 60),
      fetchPodcastIndexRecent('tr', 60)
    ]);

    const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500));
    const result = await Promise.race([fetchPromise, timeoutPromise]);

    if (Array.isArray(result)) {
      const piTrending = result[0]?.status === 'fulfilled' ? result[0].value : [];
      const piRecent = result[1]?.status === 'fulfilled' ? result[1].value : [];

      if (piTrending.length > 0 || piRecent.length > 0) {
        const unifiedCatalog = buildUnifiedPodcastCatalog(
          CURATED_TURKISH_PODCASTS,
          [...piTrending, ...piRecent],
          GENERATED_CATALOG as any[]
        );
        if (unifiedCatalog.length > 0) {
          globalCatalogMemory = unifiedCatalog;
        }
      }
    }
  } catch (err) {
    console.warn('[podcast-catalog] Remote build error, using static catalog base:', err);
  }

  // Kick off staggered RSS verification & episode indexing for top curated feeds
  if (forceRefresh || (now - lastFeedSyncAt) >= FEED_SYNC_INTERVAL_MS) {
    lastFeedSyncAt = now;
    const priorityShows = [
      ...globalCatalogMemory.filter((s) => s.sources.includes('curated')),
      ...globalCatalogMemory.filter((s) => !s.sources.includes('curated')),
    ];
    if (forceRefresh) {
      await syncStaleTopFeeds(priorityShows, { maxFeeds: 12, concurrency: 4, timeoutMs: 4500 }).catch(() => {});
    } else {
      syncStaleTopFeeds(priorityShows, { maxFeeds: 6, concurrency: 3, timeoutMs: 3500 }).catch(() => {});
    }
  }

  const sorted = applyVerifiedDatesAndSort(globalCatalogMemory);
  setToCache('podcast_global_catalog_v4', sorted, CATALOG_REBUILD_INTERVAL_MS);
  return sorted;
}

export async function queryPodcastCatalogPage(options: {
  limit?: number;
  offset?: number;
  category?: string;
  query?: string;
  sort?: 'newest' | 'editorial' | 'az';
}): Promise<{
  items: WebPodcast[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}> {
  const limit = Math.max(1, Math.min(100, options.limit || 50));
  const offset = Math.max(0, options.offset || 0);
  const category = (options.category || 'all').toLowerCase().trim();
  const searchQ = (options.query || '').trim();
  const sort = options.sort || 'newest';

  const fullCatalog = [...(await getOrBuildPodcastCatalog())];

  // If search query provided and yields low results in catalog, query remote sources dynamically
  if (searchQ && searchQ.toLowerCase() !== 'podcast' && searchQ.toLowerCase() !== 'popular') {
    const localFiltered = fullCatalog.filter(p =>
      turkishIncludes(p.title, searchQ) ||
      turkishIncludes(p.author, searchQ) ||
      turkishIncludes(p.description, searchQ) ||
      p.categories.some(c => turkishIncludes(c, searchQ))
    );

    if (localFiltered.length < 15) {
      const [remotePi, remoteApple] = await Promise.allSettled([
        searchPodcastIndexByTerm(searchQ, 'tr', 50),
        fetchApplePodcastsByKeyword(searchQ, 'TR', 50)
      ]);

      const piHits = remotePi.status === 'fulfilled' ? remotePi.value : [];
      const appleHits = remoteApple.status === 'fulfilled' ? remoteApple.value : [];

      if (piHits.length > 0 || appleHits.length > 0) {
        const liveCatalog = buildUnifiedPodcastCatalog([], piHits, appleHits);
        const existingNorms = new Set(fullCatalog.map(x => x.normalizedFeedUrl));
        for (const item of liveCatalog) {
          if (!existingNorms.has(item.normalizedFeedUrl)) {
            existingNorms.add(item.normalizedFeedUrl);
            fullCatalog.push(item);
          }
        }
      }
    }
  }

  // Filter ENTIRE catalog BEFORE sorting & paginating
  let filtered = fullCatalog;

  if (category && category !== 'all') {
    filtered = filtered.filter(p =>
      matchesPodcastCategory(p.categories, category, p.title, p.description)
    );
  }

  if (searchQ && searchQ.toLowerCase() !== 'podcast' && searchQ.toLowerCase() !== 'popular') {
    filtered = filtered.filter(p =>
      turkishIncludes(p.title, searchQ) ||
      turkishIncludes(p.author, searchQ) ||
      turkishIncludes(p.description, searchQ) ||
      p.categories.some(c => turkishIncludes(c, searchQ))
    );
  }

  // Sort ENTIRE filtered result set BEFORE paginating
  if (sort === 'az') {
    filtered.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
  } else if (sort === 'editorial') {
    filtered.sort((a, b) => {
      const aCurated = a.sources.includes('curated') ? 1 : 0;
      const bCurated = b.sources.includes('curated') ? 1 : 0;
      if (bCurated !== aCurated) return bCurated - aCurated;
      return sanitizeEpisodeTimestamp(b.releaseDateMillis) - sanitizeEpisodeTimestamp(a.releaseDateMillis);
    });
  } else {
    filtered.sort((a, b) => sanitizeEpisodeTimestamp(b.releaseDateMillis) - sanitizeEpisodeTimestamp(a.releaseDateMillis));
  }

  const total = filtered.length;
  const pagedItems = filtered.slice(offset, offset + limit);
  const hasMore = (offset + limit) < total;

  return {
    items: pagedItems,
    total,
    limit,
    offset,
    hasMore
  };
}

import type { Request, Response } from 'express';
import { getFromCache, setToCache } from './cache';
import { fetchAndParsePodcastRss } from './rssParser';
import { queryPodcastCatalogPage, getOrBuildPodcastCatalog } from './podcasts/podcastCatalogService';
import {
  upsertEpisodesForShow,
  searchIndexedEpisodes,
  syncStaleTopFeeds,
  getAllFeedFreshnessStats,
  buildEpisodeSnippet,
} from './podcasts/episodeIndexService';
import { sanitizeEpisodeTimestamp } from '../utils/podcastCategories';

export async function handlePodcastCatalog(req: Request, res: Response) {
  const limit = parseInt(req.query.limit as string || '50', 10);
  const offset = parseInt(req.query.offset as string || '0', 10);
  const category = (req.query.category as string || 'all').trim();
  const q = (req.query.q as string || '').trim();
  const rawSort = (req.query.sort as string || 'newest').trim().toLowerCase();
  const sort = rawSort === 'az' ? 'az' : rawSort === 'editorial' ? 'editorial' : 'newest';

  try {
    const result = await queryPodcastCatalogPage({ limit, offset, category, query: q, sort });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json({
      success: true,
      items: result.items,
      count: result.items.length,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      hasMore: result.hasMore,
      freshness: getAllFeedFreshnessStats(),
    });
  } catch (err) {
    console.error('[podcast-catalog:error]', err);
    return res.status(500).json({ success: false, error: 'Catalog retrieval failed' });
  }
}

export async function handlePodcastTrending(req: Request, res: Response) {
  try {
    const catalog = await getOrBuildPodcastCatalog();
    // Honest editorial selection: prioritize curated verified shows sorted by latest verified episode
    const editorial = [...catalog].sort((a, b) => {
      const aC = a.sources.includes('curated') ? 1 : 0;
      const bC = b.sources.includes('curated') ? 1 : 0;
      if (bC !== aC) return bC - aC;
      return sanitizeEpisodeTimestamp(b.releaseDateMillis) - sanitizeEpisodeTimestamp(a.releaseDateMillis);
    }).slice(0, 30);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json({
      success: true,
      items: editorial,
      total: editorial.length,
      label: 'Editör seçkisi',
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Editorial fetch failed' });
  }
}

export async function handlePodcastRecent(req: Request, res: Response) {
  try {
    const catalog = await getOrBuildPodcastCatalog();
    // Optionally perform a bounded quick refresh when explicitly requested (max 4 feeds, 2.5s timeout)
    if (req.query.refresh === '1') {
      const priority = catalog.filter((s) => s.sources.includes('curated')).slice(0, 8);
      await syncStaleTopFeeds(priority, { maxFeeds: 4, concurrency: 4, timeoutMs: 2500 }).catch(() => {});
    }
    const sortedByDate = [...catalog].sort(
      (a, b) => sanitizeEpisodeTimestamp(b.releaseDateMillis) - sanitizeEpisodeTimestamp(a.releaseDateMillis)
    );
    const recent = sortedByDate.slice(0, 30);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json({
      success: true,
      items: recent,
      total: recent.length,
      freshness: getAllFeedFreshnessStats(),
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Recent fetch failed' });
  }
}

export async function handlePodcastFeed(req: Request, res: Response) {
  let rawUrl = (req.query.url as string || req.query.feedUrl as string || '').trim();

  if (rawUrl.includes('%253A') || rawUrl.includes('%252F')) {
    try {
      rawUrl = decodeURIComponent(rawUrl);
    } catch {}
  }

  if (!rawUrl) {
    return res.status(400).json({
      success: false,
      podcast: null,
      episodes: [],
      count: 0,
      errorCode: 'MISSING_FEED_URL'
    });
  }

  const cacheKey = `podcast_feed_v4_${encodeURIComponent(rawUrl)}`;
  const cached = getFromCache<any>(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json(cached);
  }

  const result = await fetchAndParsePodcastRss(rawUrl);

  if (result.success) {
    // Opportunistically add fetched episodes into the shared episode search index!
    try {
      const catalog = await getOrBuildPodcastCatalog();
      const normUrl = rawUrl.toLowerCase().trim().replace(/\/+$/, '');
      const matchedShow = catalog.find(
        (s) => (s.feedUrl || '').toLowerCase().trim().replace(/\/+$/, '') === normUrl
      );
      if (result.episodes.length > 0) {
        upsertEpisodesForShow(
          matchedShow || {
            id: `feed-${encodeURIComponent(rawUrl).slice(-24)}`,
            title: result.podcast?.title || 'Podcast',
            author: result.podcast?.title || 'Yayıncı',
            image: result.podcast?.image || '',
            feedUrl: rawUrl,
            language: 'tr',
            categories: ['Podcast'],
          },
          result.episodes.slice(0, 30)
        );
      }
    } catch {
      // Never fail feed response due to indexing
    }
    setToCache(cacheKey, result, 15 * 60 * 1000);
  } else {
    setToCache(cacheKey, result, 60 * 1000);
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  return res.json(result);
}

export async function handlePodcastSearch(req: Request, res: Response) {
  const q = (req.query.q as string || '').trim();
  const category = (req.query.category as string || 'all').trim();
  const limit = parseInt(req.query.limit as string || '50', 10);
  const offset = parseInt(req.query.offset as string || '0', 10);

  try {
    const result = await queryPodcastCatalogPage({ limit, offset, category, query: q });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    const legacyArray = result.items.map(item => ({
      id: item.id,
      title: item.title,
      publisher: item.author,
      coverUrl: item.image,
      category: item.categories[0] || 'Podcast',
      description: item.description,
      feedUrl: item.feedUrl,
      releaseDateMillis: sanitizeEpisodeTimestamp(item.releaseDateMillis),
      lastVerifiedEpisodeDate: item.lastVerifiedEpisodeDate || 0,
    }));

    return res.json(legacyArray);
  } catch {
    return res.status(502).json({ error: 'Podcast search failed' });
  }
}

export async function handlePodcastEpisodeSearch(req: Request, res: Response) {
  const q = (req.query.q as string || '').trim();
  const sort = (req.query.sort as string || 'relevant').trim() === 'newest' ? 'newest' : 'relevant';
  const durationRaw = (req.query.duration as string || 'all').trim().toLowerCase();
  const duration = (durationRaw === 'short' || durationRaw === 'medium' || durationRaw === 'long') ? durationRaw : 'all';
  const dateRaw = (req.query.date as string || 'all').trim().toLowerCase();
  const date = (dateRaw === '7d' || dateRaw === '30d' || dateRaw === '1y') ? dateRaw : 'all';
  const category = (req.query.category as string || 'all').trim();
  const language = (req.query.lang as string || 'all').trim();
  const limit = parseInt(req.query.limit as string || '25', 10);
  const offset = parseInt(req.query.offset as string || '0', 10);

  try {
    // Ensure catalog is initialized and warm a small bounded batch ONLY if index is completely empty
    const catalog = await getOrBuildPodcastCatalog();
    let stats = getAllFeedFreshnessStats();
    if (stats.indexedEpisodes === 0 && catalog.length > 0) {
      const topFeeds = catalog.filter((s) => s.feedUrl).slice(0, 8);
      await syncStaleTopFeeds(topFeeds, { maxFeeds: 8, concurrency: 4, timeoutMs: 3500 }).catch(() => {});
      stats = getAllFeedFreshnessStats();
    }

    const result = searchIndexedEpisodes({
      query: q,
      sort,
      duration,
      date,
      category,
      language,
      limit,
      offset,
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json({
      success: true,
      query: q,
      items: result.items.map((ep) => ({
        id: ep.id,
        showId: ep.showId,
        showTitle: ep.showTitle,
        publisher: ep.showPublisher,
        feedUrl: ep.feedUrl,
        title: ep.title,
        description: ep.description,
        snippet: buildEpisodeSnippet(ep.description, q),
        audioUrl: ep.audioUrl,
        durationSeconds: ep.durationSeconds,
        publishedDate: ep.publishedDate,
        pubDateMillis: ep.pubDateMillis,
        coverUrl: ep.showCoverUrl,
        category: ep.categories[0] || 'Podcast',
        language: ep.language,
      })),
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      indexedShows: result.indexedShows,
      indexedEpisodes: result.indexedEpisodes,
      lastUpdatedAt: result.lastUpdatedAt,
    });
  } catch (err) {
    console.error('[podcast-episode-search:error]', err);
    return res.status(503).json({
      success: false,
      error: 'Bölüm araması şu anda kullanılamıyor.',
    });
  }
}

export async function handlePodcastRefresh(req: Request, res: Response) {
  const authHeader = req.headers.authorization || '';
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ success: false, error: 'Unauthorized cron trigger' });
  }

  try {
    const freshCatalog = await getOrBuildPodcastCatalog(true);
    return res.json({
      success: true,
      message: 'Podcast catalog refreshed successfully',
      totalPodcasts: freshCatalog.length,
      freshness: getAllFeedFreshnessStats(),
      timestamp: new Date().toISOString()
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Catalog refresh failed' });
  }
}

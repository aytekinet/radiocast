import { PodcastShow, PodcastEpisode } from '../types';
import { CURATED_TURKISH_PODCASTS } from '../data/curatedTurkishPodcasts';
import GENERATED_CATALOG from '../data/generatedPodcastCatalog.json';
import { isTurkishPodcastStrict } from './turkishPodcastFilter';
import { matchesPodcastCategory, sanitizeEpisodeTimestamp } from '../utils/podcastCategories';

export type PodcastCatalogSort = 'newest' | 'editorial' | 'az';

export interface EpisodeSearchHit {
  id: string;
  showId: string;
  showTitle: string;
  publisher?: string;
  feedUrl?: string;
  title: string;
  description: string;
  snippet?: string;
  audioUrl: string;
  durationSeconds: number;
  publishedDate: string;
  pubDateMillis: number;
  coverUrl: string;
  category: string;
  language?: string;
}

export interface EpisodeSearchResponse {
  success: boolean;
  items: EpisodeSearchHit[];
  total: number;
  indexedShows?: number;
  indexedEpisodes?: number;
  lastUpdatedAt?: number;
  error?: string;
}

async function safeParseJson(res: Response): Promise<any | null> {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('json')) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export function getLocalCuratedPodcasts(): PodcastShow[] {
  const curated: PodcastShow[] = CURATED_TURKISH_PODCASTS.map((p) => ({
    id: p.id,
    title: p.title,
    publisher: p.publisher,
    coverUrl: p.coverUrl,
    category: p.category,
    description: p.description,
    feedUrl: p.feedUrl,
    releaseDateMillis: p.releaseDateMillis || 0,
    episodes: []
  }));

  const generated: PodcastShow[] = (GENERATED_CATALOG as any[]).map((p) => ({
    id: p.id,
    title: p.title,
    publisher: p.publisher || p.author || 'Yayıncı',
    coverUrl: p.coverUrl || p.image || 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=400&q=80',
    category: p.category || (Array.isArray(p.categories) ? p.categories[0] : 'Podcast'),
    description: p.description || '',
    feedUrl: p.feedUrl,
    releaseDateMillis: p.releaseDateMillis || 0,
    episodes: []
  }));

  const seen = new Set<string>();
  const merged: PodcastShow[] = [];
  for (const item of [...curated, ...generated]) {
    const key = (item.feedUrl || item.title).toLowerCase().trim();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged;
}

export function parseTurkishDateToMillis(dateStr?: string): number {
  if (!dateStr) return 0;
  const time = Date.parse(dateStr);
  if (!isNaN(time) && time > 0) return time;

  const TR_MONTHS: Record<string, number> = {
    ocak: 0, şubat: 1, mart: 2, nisan: 3, mayıs: 4, haziran: 5,
    temmuz: 6, ağustos: 7, eylül: 8, ekim: 9, kasım: 10, aralık: 11
  };

  const parts = dateStr.trim().toLowerCase().split(/\s+/);
  if (parts.length >= 3) {
    const day = parseInt(parts[0], 10);
    const monthStr = parts[1];
    const year = parseInt(parts[2], 10);

    if (!isNaN(day) && !isNaN(year) && TR_MONTHS[monthStr] !== undefined) {
      return new Date(year, TR_MONTHS[monthStr], day).getTime();
    }
  }

  return 0;
}

export function safeParseEpisodeDateMillis(ep: any): number {
  if (!ep) return 0;

  const NOW = Date.now();
  const MAX_FUTURE_THRESHOLD = NOW + (48 * 60 * 60 * 1000); // 48 hours allowance

  const tryParseValue = (val: any): number => {
    if (val === null || val === undefined) return 0;

    // Handle numbers or numeric strings
    if (typeof val === 'number') {
      if (isNaN(val) || val <= 0) return 0;
      // Convert Unix timestamp in seconds (e.g. 1.7e9) to milliseconds
      if (val < 10000000000) return val * 1000;
      return val;
    }

    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return 0;

      // Check if pure numeric string
      if (/^\d+$/.test(trimmed)) {
        const num = parseInt(trimmed, 10);
        if (!isNaN(num) && num > 0) {
          if (num < 10000000000) return num * 1000;
          return num;
        }
      }

      // Try Standard Date.parse
      const parsed = Date.parse(trimmed);
      if (!isNaN(parsed) && parsed > 0) {
        return parsed;
      }

      // Try Turkish Date parsing
      return parseTurkishDateToMillis(trimmed);
    }

    return 0;
  };

  // Check candidate fields in order of reliability
  const candidates = [
    ep.pubDateMillis,
    ep.pubDate,
    ep.publishedAt,
    ep.isoDate,
    ep.publishedDate,
    ep.releaseDate
  ];

  for (const candidate of candidates) {
    const millis = tryParseValue(candidate);
    if (millis > 0) {
      // If timestamp is not suspicious (> 48 hours in future), use it
      if (millis <= MAX_FUTURE_THRESHOLD) {
        return millis;
      }
      // If suspicious future date, continue checking other alternative date fields
    }
  }

  // If no valid past/present date candidate is found, return 0 (null date)
  return 0;
}

export function isTurkishPodcastShow(show: { title?: string; publisher?: string; description?: string; category?: string }): boolean {
  if (!show) return false;
  return isTurkishPodcastStrict(show);
}

export async function fetchITunesPodcastsDirect(query: string, country = 'TR', limit = 100): Promise<PodcastShow[]> {
  try {
    const urls = [
      `https://itunes.apple.com/search?media=podcast&entity=podcast&country=${encodeURIComponent(country || 'TR')}&limit=${limit}&term=${encodeURIComponent(query)}`
    ];

    const allResults: PodcastShow[] = [];
    const seenFeeds = new Set<string>();

    for (const url of urls) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.results)) {
            for (const item of data.results) {
              if (item.feedUrl && item.collectionName) {
                const feedKey = item.feedUrl.toLowerCase().trim();
                if (!seenFeeds.has(feedKey)) {
                  seenFeeds.add(feedKey);
                  const relDate = item.releaseDate || '';
                  const relMillis = relDate ? new Date(relDate).getTime() : 0;
                  allResults.push({
                    id: String(item.collectionId || Math.random()),
                    title: item.collectionName.trim(),
                    publisher: (item.artistName || 'Yayıncı').trim(),
                    coverUrl: item.artworkUrl600 || item.artworkUrl100 || '',
                    category: item.primaryGenreName || 'Podcast',
                    description: '',
                    feedUrl: item.feedUrl,
                    releaseDateMillis: relMillis,
                    episodes: []
                  });
                }
              }
            }
          }
        }
      } catch (err) {
        console.warn('iTunes query fetch error:', err);
      }
    }

    // Always strictly filter out non-Turkish podcasts!
    const turkishOnly = allResults.filter(isTurkishPodcastShow);
    // Sort by newest releaseDateMillis descending
    turkishOnly.sort((a, b) => (b.releaseDateMillis || 0) - (a.releaseDateMillis || 0));
    return turkishOnly;
  } catch (err) {
    console.warn('Direct iTunes fetch error:', err);
  }
  return [];
}

export interface PodcastCatalogResponse {
  items: PodcastShow[];
  count: number;
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

function addOrMergePodcast(map: Map<string, PodcastShow>, p: PodcastShow, skipTurkishCheck = false) {
  if (!skipTurkishCheck && !isTurkishPodcastShow(p)) return;
  const key = (p.feedUrl || p.title).toLowerCase().trim();
  const existing = map.get(key);
  if (!existing) {
    map.set(key, p);
  } else {
    // Prefer verified RSS date (existing) over blind Math.max with catalog metadata
    const bestDate = existing.releaseDateMillis && existing.releaseDateMillis > 0
      ? existing.releaseDateMillis
      : (p.releaseDateMillis || 0);
    const bestCover = (existing.coverUrl && !existing.coverUrl.includes('unsplash')) ? existing.coverUrl : (p.coverUrl || existing.coverUrl);
    map.set(key, {
      ...existing,
      coverUrl: bestCover,
      description: existing.description || p.description,
      releaseDateMillis: bestDate
    });
  }
}

let cachedMultiKeywordShows: PodcastShow[] | null = null;
let lastFetchTime = 0;

export async function fetchRecentPodcastsFromApi(limit = 12): Promise<PodcastShow[]> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch('/api/podcasts/recent', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);
    if (!res.ok) return [];
    const data = await safeParseJson(res);
    if (!data || !data.success || !Array.isArray(data.items)) return [];

    const mapped: PodcastShow[] = data.items
      .map((item: any) => ({
        id: item.id,
        title: item.title,
        publisher: item.author || item.publisher || 'Yayıncı',
        coverUrl: item.image || item.coverUrl || '',
        category: (Array.isArray(item.categories) && item.categories[0]) || item.category || 'Podcast',
        description: item.description || '',
        feedUrl: item.feedUrl,
        releaseDateMillis: sanitizeEpisodeTimestamp(item.releaseDateMillis || item.lastVerifiedEpisodeDate),
        episodes: [],
      }))
      .filter(isTurkishPodcastShow);

    mapped.sort((a, b) => (b.releaseDateMillis || 0) - (a.releaseDateMillis || 0));
    return mapped.slice(0, limit);
  } catch {
    return [];
  }
}

export async function searchPodcastEpisodes(params: {
  query: string;
  sort?: 'relevant' | 'newest';
  duration?: 'all' | 'short' | 'medium' | 'long';
  date?: 'all' | '7d' | '30d' | '1y';
  category?: string;
  lang?: string;
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
}): Promise<EpisodeSearchResponse> {
  const q = (params.query || '').trim();
  if (!q) {
    return { success: true, items: [], total: 0 };
  }

  const sp = new URLSearchParams();
  sp.set('q', q);
  if (params.sort) sp.set('sort', params.sort);
  if (params.duration && params.duration !== 'all') sp.set('duration', params.duration);
  if (params.date && params.date !== 'all') sp.set('date', params.date);
  if (params.category && params.category !== 'all') sp.set('category', params.category);
  if (params.lang && params.lang !== 'all') sp.set('lang', params.lang);
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.offset) sp.set('offset', String(params.offset));

  try {
    const res = await fetch(`/api/podcasts/episodes/search?${sp.toString()}`, {
      signal: params.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        success: false,
        items: [],
        total: 0,
        error: 'Bölüm araması şu anda kullanılamıyor.',
      };
    }
    const data = await safeParseJson(res);
    if (!data || !data.success || !Array.isArray(data.items)) {
      return {
        success: false,
        items: [],
        total: 0,
        error: 'Bölüm araması şu anda kullanılamıyor.',
      };
    }

    const items: EpisodeSearchHit[] = data.items.map((ep: any) => ({
      id: ep.id,
      showId: ep.showId,
      showTitle: ep.showTitle || 'Podcast',
      publisher: ep.publisher || '',
      feedUrl: ep.feedUrl || '',
      title: ep.title || 'Bölüm',
      description: ep.description || '',
      snippet: ep.snippet || '',
      audioUrl: ep.audioUrl || '',
      durationSeconds: typeof ep.durationSeconds === 'number' && Number.isFinite(ep.durationSeconds) && ep.durationSeconds > 0
        ? Math.round(ep.durationSeconds)
        : 0,
      publishedDate: ep.publishedDate || '',
      pubDateMillis: sanitizeEpisodeTimestamp(ep.pubDateMillis),
      coverUrl: ep.coverUrl || '',
      category: ep.category || 'Podcast',
      language: ep.language || '',
    }));

    return {
      success: true,
      items,
      total: typeof data.total === 'number' ? data.total : items.length,
      indexedShows: data.indexedShows,
      indexedEpisodes: data.indexedEpisodes,
      lastUpdatedAt: data.lastUpdatedAt,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError' || params.signal?.aborted) {
      throw err;
    }
    return {
      success: false,
      items: [],
      total: 0,
      error: 'Bölüm araması şu anda kullanılamıyor.',
    };
  }
}

export async function fetchAllClientPodcasts(
  query = '',
  category = 'all',
  sort: PodcastCatalogSort = 'newest'
): Promise<PodcastShow[]> {
  const normQuery = query.toLowerCase().trim();
  const normCat = category.toLowerCase().trim();

  const sortFullCatalog = (list: PodcastShow[]) => {
    const out = [...list];
    if (sort === 'az') {
      out.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
    } else if (sort === 'editorial') {
      const curatedIds = new Set(CURATED_TURKISH_PODCASTS.map((p) => p.id));
      out.sort((a, b) => {
        const aC = curatedIds.has(a.id) ? 1 : 0;
        const bC = curatedIds.has(b.id) ? 1 : 0;
        if (bC !== aC) return bC - aC;
        return sanitizeEpisodeTimestamp(b.releaseDateMillis) - sanitizeEpisodeTimestamp(a.releaseDateMillis);
      });
    } else {
      out.sort(
        (a, b) => sanitizeEpisodeTimestamp(b.releaseDateMillis) - sanitizeEpisodeTimestamp(a.releaseDateMillis)
      );
    }
    return out;
  };

  // 1. If specific search query provided
  if (normQuery && normQuery !== 'podcast' && normQuery !== 'popular') {
    const directResults = await fetchITunesPodcastsDirect(normQuery, 'TR', 200);
    const localMatches = getLocalCuratedPodcasts().filter((p) =>
      p.title.toLowerCase().includes(normQuery) ||
      p.publisher.toLowerCase().includes(normQuery) ||
      p.description.toLowerCase().includes(normQuery) ||
      p.category.toLowerCase().includes(normQuery)
    );

    const mergedMap = new Map<string, PodcastShow>();
    for (const p of [...directResults, ...localMatches]) {
      addOrMergePodcast(mergedMap, p);
    }
    return sortFullCatalog(Array.from(mergedMap.values()));
  }

  // 2. If specific category selected — use canonical English->Turkish category mapper!
  if (normCat && normCat !== 'all') {
    const categorySearchTerms: Record<string, string> = {
      haber: 'haber gündem son dakika',
      felsefe: 'felsefe kültür düşünce',
      mizah: 'mizah eğlence komedi',
      teknoloji: 'teknoloji bilim yazılım bilişim',
      psikoloji: 'psikoloji yaşam kişisel gelişim',
      tarih: 'tarih geçmiş hikaye anadolu',
      ekonomi: 'ekonomi finans borsa iş girişimcilik',
      spor: 'spor futbol basketbol süper lig',
      sanat: 'sanat edebiyat sinema tiyatro',
    };
    const catSearchQuery = categorySearchTerms[normCat] || normCat;

    const directResults = await fetchITunesPodcastsDirect(catSearchQuery, 'TR', 200);
    const localMatches = getLocalCuratedPodcasts().filter((p) =>
      matchesPodcastCategory([p.category, p.title], normCat)
    );

    const mergedMap = new Map<string, PodcastShow>();
    for (const p of [...directResults, ...localMatches]) {
      addOrMergePodcast(mergedMap, p);
    }
    return sortFullCatalog(Array.from(mergedMap.values()));
  }

  // 3. Category 'all': Return broad Turkish multi-keyword podcasts
  const NOW = Date.now();
  if (cachedMultiKeywordShows && (NOW - lastFetchTime) < 15 * 60 * 1000) {
    return sortFullCatalog(cachedMultiKeywordShows);
  }

  const broadKeywords = [
    'türkçe podcast', 'felsefe', 'haber', 'gündem', 'teknoloji', 'bilim', 'psikoloji',
    'tarih', 'mizah', 'ekonomi', 'spor', 'sanat', 'edebiyat',
    'müzik', 'bilişim', 'eğitim', 'finans', 'sohbet', 'türkiye',
  ];

  const results = await Promise.allSettled(
    broadKeywords.map((kw) => fetchITunesPodcastsDirect(kw, 'TR', 100))
  );

  const mergedMap = new Map<string, PodcastShow>();
  for (const p of getLocalCuratedPodcasts()) {
    addOrMergePodcast(mergedMap, p);
  }

  for (const res of results) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      for (const p of res.value) {
        addOrMergePodcast(mergedMap, p);
      }
    }
  }

  const allShows = Array.from(mergedMap.values());
  cachedMultiKeywordShows = allShows;
  lastFetchTime = NOW;
  return sortFullCatalog(allShows);
}

export async function fetchPodcastCatalog(params: {
  limit?: number;
  offset?: number;
  category?: string;
  query?: string;
  sort?: PodcastCatalogSort;
} = {}): Promise<PodcastCatalogResponse> {
  const limit = params.limit || 50;
  const offset = params.offset || 0;
  const category = params.category || 'all';
  const query = params.query ? params.query.toLowerCase().trim() : '';
  const sort: PodcastCatalogSort = params.sort === 'az' ? 'az' : params.sort === 'editorial' ? 'editorial' : 'newest';

  // 1. Try server API backend first (full catalog filtered & sorted before pagination)
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    const url = `/api/podcasts/catalog?limit=${limit}&offset=${offset}&category=${encodeURIComponent(category)}&q=${encodeURIComponent(params.query || '')}&sort=${sort}`;
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await safeParseJson(res);
      if (data && data.success && Array.isArray(data.items) && data.items.length >= 1) {
        const shows: PodcastShow[] = data.items.map((item: any) => ({
          id: item.id,
          title: item.title,
          publisher: item.author || 'Yayıncı',
          coverUrl: item.image || '',
          category: item.categories?.[0] || 'Podcast',
          description: item.description || '',
          feedUrl: item.feedUrl,
          releaseDateMillis: sanitizeEpisodeTimestamp(item.releaseDateMillis || item.lastVerifiedEpisodeDate),
          episodes: [],
        }));

        const filteredItems = shows.filter(isTurkishPodcastShow);
        if (sort === 'az') {
          filteredItems.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
        } else if (sort === 'newest') {
          filteredItems.sort(
            (a, b) => sanitizeEpisodeTimestamp(b.releaseDateMillis) - sanitizeEpisodeTimestamp(a.releaseDateMillis)
          );
        }

        return {
          items: filteredItems,
          count: filteredItems.length,
          total: data.total || filteredItems.length,
          limit: data.limit || limit,
          offset: data.offset || offset,
          hasMore: data.hasMore ?? false,
        };
      }
    }
  } catch {
    // Fall back to client catalog below
  }

  // 2. Dynamic multi-keyword Turkish podcasts client catalog (filtered & sorted before pagination)
  const allShows = await fetchAllClientPodcasts(query, category, sort);
  const paged = allShows.slice(offset, offset + limit);

  return {
    items: paged,
    count: paged.length,
    total: allShows.length,
    limit,
    offset,
    hasMore: offset + limit < allShows.length,
  };
}

export async function getPopularPodcasts(_country = 'TR', _page = 1): Promise<PodcastShow[]> {
  const res = await fetchPodcastCatalog({ limit: 50, offset: 0 });
  return res.items;
}

export async function searchPodcasts(query: string, _country = 'TR', _page = 1): Promise<PodcastShow[]> {
  const res = await fetchPodcastCatalog({ limit: 50, offset: 0, query });
  return res.items;
}

function parseXmlWithRegex(xmlText: string, show: PodcastShow): PodcastEpisode[] {
  if (!xmlText) return [];
  const episodes: PodcastEpisode[] = [];

  const itemMatches = xmlText.match(/<(item|entry)[\s\S]*?<\/(item|entry)>/gi) || [];
  let idx = 0;

  for (const itemXml of itemMatches) {
    let audioUrl = '';

    const enclosureMatch = itemXml.match(/<enclosure[^>]*url=["']([^"']+)["']/i);
    if (enclosureMatch) audioUrl = enclosureMatch[1].trim();

    if (!audioUrl) {
      const mediaMatch = itemXml.match(/<(?:media:content|content)[^>]*url=["']([^"']+)["']/i);
      if (mediaMatch) audioUrl = mediaMatch[1].trim();
    }
    if (!audioUrl) {
      const hrefMatch = itemXml.match(/href=["']([^"']+\.(?:mp3|m4a|aac|ogg)(?:\?[^"']*)?)["']/i);
      if (hrefMatch) audioUrl = hrefMatch[1].trim();
    }
    if (!audioUrl) {
      const guidMatch = itemXml.match(/<guid[^>]*>(https?:\/\/[^<]+\.(?:mp3|m4a|aac|ogg)(?:\?[^<]*)?)<\/guid>/i);
      if (guidMatch) audioUrl = guidMatch[1].trim();
    }
    if (!audioUrl) {
      const anyHttpMp3 = itemXml.match(/(https?:\/\/[^\s"'<>]+\.(?:mp3|m4a|aac|ogg)(?:\?[^\s"'<>]*)?)/i);
      if (anyHttpMp3) audioUrl = anyHttpMp3[1].trim();
    }

    if (!audioUrl || !audioUrl.startsWith('http')) continue;

    const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/title>/i);
    const rawTitle = titleMatch ? (titleMatch[1] || titleMatch[2]) : `Bölüm ${idx + 1}`;
    const title = rawTitle.replace(/<[^>]+>/g, '').trim() || `Bölüm ${idx + 1}`;

    const descMatch = itemXml.match(/<(?:description|summary|itunes:summary|content:encoded)>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/(?:description|summary|itunes:summary|content:encoded)>/i);
    const rawDesc = descMatch ? (descMatch[1] || descMatch[2]) : title;
    const description = (rawDesc || title).replace(/<[^>]+>/g, '').trim().slice(0, 300) || title;

    const dateMatch = itemXml.match(/<(?:pubDate|published|updated|dc:date)>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/(?:pubDate|published|updated|dc:date)>/i);
    const pubDateStr = dateMatch ? (dateMatch[1] || dateMatch[2]).trim() : '';

    let pubMillis = 0;
    let formattedDate = '';
    if (pubDateStr) {
      try {
        const d = new Date(pubDateStr);
        if (!isNaN(d.getTime())) {
          pubMillis = d.getTime();
          formattedDate = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
        }
      } catch {}
    }

    const durMatch = itemXml.match(/<itunes:duration>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/itunes:duration>/i);
    let durSecs = 0;
    if (durMatch) {
      const dStr = (durMatch[1] || durMatch[2]).trim();
      if (dStr.includes(':')) {
        const p = dStr.split(':').map((n) => Number(n.trim()));
        if (p.every((n) => Number.isFinite(n) && n >= 0)) {
          if (p.length === 3) durSecs = Math.round(p[0] * 3600 + p[1] * 60 + p[2]);
          else if (p.length === 2) durSecs = Math.round(p[0] * 60 + p[1]);
        }
      } else {
        const s = Number(dStr);
        if (Number.isFinite(s) && s > 0) durSecs = Math.round(s);
      }
    }

    let epCover = show.coverUrl;
    const imgMatch = itemXml.match(/<itunes:image[^>]*href=["']([^"']+)["']/i);
    if (imgMatch) epCover = imgMatch[1].trim();

    const guidMatch = itemXml.match(/<guid[^>]*>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([\s\S]*?))<\/guid>/i);
    const rawGuid = (guidMatch ? (guidMatch[1] || guidMatch[2]).trim() : '') || audioUrl;
    const stableKey = rawGuid.replace(/[^a-zA-Z0-9_-]/g, '').slice(-42) || String(idx);

    episodes.push({
      id: `ep-${show.id}-${stableKey}`,
      showId: show.id,
      showTitle: show.title,
      title,
      description,
      audioUrl,
      durationSeconds: durSecs,
      publishedDate: formattedDate,
      pubDateMillis: pubMillis,
      coverUrl: epCover,
      category: show.category || 'Podcast'
    });

    idx++;
  }

  return episodes;
}

function parseXmlClientSide(xmlText: string, show: PodcastShow): PodcastEpisode[] {
  if (!xmlText || typeof window === 'undefined') return [];
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'text/xml');

    const items = Array.from(xmlDoc.querySelectorAll('item, entry'));
    if (items.length > 0) {
      const episodes: PodcastEpisode[] = [];
      let idx = 0;
      for (const item of items) {
        let audioUrl = '';

        const enclosure = item.querySelector('enclosure');
        if (enclosure) {
          const url = enclosure.getAttribute('url');
          if (url) audioUrl = url.trim();
        }

        if (!audioUrl) {
          const mediaContent = item.querySelector('content, media\\:content');
          if (mediaContent) {
            const url = mediaContent.getAttribute('url');
            if (url) audioUrl = url.trim();
          }
        }

        if (!audioUrl) {
          const links = Array.from(item.querySelectorAll('link'));
          for (const l of links) {
            const href = l.getAttribute('href') || l.textContent || '';
            const rel = l.getAttribute('rel') || '';
            const type = l.getAttribute('type') || '';
            if ((rel === 'enclosure' || type.includes('audio') || href.match(/\.(mp3|m4a|aac|ogg)($|\?)/i)) && href) {
              audioUrl = href.trim();
              break;
            }
          }
        }

        if (!audioUrl) {
          const guid = item.querySelector('guid');
          if (guid && guid.textContent && guid.textContent.match(/^https?:\/\/.*\.(mp3|m4a|aac|ogg)($|\?)/i)) {
            audioUrl = guid.textContent.trim();
          }
        }

        if (!audioUrl || !audioUrl.startsWith('http')) continue;

        const titleEl = item.querySelector('title');
        const title = titleEl && titleEl.textContent ? titleEl.textContent.trim() : `Bölüm ${idx + 1}`;

        const descEl = item.querySelector('description, summary, itunes\\:summary, content\\:encoded');
        const rawDesc = descEl && descEl.textContent ? descEl.textContent.trim() : title;
        const description = rawDesc.replace(/<[^>]+>/g, '').trim() || title;

        const pubDateEl = item.querySelector('pubDate, published, updated, dc\\:date');
        const pubDateStr = pubDateEl && pubDateEl.textContent ? pubDateEl.textContent.trim() : '';

        let pubMillis = 0;
        let formattedDate = '';
        if (pubDateStr) {
          try {
            const d = new Date(pubDateStr);
            if (!isNaN(d.getTime())) {
              pubMillis = d.getTime();
              formattedDate = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
            }
          } catch {}
        }

        const durEl = item.querySelector('itunes\\:duration');
        let durSecs = 0;
        if (durEl && durEl.textContent) {
          const dStr = durEl.textContent.trim();
          if (dStr.includes(':')) {
            const p = dStr.split(':').map((n) => Number(n.trim()));
            if (p.every((n) => Number.isFinite(n) && n >= 0)) {
              if (p.length === 3) durSecs = Math.round(p[0] * 3600 + p[1] * 60 + p[2]);
              else if (p.length === 2) durSecs = Math.round(p[0] * 60 + p[1]);
            }
          } else {
            const s = Number(dStr);
            if (Number.isFinite(s) && s > 0) durSecs = Math.round(s);
          }
        }

        let epCover = show.coverUrl;
        const itunesImg = item.querySelector('itunes\\:image');
        if (itunesImg) {
          const href = itunesImg.getAttribute('href');
          if (href) epCover = href;
        }

        const guidEl = item.querySelector('guid');
        const rawGuid = (guidEl?.textContent || '').trim() || audioUrl;
        const stableKey = rawGuid.replace(/[^a-zA-Z0-9_-]/g, '').slice(-42) || String(idx);

        episodes.push({
          id: `ep-${show.id}-${stableKey}`,
          showId: show.id,
          showTitle: show.title,
          title,
          description,
          audioUrl,
          durationSeconds: durSecs,
          publishedDate: formattedDate,
          pubDateMillis: pubMillis,
          coverUrl: epCover,
          category: show.category || 'Podcast'
        });

        idx++;
      }

      if (episodes.length > 0) return episodes;
    }
  } catch {}

  // Fallback to regex parsing if DOMParser failed or returned 0 items
  return parseXmlWithRegex(xmlText, show);
}

async function fetchAndParseRssFeed(feedUrl: string, show: PodcastShow): Promise<{ episodes: PodcastEpisode[]; success: boolean; errorCode?: string }> {
  // 1. Backend feed proxy (Fast 10s timeout)
  try {
    const url = `/api/podcasts/feed?url=${encodeURIComponent(feedUrl)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    const res = await fetch(url, {
      headers: { 'Accept': 'application/json' },
      signal: controller.signal
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await safeParseJson(res);
      if (data && data.success && Array.isArray(data.episodes) && data.episodes.length > 0) {
        const episodes = data.episodes.map((ep: any, idx: number) => {
          const pubMillis = safeParseEpisodeDateMillis(ep);
          return {
            id: ep.id || `ep-${show.id}-${idx}`,
            showId: show.id,
            showTitle: data.podcast?.title || show.title,
            title: ep.title,
            description: ep.description || '',
            audioUrl: ep.audioUrl,
            durationSeconds: typeof ep.durationSeconds === 'number' && Number.isFinite(ep.durationSeconds) && ep.durationSeconds > 0 ? Math.round(ep.durationSeconds) : 0,
            publishedDate: ep.publishedDate === 'Güncel' ? '' : (ep.publishedDate || ''),
            pubDateMillis: pubMillis,
            coverUrl: ep.coverUrl || show.coverUrl,
            category: show.category || 'Podcast'
          };
        });
        return { episodes, success: true };
      }
    }
  } catch {}

  // 2. Client-side direct RSS fetch
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const directRes = await fetch(feedUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (directRes.ok) {
      const xmlText = await directRes.text();
      const episodes = parseXmlClientSide(xmlText, show);
      if (episodes.length > 0) {
        return { episodes, success: true };
      }
    }
  } catch {}

  // 3. rss2json API Fallback (High-speed RSS to JSON service)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const rssJsonRes = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (rssJsonRes.ok) {
      const data = await rssJsonRes.json();
      if (data && data.status === 'ok' && Array.isArray(data.items) && data.items.length > 0) {
        const episodes: PodcastEpisode[] = [];
        let idx = 0;
        for (const item of data.items) {
          const audioUrl = item.enclosure?.link || item.enclosure?.url || (item.guid?.startsWith('http') ? item.guid : '') || (item.link?.match(/\.(mp3|m4a|aac|ogg)/i) ? item.link : '');
          if (!audioUrl || !audioUrl.startsWith('http')) continue;

          const title = item.title ? item.title.trim() : `Bölüm ${idx + 1}`;
          const rawDesc = item.description || title;
          const description = rawDesc.replace(/<[^>]+>/g, '').trim().slice(0, 300) || title;

          let pubMillis = 0;
          let formattedDate = '';
          if (item.pubDate) {
            const d = new Date(item.pubDate);
            if (!isNaN(d.getTime())) {
              pubMillis = d.getTime();
              formattedDate = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
            }
          }

          const rawGuid = (item.guid || audioUrl).replace(/[^a-zA-Z0-9_-]/g, '').slice(-42) || String(idx);
          episodes.push({
            id: `ep-${show.id}-${rawGuid}`,
            showId: show.id,
            showTitle: data.feed?.title || show.title,
            title,
            description,
            audioUrl,
            durationSeconds: 0,
            publishedDate: formattedDate,
            pubDateMillis: pubMillis,
            coverUrl: item.thumbnail || item.enclosure?.thumbnail || show.coverUrl,
            category: show.category || 'Podcast'
          });
          idx++;
        }
        if (episodes.length > 0) {
          return { episodes, success: true };
        }
      }
    }
  } catch {}

  // No unauthorized third-party CORS proxies — report explicit failure if first-party backend and direct RSS fail.
  return { episodes: [], success: false, errorCode: 'FEED_FETCH_FAILED' };
}

export interface ApplePodcastMetadata {
  feedUrl: string;
  title?: string;
  publisher?: string;
  coverUrl?: string;
}

async function resolveApplePodcastMetadata(id: string): Promise<ApplePodcastMetadata | null> {
  const numericId = id.replace(/\D/g, '');
  if (!numericId) return null;
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${numericId}`);
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.results) && data.results[0]) {
        const item = data.results[0];
        if (item.feedUrl) {
          return {
            feedUrl: item.feedUrl.trim(),
            title: item.collectionName || item.trackName,
            publisher: item.artistName,
            coverUrl: item.artworkUrl600 || item.artworkUrl100
          };
        }
      }
    }
  } catch {}
  return null;
}

export async function getPodcastEpisodesResult(show: PodcastShow): Promise<{ episodes: PodcastEpisode[]; success: boolean; errorCode?: string }> {
  let feedUrlToUse = show.feedUrl;

  if (!feedUrlToUse || feedUrlToUse.includes('podcasts.apple.com')) {
    const appleMeta = await resolveApplePodcastMetadata(show.id);
    if (appleMeta?.feedUrl) {
      feedUrlToUse = appleMeta.feedUrl;
      show.feedUrl = appleMeta.feedUrl;
      if (appleMeta.title && (show.title === 'Podcast Serisi' || !show.title)) show.title = appleMeta.title;
      if (appleMeta.publisher && (show.publisher === 'Podcast' || !show.publisher)) show.publisher = appleMeta.publisher;
      if (appleMeta.coverUrl && (!show.coverUrl || show.coverUrl.includes('unsplash'))) show.coverUrl = appleMeta.coverUrl;
    }
  }

  if (feedUrlToUse) {
    const res = await fetchAndParseRssFeed(feedUrlToUse, show);
    if (res.success && res.episodes.length > 0) {
      const sorted = res.episodes
        .map((ep, originalIndex) => ({ ep, originalIndex }))
        .sort((a, b) => {
          const timeA = safeParseEpisodeDateMillis(a.ep);
          const timeB = safeParseEpisodeDateMillis(b.ep);

          if (timeA > 0 && timeB > 0) {
            if (timeB !== timeA) return timeB - timeA;
            return a.originalIndex - b.originalIndex;
          }
          if (timeA > 0 && timeB === 0) return -1;
          if (timeA === 0 && timeB > 0) return 1;
          return a.originalIndex - b.originalIndex;
        })
        .map(item => item.ep);

      return { episodes: sorted, success: true };
    }

    // If initial feed URL failed, try resolving via Apple lookup as last resort
    if (show.id) {
      const appleMeta = await resolveApplePodcastMetadata(show.id);
      if (appleMeta?.feedUrl && appleMeta.feedUrl !== feedUrlToUse) {
        const retryRes = await fetchAndParseRssFeed(appleMeta.feedUrl, show);
        if (retryRes.success && retryRes.episodes.length > 0) {
          return retryRes;
        }
      }
    }
  }

  if (show.episodes && show.episodes.length > 0) {
    return { episodes: show.episodes, success: true };
  }

  // Never invent fake episodes/durations/audio when RSS fails — report explicit failure.
  return { episodes: [], success: false, errorCode: 'FEED_UNAVAILABLE' };
}

export async function getPodcastEpisodes(show: PodcastShow): Promise<PodcastEpisode[]> {
  const result = await getPodcastEpisodesResult(show);
  return result.episodes;
}

const FALLBACK_PODCAST_SHOWS: PodcastShow[] = [
  {
    id: 'felsefeyle-tanis',
    title: 'Felsefeyle Tanış',
    publisher: 'Felsefe Kulübü',
    coverUrl: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&q=80',
    category: 'Felsefe & Kültür',
    description: 'Sokrates’ten Stoacılığa, Nietzsche’den varoluşçuluğa uzanan felsefe sohbetleri.',
    episodes: []
  },
  {
    id: 'gelecegin-teknolojileri',
    title: 'Geleceğin Teknolojileri & Yapay Zeka',
    publisher: 'TeknoVizyon',
    coverUrl: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=400&q=80',
    category: 'Bilim & Teknoloji',
    description: 'Büyük dil modelleri, AGI ve dijital dönüşüm üzerine haftalık analizler.',
    episodes: []
  },
  {
    id: 'nereden-baslasam',
    title: 'Nereden Başlasam? - Kültür & Bilim',
    publisher: 'Bilim Rehberi',
    coverUrl: 'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?w=400&q=80',
    category: 'Kültür & Bilim',
    description: 'Astrofizikten sanat tarihine merak edilen her şeyin başlangıç noktası.',
    episodes: []
  },
  {
    id: 'psikoloji-sohbetleri',
    title: 'Psikoloji Sohbetleri & Farkındalık',
    publisher: 'Mindful Life',
    coverUrl: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=400&q=80',
    category: 'Psikoloji & İnsan',
    description: 'Stres yönetimi, zihinsel detoks ve duygusal denge üzerine konuşmalar.',
    episodes: []
  }
];

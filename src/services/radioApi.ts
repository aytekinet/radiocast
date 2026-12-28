import { RadioStation, RadioCountry } from '../types';
import { VERIFIED_TURKISH_STATIONS, ALL_TURKISH_STATIONS } from '../data/fallbackStations';
import { GENRE_CATEGORIES, ALL_COUNTRIES, matchesCategory } from '../constants/categories';
import { isStationBlocked } from './blacklist';

const RADIO_BROWSER_MIRRORS = [
  'https://de1.api.radio-browser.info',
  'https://all.api.radio-browser.info',
  'https://fr1.api.radio-browser.info',
  'https://fi1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info'
];

async function fetchFromRadioBrowserDirect(path: string): Promise<any[]> {
  for (const mirror of RADIO_BROWSER_MIRRORS) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${mirror}${path}`, {
        headers: {
          'Accept': 'application/json'
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            return data;
          }
        }
      }
    } catch (e) {
      // try next mirror
    }
  }

  // CORS proxy fallback for static hosting
  const corsProxies = [
    `https://corsproxy.io/?${encodeURIComponent('https://de1.api.radio-browser.info' + path)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent('https://de1.api.radio-browser.info' + path)}`
  ];

  for (const proxyUrl of corsProxies) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(proxyUrl, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          return data;
        }
      }
    } catch (e) {
      // ignore
    }
  }

  return [];
}

function formatRawStation(s: any): RadioStation {
  return {
    stationuuid: s.stationuuid || `tr-${Math.random().toString(36).substring(2, 9)}`,
    name: (s.name || 'İsimsiz Radyo').trim(),
    playUrl: s.url_resolved || s.url || '',
    url: s.url || s.url_resolved || '',
    url_resolved: s.url_resolved || s.url || '',
    homepage: s.homepage || '',
    favicon: s.favicon || '',
    tags: s.tags || '',
    country: s.country || 'Turkey',
    countrycode: (s.countrycode || 'TR').toUpperCase(),
    state: s.state || '',
    language: s.language || 'turkish',
    votes: typeof s.votes === 'number' ? s.votes : 0,
    codec: s.codec || 'MP3',
    bitrate: typeof s.bitrate === 'number' ? s.bitrate : 128
  };
}

function normalizeName(name: string): string {
  if (!name) return '';
  return name
    .toLowerCase()
    .trim()
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[^a-z0-9]/g, '');
}

const VERIFIED_MAP = new Map<string, RadioStation>();
for (const v of VERIFIED_TURKISH_STATIONS) {
  if (v && v.name) {
    VERIFIED_MAP.set(normalizeName(v.name), v);
  }
}

export function enrichWithVerifiedStationData(station: RadioStation): RadioStation {
  if (!station || !station.name) return station;
  const norm = normalizeName(station.name);
  const matchedVerified = VERIFIED_MAP.get(norm);
  if (matchedVerified) {
    return {
      ...station,
      ...matchedVerified,
      stationuuid: matchedVerified.stationuuid || station.stationuuid,
      playUrl: matchedVerified.playUrl || matchedVerified.url_resolved || matchedVerified.url,
      url_resolved: matchedVerified.playUrl || matchedVerified.url_resolved || matchedVerified.url,
      url: matchedVerified.url || matchedVerified.playUrl || matchedVerified.url_resolved,
      favicon: matchedVerified.favicon || station.favicon,
      countrycode: 'TR',
      country: 'Turkey',
      codec: matchedVerified.codec || station.codec || 'HLS'
    };
  }
  return station;
}

const GUARANTEED_TURKISH_STATIONS = mergeVerifiedAndApiStations(VERIFIED_TURKISH_STATIONS, ALL_TURKISH_STATIONS);

function deduplicateStationsByName(list: RadioStation[]): RadioStation[] {
  const seen = new Set<string>();
  const result: RadioStation[] = [];

  for (const rawItem of list) {
    if (!rawItem || !rawItem.name) continue;
    const item = enrichWithVerifiedStationData(rawItem);
    if (isStationBlocked(item)) continue;
    const key = normalizeName(item.name);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }

  return result;
}

function mergeVerifiedAndApiStations(verified: RadioStation[], apiStations: RadioStation[]): RadioStation[] {
  const result: RadioStation[] = [];
  const apiMap = new Map<string, RadioStation>();

  for (const s of apiStations) {
    if (!s || !s.name) continue;
    const key = normalizeName(s.name);
    if (!apiMap.has(key)) {
      apiMap.set(key, s);
    }
  }

  const addedKeys = new Set<string>();

  for (const v of verified) {
    const key = normalizeName(v.name);
    addedKeys.add(key);

    const enriched = enrichWithVerifiedStationData(v);
    const apiMatch = apiMap.get(key);
    if (apiMatch) {
      result.push({
        ...apiMatch,
        ...enriched,
        stationuuid: enriched.stationuuid || apiMatch.stationuuid,
        playUrl: enriched.playUrl || apiMatch.playUrl || apiMatch.url_resolved || apiMatch.url,
        url_resolved: enriched.playUrl || apiMatch.url_resolved || enriched.url_resolved || apiMatch.url,
        url: enriched.url || apiMatch.url || apiMatch.url_resolved,
        favicon: enriched.favicon || apiMatch.favicon
      });
    } else {
      result.push(enriched);
    }
  }

  for (const s of apiStations) {
    if (!s || !s.name) continue;
    const key = normalizeName(s.name);
    if (!addedKeys.has(key)) {
      addedKeys.add(key);
      result.push(enrichWithVerifiedStationData(s));
    }
  }

  return result;
}

import { normalizeTurkishText, turkishIncludes, turkishMatchScore } from '../utils/turkishSearch';

export interface CountryStationsResult {
  ok: boolean;
  countryCode: string;
  stations: RadioStation[];
  fetchedAt: number;
  source: 'local' | 'api' | 'mirror' | 'cache';
  error?: string;
  aborted?: boolean;
}

const countryCache = new Map<string, { stations: RadioStation[]; fetchedAt: number; source: 'local' | 'api' | 'mirror' }>();

export function getCachedCountryStations(countryCode: string): { stations: RadioStation[]; fetchedAt: number; source: 'local' | 'api' | 'mirror' } | null {
  const codeUpper = (countryCode || 'TR').toUpperCase().trim();
  if (codeUpper === 'TR') {
    return { stations: ALL_TURKISH_STATIONS, fetchedAt: Date.now(), source: 'local' };
  }
  return countryCache.get(codeUpper) || null;
}

async function fetchFromRadioBrowserDirectWithSignal(path: string, externalSignal?: AbortSignal): Promise<any[]> {
  for (const mirror of RADIO_BROWSER_MIRRORS) {
    if (externalSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const onExternalAbort = () => controller.abort();
      externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

      const res = await fetch(`${mirror}${path}`, {
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      externalSignal?.removeEventListener('abort', onExternalAbort);

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          if (Array.isArray(data)) {
            return data;
          }
        }
      }
    } catch (e: any) {
      if (externalSignal?.aborted || e?.name === 'AbortError') {
        throw e;
      }
      // try next mirror
    }
  }
  throw new Error('NETWORK_UNAVAILABLE');
}

export async function getStationsByCountryResult(
  countryCode = 'TR',
  page = 1,
  signal?: AbortSignal
): Promise<CountryStationsResult> {
  const codeUpper = (countryCode || 'TR').toUpperCase().trim();

  if (codeUpper === 'TR' && page === 1) {
    return {
      ok: true,
      countryCode: 'TR',
      stations: ALL_TURKISH_STATIONS,
      fetchedAt: Date.now(),
      source: 'local',
    };
  }

  let networkFailed = false;

  // 1. Try local Express API route (if running full-stack)
  try {
    const res = await fetch(`/api/radio/stations?country=${encodeURIComponent(codeUpper)}&page=${page}`, { signal });
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          const deduped = codeUpper === 'TR' ? ALL_TURKISH_STATIONS : deduplicateStationsByName(data);
          const fetchedAt = Date.now();
          if (page === 1) {
            countryCache.set(codeUpper, { stations: deduped, fetchedAt, source: 'api' });
          }
          return { ok: true, countryCode: codeUpper, stations: deduped, fetchedAt, source: 'api' };
        }
      }
    } else {
      networkFailed = true;
    }
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError') {
      return { ok: false, countryCode: codeUpper, stations: [], fetchedAt: 0, source: 'api', aborted: true };
    }
    networkFailed = true;
  }

  // 2. Direct client-side fetch from Radio-Browser API mirrors
  try {
    const limit = 300;
    const offset = (page - 1) * limit;

    let rawList = await fetchFromRadioBrowserDirectWithSignal(
      `/json/stations/bycountrycodeexact/${encodeURIComponent(codeUpper)}?hidebroken=true&order=clickcount&reverse=true&limit=${limit}&offset=${offset}`,
      signal
    );

    if (!rawList || rawList.length === 0) {
      rawList = await fetchFromRadioBrowserDirectWithSignal(
        `/json/stations/bycountry/${encodeURIComponent(codeUpper)}?hidebroken=true&order=clickcount&reverse=true&limit=${limit}&offset=${offset}`,
        signal
      );
    }

    if (Array.isArray(rawList) && rawList.length > 0) {
      const formatted = rawList.map(formatRawStation);
      const deduped = deduplicateStationsByName(formatted);
      const fetchedAt = Date.now();
      if (page === 1) {
        countryCache.set(codeUpper, { stations: deduped, fetchedAt, source: 'mirror' });
      }
      return { ok: true, countryCode: codeUpper, stations: deduped, fetchedAt, source: 'mirror' };
    }

    return { ok: true, countryCode: codeUpper, stations: [], fetchedAt: Date.now(), source: 'mirror' };
  } catch (directErr: any) {
    if (signal?.aborted || directErr?.name === 'AbortError') {
      return { ok: false, countryCode: codeUpper, stations: [], fetchedAt: 0, source: 'mirror', aborted: true };
    }
    networkFailed = true;
  }

  // 3. Explicit cached fallback ONLY for the SAME requested country (never silently return TR for DE!)
  if (page === 1) {
    const cached = countryCache.get(codeUpper);
    if (cached && cached.stations.length > 0) {
      return {
        ok: true,
        countryCode: codeUpper,
        stations: cached.stations,
        fetchedAt: cached.fetchedAt,
        source: 'cache',
      };
    }
  }

  if (codeUpper === 'TR') {
    return { ok: true, countryCode: 'TR', stations: ALL_TURKISH_STATIONS, fetchedAt: Date.now(), source: 'local' };
  }

  return {
    ok: false,
    countryCode: codeUpper,
    stations: [],
    fetchedAt: 0,
    source: 'mirror',
    error: networkFailed
      ? `${codeUpper} istasyonlarına şu anda ulaşılamıyor. İnternet bağlantınızı kontrol edip tekrar deneyin.`
      : `${codeUpper} için istasyon bulunamadı.`,
  };
}

export async function getStationsByCountry(countryCode = 'TR', page = 1): Promise<RadioStation[]> {
  const res = await getStationsByCountryResult(countryCode, page);
  return res.stations;
}

export async function searchStations(params: {
  q?: string;
  name?: string;
  tag?: string;
  language?: string;
  country?: string;
  countrycode?: string;
  page?: number;
  signal?: AbortSignal;
}): Promise<RadioStation[]> {
  const query = (params.q || params.name || '').trim();
  const country = (params.country || params.countrycode || '').toUpperCase().trim();
  const tag = params.tag || '';
  const language = params.language || '';
  const page = params.page || 1;
  const signal = params.signal;

  const results: RadioStation[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  const pushUnique = (s: RadioStation) => {
    if (!s || !s.name || isStationBlocked(s)) return;
    const id = s.stationuuid || s.id || s.name;
    // Deduplicate identical station + country without merging regional variants
    const dedupeKey = `${normalizeTurkishText(s.name)}__${(s.countrycode || s.countryCode || '').toUpperCase()}__${normalizeTurkishText(s.state || '')}`;
    if (seenIds.has(id) || seenKeys.has(dedupeKey)) return;
    seenIds.add(id);
    seenKeys.add(dedupeKey);
    results.push(s);
  };

  // 1. Search local Turkish pool ONLY when global or TR
  if (query && (!country || country === 'TR')) {
    const matchedLocal = ALL_TURKISH_STATIONS.filter(s => {
      if (tag && s.tags && !turkishIncludes(s.tags, tag)) return false;
      return (
        turkishIncludes(s.name, query) ||
        (s.tags && turkishIncludes(s.tags, query)) ||
        (s.state && turkishIncludes(s.state, query))
      );
    });
    for (const s of matchedLocal) {
      pushUnique(s);
    }
  }

  // 2. Search cached country stations pool when searching inside a non-TR country (instant SWR3 match!)
  if (query && country && country !== 'TR') {
    const cached = countryCache.get(country);
    if (cached) {
      for (const s of cached.stations) {
        if (
          turkishIncludes(s.name, query) ||
          (s.tags && turkishIncludes(s.tags, query)) ||
          (s.state && turkishIncludes(s.state, query))
        ) {
          pushUnique(s);
        }
      }
    }
  }

  // 3. Fetch live from backend API
  let backendSucceeded = false;
  try {
    const queryParams = new URLSearchParams({ page: page.toString() });
    if (query) queryParams.set('q', query);
    if (country) queryParams.set('country', country);
    if (tag) queryParams.set('tag', tag);
    if (language) queryParams.set('language', language);

    const res = await fetch(`/api/radio/search?${queryParams.toString()}`, { signal });
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data)) {
          backendSucceeded = true;
          for (const s of data) {
            pushUnique(country === 'TR' ? enrichWithVerifiedStationData(s) : s);
          }
        }
      }
    }
  } catch (err: any) {
    if (signal?.aborted || err?.name === 'AbortError') {
      throw err;
    }
  }

  // 4. Direct Radio-Browser mirror search fallback (crucial for DE/SWR3 & static hosting)
  if (query && (!backendSucceeded || (country && country !== 'TR' && results.length === 0))) {
    try {
      const sp = new URLSearchParams({
        hidebroken: 'true',
        order: 'clickcount',
        reverse: 'true',
        limit: '60',
        name: query,
      });
      if (country) sp.set('countrycode', country);
      if (tag) sp.set('tag', tag);

      const raw = await fetchFromRadioBrowserDirectWithSignal(`/json/stations/search?${sp.toString()}`, signal);
      if (Array.isArray(raw)) {
        for (const item of raw) {
          pushUnique(formatRawStation(item));
        }
      }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        throw err;
      }
    }
  }

  // Strict exact-match-first sorting (votes only break ties inside same relevance tier!)
  if (query) {
    results.sort((a, b) => {
      const scoreA = turkishMatchScore(a.name, query);
      const scoreB = turkishMatchScore(b.name, query);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (b.votes || 0) - (a.votes || 0);
    });
  }

  return results;
}

export async function getTopStationsByCountry(countryCode = 'TR', page = 1): Promise<RadioStation[]> {
  return getStationsByCountry(countryCode, page);
}

export async function getStationsByTag(categoryOrTag: string, countrycode = 'TR'): Promise<RadioStation[]> {
  const cat = GENRE_CATEGORIES.find(c => c.id === categoryOrTag || c.tag === categoryOrTag);
  const searchTags = cat?.tags && cat.tags.length > 0 ? cat.tags : [categoryOrTag];

  let aggregated: RadioStation[] = [];

  // Fetch stations for up to 3 associated tags in parallel
  await Promise.all(
    searchTags.slice(0, 3).map(async (tag) => {
      try {
        const list = await searchStations({ tag, country: countrycode, page: 1 });
        if (list.length > 0) {
          aggregated.push(...list);
        }
      } catch (e) {
        // ignore single tag query failure
      }
    })
  );

  // Merge with verified stations matching this category
  const verifiedMatches = VERIFIED_TURKISH_STATIONS.filter(s => matchesCategory(s, cat?.id || categoryOrTag));
  aggregated = [...verifiedMatches, ...aggregated];

  const result = deduplicateStationsByName(aggregated);
  if (result.length > 0) return result;

  // Fallback: if tag returned 0 results, return top country stations so page is never empty
  const countryStations = await getStationsByCountry(countrycode, 1);
  return countryStations;
}

export async function getCountries(): Promise<RadioCountry[]> {
  try {
    const res = await fetch('/api/radio/countries');
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          return data;
        }
      }
    }
  } catch (err) {
    console.warn('Failed to fetch countries backend:', err);
  }

  // Direct fetch fallback for static hosting
  try {
    const data = await fetchFromRadioBrowserDirect('/json/countries?hidebroken=true&order=stationcount&reverse=true');
    if (Array.isArray(data) && data.length > 0) {
      return data.map((c: any) => ({
        name: c.name,
        code: c.iso_3166_1 || c.code || '',
        iso_3166_1: c.iso_3166_1 || c.code || '',
        stationCount: c.stationcount || 0,
        stationcount: c.stationcount || 0
      }));
    }
  } catch (e) {}

  return ALL_COUNTRIES.map(c => ({
    code: c.code,
    iso_3166_1: c.code,
    name: c.name,
    stationCount: 0,
    stationcount: 0
  }));
}

export async function getPopularTags(): Promise<{ name: string; stationCount: number }[]> {
  try {
    const res = await fetch('/api/radio/tags');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.warn('Failed to fetch tags:', err);
  }

  return [
    { name: 'pop', stationCount: 2500 },
    { name: 'news', stationCount: 1800 },
    { name: 'rock', stationCount: 1500 },
    { name: 'talk', stationCount: 1200 },
    { name: 'classical', stationCount: 900 },
    { name: 'jazz', stationCount: 800 },
    { name: 'folk', stationCount: 600 }
  ];
}

export async function registerStationClick(stationId: string): Promise<void> {
  if (!stationId) return;
  try {
    fetch('/api/radio/click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stationId })
    }).catch(() => {});
  } catch {
    // Non-blocking fire-and-forget
  }
}

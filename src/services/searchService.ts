import { RadioStation, PodcastShow } from '../types';
import { ALL_TURKISH_STATIONS } from '../data/fallbackStations';
import {
  getLocalCuratedPodcasts,
  searchPodcasts,
  searchPodcastEpisodes,
  EpisodeSearchHit,
} from './podcastApi';
import { getCachedCountryStations, searchStations } from './radioApi';
import {
  calculateRelevanceScore,
  normalizeTurkishText,
  turkishIncludes,
  turkishMatchScore,
} from '../utils/turkishSearch';

export type SearchScope = 'all' | 'radio' | 'podcast' | 'episode';
export type { EpisodeSearchHit };

export interface UnifiedSearchResult {
  query: string;
  countryCode: string;
  radios: RadioStation[];
  podcasts: PodcastShow[];
  radioTotal: number;
  podcastTotal: number;
  radiosStatus: 'idle' | 'loading' | 'ready' | 'error';
  podcastsStatus: 'idle' | 'loading' | 'ready' | 'error';
  /** True if the best exact radio match equals or outranks the best podcast match */
  preferRadiosFirst: boolean;
  /** True if podcast language cannot be verified as Turkish */
  podcastsLanguageUnverified: boolean;
}

/**
 * Deduplicates identical station + country + regional variant without collapsing distinct regions
 * (e.g., keeps "Kral FM" and "Kral Pop", keeps "NTV Radyo İstanbul" and "NTV Radyo Ankara").
 */
export function deduplicateSearchRadios(stations: RadioStation[]): RadioStation[] {
  const seen = new Set<string>();
  const out: RadioStation[] = [];
  for (const s of stations) {
    if (!s || !s.name) continue;
    const key = `${normalizeTurkishText(s.name)}__${(s.countrycode || s.countryCode || '').toUpperCase()}__${normalizeTurkishText(s.state || '')}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

export function scoreRadioStation(station: RadioStation, query: string): number {
  const titleScore = turkishMatchScore(station.name, query);
  if (titleScore > 0) return titleScore;
  const multiScore = calculateRelevanceScore(
    station.name,
    station.state || '',
    station.tags || '',
    station.mainCategory || '',
    query
  );
  return multiScore;
}

export function scorePodcastShow(show: PodcastShow, query: string): number {
  return calculateRelevanceScore(
    show.title,
    show.publisher || '',
    show.category || '',
    show.description || '',
    query
  );
}

/**
 * Synchronously computes instant local suggestions using the EXACT same pool,
 * Turkish normalization, and exact-match-first scoring as the full search page.
 * Ensures e.g. SWR3 under DE shows up in suggestions AND results identically.
 */
export function getLocalSearchMatches(params: {
  query: string;
  countryCode: string;
  activeCountryStations?: RadioStation[];
  scope?: SearchScope;
}): {
  radios: RadioStation[];
  podcasts: PodcastShow[];
  bestRadioScore: number;
  bestPodcastScore: number;
  preferRadiosFirst: boolean;
} {
  const query = (params.query || '').trim();
  const countryCode = (params.countryCode || 'TR').toUpperCase();
  const scope = params.scope || 'all';

  if (!query) {
    return { radios: [], podcasts: [], bestRadioScore: 0, bestPodcastScore: 0, preferRadiosFirst: true };
  }

  // 1. Radio pool strictly scoped to active country (never leak TR into DE!)
  let radioPool: RadioStation[] = [];
  if (scope === 'all' || scope === 'radio') {
    if (countryCode === 'TR') {
      radioPool = params.activeCountryStations && params.activeCountryStations.length > 0 &&
        params.activeCountryStations.every((s) => (s.countrycode || s.countryCode || 'TR').toUpperCase() === 'TR')
        ? [...params.activeCountryStations, ...ALL_TURKISH_STATIONS]
        : ALL_TURKISH_STATIONS;
    } else if (params.activeCountryStations && params.activeCountryStations.length > 0) {
      radioPool = params.activeCountryStations.filter(
        (s) => (s.countrycode || s.countryCode || '').toUpperCase() === countryCode
      );
    } else {
      const cached = getCachedCountryStations(countryCode);
      if (cached) radioPool = cached.stations;
    }
  }

  const dedupedPool = deduplicateSearchRadios(radioPool);
  const scoredRadios = dedupedPool
    .map((station) => ({
      station,
      score: scoreRadioStation(station, query),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.station.votes || 0) - (a.station.votes || 0);
    });

  // 2. Podcast pool (only when scope allows)
  let scoredPodcasts: { show: PodcastShow; score: number }[] = [];
  if (scope === 'all' || scope === 'podcast') {
    const localPodcasts = getLocalCuratedPodcasts();
    scoredPodcasts = localPodcasts
      .map((show) => ({
        show,
        score: scorePodcastShow(show, query),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (b.show.releaseDateMillis || 0) - (a.show.releaseDateMillis || 0);
      });
  }

  const bestRadioScore = scoredRadios[0]?.score || 0;
  const bestPodcastScore = scoredPodcasts[0]?.score || 0;

  // Prefer Radios first whenever there is an exact/strong radio match (e.g. "Kafa Radyo"!)
  const preferRadiosFirst =
    bestRadioScore >= bestPodcastScore || bestRadioScore >= 800;

  return {
    radios: scoredRadios.map((x) => x.station),
    podcasts: scoredPodcasts.map((x) => x.show),
    bestRadioScore,
    bestPodcastScore,
    preferRadiosFirst,
  };
}

/**
 * Runs a full abortable search across radios (scoped strictly to countryCode unless 'GLOBAL')
 * and podcasts (independent source), preserving exact-match ranking and never mixing old countries.
 */
export async function runUnifiedSearch(params: {
  query: string;
  countryCode: string;
  scope?: SearchScope;
  activeCountryStations?: RadioStation[];
  episodeSort?: 'relevant' | 'newest';
  episodeDuration?: 'all' | 'short' | 'medium' | 'long';
  episodeDate?: 'all' | '7d' | '30d' | '1y';
  episodeCategory?: string;
  signal?: AbortSignal;
  onPartial?: (partial: { radios?: RadioStation[]; podcasts?: PodcastShow[] }) => void;
}): Promise<{
  radios: RadioStation[];
  podcasts: PodcastShow[];
  episodes: EpisodeSearchHit[];
  episodeTotal: number;
  episodeError: string | null;
  indexedEpisodes?: number;
  radioError: boolean;
  podcastError: boolean;
  preferRadiosFirst: boolean;
}> {
  const query = (params.query || '').trim();
  const isGlobal = params.countryCode === 'GLOBAL';
  const countryCode = isGlobal ? '' : (params.countryCode || 'TR').toUpperCase();
  const scope = params.scope || 'all';
  const signal = params.signal;

  if (!query) {
    return {
      radios: [],
      podcasts: [],
      episodes: [],
      episodeTotal: 0,
      episodeError: null,
      radioError: false,
      podcastError: false,
      preferRadiosFirst: true,
    };
  }

  const wantRadios = scope === 'all' || scope === 'radio';
  const wantPodcasts = scope === 'all' || scope === 'podcast';
  const wantEpisodes = scope === 'all' || scope === 'episode';

  const local = getLocalSearchMatches({
    query,
    countryCode: isGlobal ? 'TR' : countryCode,
    activeCountryStations: isGlobal ? ALL_TURKISH_STATIONS : params.activeCountryStations,
    scope,
  });

  if (params.onPartial) {
    params.onPartial({
      radios: wantRadios ? local.radios : [],
      podcasts: wantPodcasts ? local.podcasts : [],
    });
  }

  let finalRadios: RadioStation[] = wantRadios ? [...local.radios] : [];
  let finalPodcasts: PodcastShow[] = wantPodcasts ? [...local.podcasts] : [];
  let finalEpisodes: EpisodeSearchHit[] = [];
  let episodeTotal = 0;
  let episodeError: string | null = null;
  let indexedEpisodes: number | undefined;
  let radioError = false;
  let podcastError = false;

  const tasks: Promise<void>[] = [];

  if (wantRadios) {
    tasks.push(
      (async () => {
        try {
          const remote = await searchStations({
            q: query,
            country: countryCode || undefined,
            signal,
          });
          if (signal?.aborted) return;

          const combined = deduplicateSearchRadios([...finalRadios, ...remote]);
          const strictlyScoped = isGlobal
            ? combined
            : combined.filter(
                (s) => (s.countrycode || s.countryCode || '').toUpperCase() === countryCode
              );
          strictlyScoped.sort((a, b) => {
            const sa = scoreRadioStation(a, query);
            const sb = scoreRadioStation(b, query);
            if (sb !== sa) return sb - sa;
            return (b.votes || 0) - (a.votes || 0);
          });
          finalRadios = strictlyScoped;
        } catch (err: any) {
          if (signal?.aborted || err?.name === 'AbortError') return;
          radioError = true;
        }
      })()
    );
  }

  if (wantPodcasts) {
    tasks.push(
      (async () => {
        try {
          const remote = await searchPodcasts(query);
          if (signal?.aborted) return;

          const seen = new Set<string>();
          const merged: PodcastShow[] = [];
          for (const p of [...finalPodcasts, ...remote]) {
            const key = (p.feedUrl || p.id || p.title).toLowerCase().trim();
            if (seen.has(key)) continue;
            if (
              turkishIncludes(p.title, query) ||
              turkishIncludes(p.publisher || '', query) ||
              turkishIncludes(p.category || '', query) ||
              turkishIncludes(p.description || '', query)
            ) {
              seen.add(key);
              merged.push(p);
            }
          }
          merged.sort((a, b) => {
            const sa = scorePodcastShow(a, query);
            const sb = scorePodcastShow(b, query);
            if (sb !== sa) return sb - sa;
            return (b.releaseDateMillis || 0) - (a.releaseDateMillis || 0);
          });
          finalPodcasts = merged;
        } catch (err: any) {
          if (signal?.aborted || err?.name === 'AbortError') return;
          podcastError = true;
        }
      })()
    );
  }

  if (wantEpisodes) {
    tasks.push(
      (async () => {
        try {
          const epRes = await searchPodcastEpisodes({
            query,
            sort: params.episodeSort || 'relevant',
            duration: params.episodeDuration || 'all',
            date: params.episodeDate || 'all',
            category: params.episodeCategory || 'all',
            limit: scope === 'episode' ? 40 : 12,
            signal,
          });
          if (signal?.aborted) return;
          if (epRes.success) {
            finalEpisodes = epRes.items;
            episodeTotal = epRes.total;
            indexedEpisodes = epRes.indexedEpisodes;
          } else {
            episodeError = epRes.error || 'Bölüm araması şu anda kullanılamıyor.';
          }
        } catch (err: any) {
          if (signal?.aborted || err?.name === 'AbortError') return;
          episodeError = 'Bölüm araması şu anda kullanılamıyor.';
        }
      })()
    );
  }

  await Promise.all(tasks);

  const bestR = finalRadios[0] ? scoreRadioStation(finalRadios[0], query) : 0;
  const bestP = finalPodcasts[0] ? scorePodcastShow(finalPodcasts[0], query) : 0;
  const preferRadiosFirst = bestR >= bestP || bestR >= 800;

  return {
    radios: finalRadios,
    podcasts: finalPodcasts,
    episodes: finalEpisodes,
    episodeTotal,
    episodeError,
    indexedEpisodes,
    radioError,
    podcastError,
    preferRadiosFirst,
  };
}

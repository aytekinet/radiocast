export type AppTab =
  | 'discover'
  | 'countries'
  | 'search'
  | 'podcasts'
  | 'favorites'
  | 'history'
  | 'playlists'
  | 'downloads'
  | 'settings'
  | 'legal';

export type SearchResultType = 'all' | 'radio' | 'podcast' | 'episode';

export interface ParsedHashState {
  tab: AppTab;
  query: string;
  type: SearchResultType;
  country: string;
  podcastId: string;
  explicitCountry: boolean;
}

const VALID_TABS: Set<AppTab> = new Set([
  'discover',
  'countries',
  'search',
  'podcasts',
  'favorites',
  'history',
  'playlists',
  'downloads',
  'settings',
  'legal',
]);

export function normalizeCountryCode(code?: string | null): string {
  if (!code) return '';
  const cleaned = code.trim().toUpperCase().replace(/[^A-Z]/g, '');
  return cleaned.length === 2 ? cleaned : '';
}

export function normalizeSearchType(type?: string | null): SearchResultType {
  const t = (type || '').trim().toLowerCase();
  if (t === 'radio' || t === 'radios' || t === 'radyo' || t === 'radyolar') return 'radio';
  if (t === 'podcast' || t === 'podcasts' || t === 'podcastler') return 'podcast';
  if (t === 'episode' || t === 'episodes' || t === 'bolum' || t === 'bolumler' || t === 'bölüm' || t === 'bölümler') {
    return 'episode';
  }
  return 'all';
}

export function parseHashState(rawHash: string, fallbackCountry = 'TR'): ParsedHashState {
  const safeFallback = normalizeCountryCode(fallbackCountry) || 'TR';
  const hash = (rawHash || '').replace(/^#\/?/, '').trim();
  if (!hash) {
    return {
      tab: 'discover',
      query: '',
      type: 'all',
      country: safeFallback,
      podcastId: '',
      explicitCountry: false,
    };
  }

  const qMarkIdx = hash.indexOf('?');
  const pathPart = qMarkIdx >= 0 ? hash.slice(0, qMarkIdx) : hash;
  const queryPart = qMarkIdx >= 0 ? hash.slice(qMarkIdx + 1) : '';
  const params = new URLSearchParams(queryPart);

  const segments = pathPart.split('/').filter(Boolean);
  const rawTab = (segments[0] || 'discover').toLowerCase();
  const second = segments[1] ? decodeURIComponent(segments[1]) : '';

  // Map Turkish / legacy aliases
  let tab: AppTab = 'discover';
  if (rawTab === 'kesfet') tab = 'discover';
  else if (rawTab === 'ara') tab = 'search';
  else if (rawTab === 'kitaplik' || rawTab === 'library') tab = 'favorites';
  else if (rawTab === 'ulkeler' || rawTab === 'radyolar' || rawTab === 'radios') tab = 'countries';
  else if (VALID_TABS.has(rawTab as AppTab)) tab = rawTab as AppTab;

  const query = (params.get('q') || '').trim();
  const type = normalizeSearchType(params.get('type'));
  const paramCountry = normalizeCountryCode(params.get('country'));
  const pathCountry = tab === 'countries' ? normalizeCountryCode(second) : '';
  const resolvedCountry = paramCountry || pathCountry || safeFallback;
  const explicitCountry = Boolean(paramCountry || pathCountry);

  const podcastId = tab === 'podcasts' && second ? second : '';

  // If hash has ?q= without explicit tab (rare legacy), go to search
  if (!VALID_TABS.has(rawTab as AppTab) && query && tab === 'discover') {
    tab = 'search';
  }

  return {
    tab,
    query,
    type,
    country: resolvedCountry,
    podcastId,
    explicitCountry,
  };
}

export function buildSearchHash(
  query: string,
  type: SearchResultType = 'all',
  country = 'TR'
): string {
  const params = new URLSearchParams();
  const cleanQ = query.trim();
  if (cleanQ) params.set('q', cleanQ);
  params.set('type', normalizeSearchType(type));
  const cc = normalizeCountryCode(country);
  if (cc) params.set('country', cc);
  const qs = params.toString();
  return qs ? `#search?${qs}` : '#search';
}

export function buildHashUrl(state: {
  tab: AppTab;
  query?: string;
  type?: SearchResultType;
  country?: string;
  podcastId?: string;
}): string {
  if (state.tab === 'search') {
    return buildSearchHash(state.query || '', state.type || 'all', state.country || 'TR');
  }
  if (state.tab === 'podcasts' && state.podcastId) {
    return `#podcasts/${encodeURIComponent(state.podcastId)}`;
  }
  if (state.tab === 'countries') {
    const cc = normalizeCountryCode(state.country);
    if (cc && cc !== 'TR') {
      return `#countries/${cc}`;
    }
    return '#countries';
  }
  return `#${state.tab}`;
}

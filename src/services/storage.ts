import { AppSettings, Playlist, RadioStation, RecentlyPlayedItem, PlayableItem, PodcastEpisode, RadioGroup } from '../types';

const FAVORITES_KEY = 'radyo_dunyasi_favorites_v1';
const RECENTLY_PLAYED_KEY = 'radyo_dunyasi_recent_v1';
const PLAYLISTS_KEY = 'radyo_dunyasi_playlists_v1';
const SETTINGS_KEY = 'radyo_dunyasi_settings_v1';
const RADIO_GROUPS_KEY = 'radiocast_radio_groups_v1';
export interface PodcastProgressEntry {
  timeSeconds: number;
  durationSeconds?: number;
  completed?: boolean;
  updatedAt?: number;
  episode?: PodcastEpisode;
}

const PODCAST_PROGRESS_KEY = 'radyo_dunyasi_podcast_progress_v1';
const LAST_ITEM_KEY = 'radyo_dunyasi_last_item_v1';

export function getAllPodcastProgress(): Record<string, PodcastProgressEntry> {
  try {
    const raw = localStorage.getItem(PODCAST_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const result: Record<string, PodcastProgressEntry> = {};
    for (const id in parsed) {
      const val = parsed[id];
      if (typeof val === 'number') {
        result[id] = { timeSeconds: val, completed: false };
      } else if (val && typeof val === 'object') {
        result[id] = {
          timeSeconds: Number(val.timeSeconds || val.time || 0),
          durationSeconds: val.durationSeconds ? Number(val.durationSeconds) : undefined,
          completed: Boolean(val.completed),
          updatedAt: val.updatedAt ? Number(val.updatedAt) : undefined,
          episode: val.episode || undefined
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function getPodcastProgress(episodeId: string): number {
  const all = getAllPodcastProgress();
  return all[episodeId]?.timeSeconds || 0;
}

export function getPodcastProgressEntry(episodeId: string): PodcastProgressEntry | null {
  const all = getAllPodcastProgress();
  return all[episodeId] || null;
}

export function savePodcastProgress(
  episodeId: string,
  timeSeconds: number,
  durationSeconds?: number,
  completed?: boolean,
  episode?: PodcastEpisode,
  options?: { allowResetToZero?: boolean; mediaVerifiedDuration?: boolean }
): void {
  try {
    if (!episodeId) return;
    const all = getAllPodcastProgress();
    const existing = all[episodeId] || { timeSeconds: 0 };

    const incomingTime = Number.isFinite(timeSeconds) ? Math.max(0, timeSeconds) : 0;
    const nextTime =
      !options?.allowResetToZero && completed !== true && incomingTime === 0 && existing.timeSeconds > 0
        ? existing.timeSeconds
        : incomingTime;

    const incomingDur = durationSeconds && Number.isFinite(durationSeconds) && durationSeconds > 0
      ? Math.round(durationSeconds)
      : 0;
    const dur = options?.mediaVerifiedDuration && incomingDur > 0
      ? incomingDur
      : (incomingDur > 0 ? incomingDur : existing.durationSeconds);

    const epObj = episode
      ? (dur && dur > 0 ? { ...episode, durationSeconds: dur } : episode)
      : (existing.episode && dur && dur > 0 ? { ...existing.episode, durationSeconds: dur } : existing.episode);

    // Auto mark completed only when duration is valid and saved time <= duration + small tolerance
    const isCompleted = completed !== undefined
      ? completed
      : (dur && dur > 0 && nextTime <= dur + 5 ? nextTime >= dur * 0.92 : Boolean(existing.completed));

    all[episodeId] = {
      timeSeconds: nextTime,
      durationSeconds: dur,
      completed: isCompleted,
      updatedAt: Date.now(),
      episode: epObj
    };

    localStorage.setItem(PODCAST_PROGRESS_KEY, JSON.stringify(all));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('podcastProgressChanged', {
        detail: { episodeId, entry: all[episodeId] }
      }));
    }
  } catch (err) {
    console.warn('Failed to save podcast progress', err);
  }
}

export function markPodcastEpisodeCompleted(episodeId: string, completed: boolean, durationSeconds?: number, episode?: PodcastEpisode): void {
  const all = getAllPodcastProgress();
  const existing = all[episodeId] || { timeSeconds: 0 };
  const dur = durationSeconds || existing.durationSeconds || 0;

  savePodcastProgress(
    episodeId,
    completed ? (dur > 0 ? dur : 0) : 0,
    dur,
    completed,
    episode || existing.episode,
    { allowResetToZero: !completed }
  );
}

const RECENT_COUNTRIES_KEY = 'radiocast_recent_countries_v1';

export function getRecentCountries(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_COUNTRIES_KEY);
    if (!raw) return ['TR'];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return ['TR'];
    return parsed.filter((c): c is string => typeof c === 'string' && c.length === 2);
  } catch {
    return ['TR'];
  }
}

export function addRecentCountry(code: string): void {
  const cc = (code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return;
  try {
    const existing = getRecentCountries().filter((c) => c !== cc);
    const next = [cc, ...existing].slice(0, 6);
    localStorage.setItem(RECENT_COUNTRIES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function clearPodcastProgress(episodeId?: string): void {
  try {
    if (episodeId) {
      const all = getAllPodcastProgress();
      delete all[episodeId];
      localStorage.setItem(PODCAST_PROGRESS_KEY, JSON.stringify(all));
    } else {
      localStorage.removeItem(PODCAST_PROGRESS_KEY);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('podcastProgressChanged', { detail: {} }));
    }
  } catch (err) {
    console.warn('Failed to clear podcast progress', err);
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'dark',
  themePalette: 'cosmic-slate',
  lowDataMode: false,
  defaultCountry: 'TR',
  autoPlayLastStation: false,
  carResumeEnabled: false,
  volume: 0.8,
  locale: 'tr',
  podcastAutoNext: true,
  clock24h: true
};

export function isSyntheticPodcastStation(station: Partial<RadioStation> | null | undefined): boolean {
  if (!station) return false;
  const uuid = (station.stationuuid || station.id || '').toLowerCase();
  const tags = (station.tags || '').toLowerCase();
  return uuid.startsWith('podcast-') || tags === 'podcast' || tags.startsWith('podcast,');
}

export function getStoredFavorites(): RadioStation[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed: RadioStation[] = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const legacyPodcasts = parsed.filter((s) => isSyntheticPodcastStation(s));
    if (legacyPodcasts.length > 0) {
      const cleanStations = parsed.filter((s) => !isSyntheticPodcastStation(s));
      saveFavorites(cleanStations);

      try {
        const existingEps = getStoredFavoriteEpisodes();
        const nextEps = [...existingEps];
        let epsChanged = false;
        for (const s of legacyPodcasts) {
          const epId = (s.stationuuid || s.id || '').replace(/^podcast-/, '') || `ep-${Date.now()}`;
          if (!nextEps.some((e) => e && e.id === epId)) {
            const rawTagShow = (s.tags || '').replace(/^podcast,?\s*/i, '').trim();
            nextEps.unshift({
              id: epId,
              showId: '',
              showTitle: s.homepage || rawTagShow || 'Podcast',
              title: s.name || 'Podcast Bölümü',
              description: '',
              audioUrl: s.playUrl || s.url_resolved || s.url || '',
              coverUrl: s.favicon || '',
              durationSeconds: 0,
              publishedDate: '',
              category: 'Podcast'
            });
            epsChanged = true;
          }
        }
        if (epsChanged) {
          saveFavoriteEpisodes(nextEps);
        }
      } catch {
        // ignore migration error for episodes
      }

      return cleanStations;
    }

    return parsed;
  } catch {
    return [];
  }
}

export function saveFavorites(favorites: RadioStation[]): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  } catch (err) {
    console.warn('Failed to save favorites to localStorage', err);
  }
}

export function toggleFavoriteStation(station: RadioStation): RadioStation[] {
  if (isSyntheticPodcastStation(station)) {
    return getStoredFavorites();
  }
  const favorites = getStoredFavorites();
  const stationId = station.id || station.stationuuid;
  const exists = favorites.some(s => (s.id || s.stationuuid) === stationId);
  
  let updated: RadioStation[];
  if (exists) {
    updated = favorites.filter(s => (s.id || s.stationuuid) !== stationId);
  } else {
    updated = [station, ...favorites];
  }
  
  saveFavorites(updated);
  return updated;
}

// Favorite Podcast Shows Storage
const FAVORITE_PODCASTS_KEY = 'radyo_dunyasi_fav_podcasts_v1';
const FAVORITE_EPISODES_KEY = 'radyo_dunyasi_fav_episodes_v1';

export function getStoredFavoritePodcasts(): any[] {
  try {
    const raw = localStorage.getItem(FAVORITE_PODCASTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveFavoritePodcasts(podcasts: any[]): void {
  try {
    localStorage.setItem(FAVORITE_PODCASTS_KEY, JSON.stringify(podcasts));
  } catch (err) {
    console.warn('Failed to save favorite podcasts', err);
  }
}

export function toggleFavoritePodcastShow(show: any): any[] {
  const favorites = getStoredFavoritePodcasts();
  const showId = show.id || show.feedUrl;
  const exists = favorites.some(s => (s.id || s.feedUrl) === showId);
  
  let updated: any[];
  if (exists) {
    updated = favorites.filter(s => (s.id || s.feedUrl) !== showId);
  } else {
    updated = [show, ...favorites];
  }
  
  saveFavoritePodcasts(updated);
  return updated;
}

// Favorite Podcast Episodes Storage
export function getStoredFavoriteEpisodes(): any[] {
  try {
    const raw = localStorage.getItem(FAVORITE_EPISODES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveFavoriteEpisodes(episodes: any[]): void {
  try {
    localStorage.setItem(FAVORITE_EPISODES_KEY, JSON.stringify(episodes));
  } catch (err) {
    console.warn('Failed to save favorite episodes', err);
  }
}

export function toggleFavoritePodcastEpisode(episode: any): any[] {
  const favorites = getStoredFavoriteEpisodes();
  const exists = favorites.some(e => e.id === episode.id);
  
  let updated: any[];
  if (exists) {
    updated = favorites.filter(e => e.id !== episode.id);
  } else {
    updated = [episode, ...favorites];
  }
  
  saveFavoriteEpisodes(updated);
  return updated;
}

export function getRecentlyPlayed(): RecentlyPlayedItem[] {
  try {
    const raw = localStorage.getItem(RECENTLY_PLAYED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function clearRecentlyPlayed(): void {
  try {
    localStorage.removeItem(RECENTLY_PLAYED_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('recentlyPlayedChanged', { detail: [] }));
    }
  } catch (err) {
    console.warn('Failed to clear recently played', err);
  }
}

export function addRecentlyPlayed(item: PlayableItem): RecentlyPlayedItem[] {
  try {
    const list = getRecentlyPlayed();
    let newItem: RecentlyPlayedItem | null = null;

    if (item.type === 'radio' && item.radio) {
      const id = item.radio.id || item.radio.stationuuid;
      newItem = {
        id: `radio-${id}`,
        type: 'radio',
        title: item.radio.name,
        subtitle: item.radio.tags ? item.radio.tags.split(',')[0] : (item.radio.country || 'Canlı Radyo'),
        coverUrl: item.radio.favicon || '',
        playedAt: Date.now(),
        radioStation: item.radio
      };
    } else if (item.type === 'podcast' && item.podcastEpisode) {
      newItem = {
        id: `podcast-${item.podcastEpisode.id}`,
        type: 'podcast',
        title: item.podcastEpisode.title,
        subtitle: item.podcastEpisode.showTitle,
        coverUrl: item.podcastEpisode.coverUrl || '',
        playedAt: Date.now(),
        podcastEpisode: item.podcastEpisode
      };
    } else if (item.type === 'audiobook' && item.audiobookTrack) {
      newItem = {
        id: `audiobook-${item.audiobookTrack.track.id}`,
        type: 'audiobook',
        title: item.audiobookTrack.track.title,
        subtitle: item.audiobookTrack.book.title,
        coverUrl: item.audiobookTrack.book.cover || '',
        playedAt: Date.now(),
        audiobookTrack: item.audiobookTrack
      };
    }

    if (!newItem) return list;

    // Deduplicate: remove any existing item with same ID or same radio station name
    const normalizedNewTitle = newItem.title.toLowerCase().trim();
    const filtered = list.filter(r => {
      if (r.id === newItem!.id) return false;
      if (newItem!.type === 'radio' && r.type === 'radio') {
        const normExisting = (r.title || '').toLowerCase().trim();
        if (normExisting === normalizedNewTitle) return false;
      }
      return true;
    });
    const updated = [newItem, ...filtered].slice(0, 50); // Keep max 50 items

    localStorage.setItem(RECENTLY_PLAYED_KEY, JSON.stringify(updated));
    saveLastPlayedItem(item);
    return updated;
  } catch (err) {
    console.warn('Failed to save recently played item:', err);
    return getRecentlyPlayed();
  }
}

export function saveLastPlayedItem(item: PlayableItem): void {
  try {
    localStorage.setItem(LAST_ITEM_KEY, JSON.stringify(item));
  } catch (err) {
    console.warn('Failed to save last item', err);
  }
}

export function getLastPlayedItem(): PlayableItem | null {
  try {
    const raw = localStorage.getItem(LAST_ITEM_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getStoredPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(PLAYLISTS_KEY);
    if (!raw) {
      const initial: Playlist[] = [
        {
          id: 'p-favorites',
          name: 'Favori İstasyonlarım',
          description: 'Sık dinlediğim radyolar',
          createdAt: Date.now(),
          stationUuids: []
        },
        {
          id: 'p-night',
          name: 'Gece & Slow',
          description: 'Gece saatlerinde sakin ve huzurlu müzikler',
          createdAt: Date.now(),
          stationUuids: []
        }
      ];
      localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function savePlaylists(playlists: Playlist[]): void {
  try {
    localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
  } catch (err) {
    console.warn('Failed to save playlists', err);
  }
}

export function getStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return { ...DEFAULT_SETTINGS, themeMode: 'light' };
    }
    return DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Failed to save settings', err);
  }
}

export interface UserBackupData {
  version: number;
  exportedAt: string;
  favorites: RadioStation[];
  favoritePodcasts: any[];
  favoriteEpisodes: any[];
  playlists: Playlist[];
  settings: AppSettings;
  podcastProgress: Record<string, PodcastProgressEntry>;
  recentlyPlayed: RecentlyPlayedItem[];
}

export function exportUserData(): string {
  const data: UserBackupData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    favorites: getStoredFavorites(),
    favoritePodcasts: getStoredFavoritePodcasts(),
    favoriteEpisodes: getStoredFavoriteEpisodes(),
    playlists: getStoredPlaylists(),
    settings: getStoredSettings(),
    podcastProgress: getAllPodcastProgress(),
    recentlyPlayed: getRecentlyPlayed()
  };
  return JSON.stringify(data, null, 2);
}

export function importUserData(jsonStr: string): boolean {
  try {
    const data = JSON.parse(jsonStr) as Partial<UserBackupData>;
    if (!data || typeof data !== 'object') return false;

    if (Array.isArray(data.favorites)) saveFavorites(data.favorites);
    if (Array.isArray(data.favoritePodcasts)) saveFavoritePodcasts(data.favoritePodcasts);
    if (Array.isArray(data.favoriteEpisodes)) saveFavoriteEpisodes(data.favoriteEpisodes);
    if (Array.isArray(data.playlists)) savePlaylists(data.playlists);
    if (data.settings && typeof data.settings === 'object') saveSettings({ ...DEFAULT_SETTINGS, ...data.settings });
    if (data.podcastProgress && typeof data.podcastProgress === 'object') {
      localStorage.setItem(PODCAST_PROGRESS_KEY, JSON.stringify(data.podcastProgress));
    }
    if (Array.isArray(data.recentlyPlayed)) {
      localStorage.setItem(RECENTLY_PLAYED_KEY, JSON.stringify(data.recentlyPlayed));
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('podcastProgressChanged', { detail: {} }));
    }
    return true;
  } catch (err) {
    console.warn('Failed to import user data:', err);
    return false;
  }
}

export function getStoredRadioGroups(): RadioGroup[] {
  try {
    const raw = localStorage.getItem(RADIO_GROUPS_KEY);
    if (!raw) {
      const initial: RadioGroup[] = [
        { id: 'group-favorites', name: 'Favorilerim', stationIds: [], createdAt: Date.now() },
        { id: 'group-night', name: 'Gece & Sakin', stationIds: [], createdAt: Date.now() }
      ];
      localStorage.setItem(RADIO_GROUPS_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function saveRadioGroups(groups: RadioGroup[]): void {
  try {
    localStorage.setItem(RADIO_GROUPS_KEY, JSON.stringify(groups));
  } catch (err) {
    console.warn('Failed to save radio groups:', err);
  }
}

export function createRadioGroup(name: string): RadioGroup {
  const groups = getStoredRadioGroups();
  const newGroup: RadioGroup = {
    id: `rg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    name: name.trim() || 'Yeni Grup',
    stationIds: [],
    createdAt: Date.now()
  };
  saveRadioGroups([...groups, newGroup]);
  return newGroup;
}

export function deleteRadioGroup(groupId: string): RadioGroup[] {
  const groups = getStoredRadioGroups().filter(g => g.id !== groupId);
  saveRadioGroups(groups);
  return groups;
}

export function toggleStationInGroup(groupId: string, stationId: string): RadioGroup[] {
  const groups = getStoredRadioGroups();
  const updated = groups.map(group => {
    if (group.id !== groupId) return group;
    const exists = group.stationIds.includes(stationId);
    return {
      ...group,
      stationIds: exists 
        ? group.stationIds.filter(id => id !== stationId)
        : [...group.stationIds, stationId]
    };
  });
  saveRadioGroups(updated);
  return updated;
}



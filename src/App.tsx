/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  RadioStation,
  Playlist,
  AppSettings,
  ThemePalette,
  AppThemeMode,
  PodcastShow,
  PodcastEpisode,
  PlayableItem,
  ReconnectState,
} from './types';
import {
  getStationsByCountryResult,
  searchStations,
} from './services/radioApi';
import { matchesCategory, matchesGroup, ALL_COUNTRIES } from './constants/categories';
import { ALL_TURKISH_STATIONS } from './data/fallbackStations';
import { CURATED_TURKISH_PODCASTS } from './data/curatedTurkishPodcasts';
import GENERATED_PODCAST_CATALOG from './data/generatedPodcastCatalog.json';
import { audioEngine, PlaybackStatus } from './services/audioEngine';
import {
  getStoredFavorites,
  toggleFavoriteStation,
  getStoredPlaylists,
  savePlaylists,
  getStoredSettings,
  saveSettings,
  saveFavorites,
  getStoredFavoritePodcasts,
  toggleFavoritePodcastShow,
  getStoredFavoriteEpisodes,
  toggleFavoritePodcastEpisode,
  addRecentCountry,
  getRecentlyPlayed,
} from './services/storage';
import {
  parseHashState,
  buildSearchHash,
  buildHashUrl,
  SearchResultType,
  AppTab,
} from './utils/urlState';
import { turkishMatchScore } from './utils/turkishSearch';

import { DesktopHeader } from './components/DesktopHeader';
import { Sidebar } from './components/Sidebar';
import { MobileNav } from './components/MobileNav';
import { PlayerBar } from './components/PlayerBar';
import { DiscoverView } from './components/DiscoverView';
import { PodcastView } from './components/PodcastView';
import { FavoritesView } from './components/FavoritesView';
import { PlaylistsView } from './components/PlaylistsView';
import { CountriesView } from './components/CountriesView';
import { SettingsView } from './components/SettingsView';
import { DownloadsView } from './components/DownloadsView';
import { SleepTimerModal } from './components/SleepTimerModal';
import { BigScreenModal } from './components/BigScreenModal';
import { LegalView, LegalPageType } from './components/LegalView';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { MobileSearchOverlay } from './components/MobileSearchOverlay';
import { SearchResultsView } from './components/SearchResultsView';
import { HistoryView } from './components/HistoryView';
import { IOSInstallGuideModal } from './components/IOSInstallGuideModal';
import { ListeningWrappedModal } from './components/ListeningWrappedModal';
import { WifiOff, Radio, Play, X } from 'lucide-react';

const LEGAL_ROUTES = [
  'copyright',
  'dmca',
  'takedown',
  'counter-notice',
  'privacy',
  'terms',
  'content-policy',
];

function getInitialRouteState() {
  let savedCountry = 'TR';
  if (typeof window !== 'undefined') {
    try {
      savedCountry = (localStorage.getItem('radiocast_selected_country') || 'TR').toUpperCase();
    } catch {
      savedCountry = 'TR';
    }
    const parsed = parseHashState(window.location.hash, savedCountry);
    const rawSeg = window.location.hash.replace(/^#\/?/, '').split('/')[0].split('?')[0].toLowerCase();
    const initialTab = LEGAL_ROUTES.includes(rawSeg)
      ? rawSeg
      : parsed.tab === 'countries'
      ? 'countries'
      : parsed.tab;
    return {
      tab: initialTab,
      query: parsed.query,
      type: parsed.type,
      country: parsed.explicitCountry ? parsed.country : savedCountry,
    };
  }
  return { tab: 'discover', query: '', type: 'all' as SearchResultType, country: savedCountry };
}

export default function App() {
  const initialRoute = useMemo(() => getInitialRouteState(), []);

  // Navigation & Settings
  const [activeTab, setActiveTab] = useState<string>(initialRoute.tab);
  const [searchTabType, setSearchTabType] = useState<SearchResultType>(initialRoute.type);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isWrappedOpen, setIsWrappedOpen] = useState(false);

  // In-app confirmation modal (avoids window.confirm)
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  // Scroll Position Preservation Container Ref
  const mainRef = useRef<HTMLDivElement>(null);
  const tabScrollPositions = useRef<Record<string, number>>({});

  const [settings, setSettings] = useState<AppSettings>(() => getStoredSettings());
  const [favorites, setFavorites] = useState<RadioStation[]>(() => getStoredFavorites());
  const [playlists, setPlaylists] = useState<Playlist[]>(() => getStoredPlaylists());
  const [favoritePodcasts, setFavoritePodcasts] = useState<PodcastShow[]>(() => getStoredFavoritePodcasts());
  const [favoriteEpisodes, setFavoriteEpisodes] = useState<PodcastEpisode[]>(() => getStoredFavoriteEpisodes());

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState<string>(initialRoute.query);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('all_groups');
  const [selectedCountry, setSelectedCountry] = useState<string>(initialRoute.country);
  const [quickFilter, setQuickFilter] = useState<'all' | 'popular' | 'aac'>('all');

  // Stations Data, Errors & Pagination
  const [stations, setStations] = useState<RadioStation[]>(() =>
    initialRoute.country === 'TR' ? ALL_TURKISH_STATIONS : []
  );
  const [isLoading, setIsLoading] = useState<boolean>(initialRoute.country !== 'TR');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [countryError, setCountryError] = useState<string | null>(null);
  const [countryFetchedAt, setCountryFetchedAt] = useState<number>(initialRoute.country === 'TR' ? Date.now() : 0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const activeStationRequestIdRef = useRef(0);
  const stationAbortRef = useRef<AbortController | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  // iOS & PWA Install Guide state
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isIOSModalOpen, setIsIOSModalOpen] = useState<boolean>(false);
  const [iosGuideDismissed, setIosGuideDismissed] = useState<boolean>(false);
  void iosGuideDismissed;

  // Refs for latest state inside URL sync callbacks
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;
  const searchTabTypeRef = useRef(searchTabType);
  searchTabTypeRef.current = searchTabType;
  const selectedCountryRef = useRef(selectedCountry);
  selectedCountryRef.current = selectedCountry;
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // Canonical hash writer
  const writeHistoryHash = useCallback(
    (
      tab: string,
      opts: { q?: string; type?: SearchResultType; country?: string; replace?: boolean } = {}
    ) => {
      if (typeof window === 'undefined' || !window.history) return;
      const q = opts.q !== undefined ? opts.q : searchQueryRef.current;
      const type = opts.type !== undefined ? opts.type : searchTabTypeRef.current;
      const country = (opts.country !== undefined ? opts.country : selectedCountryRef.current).toUpperCase();

      let targetHash: string;
      if (LEGAL_ROUTES.includes(tab)) {
        targetHash = `#${tab}`;
      } else {
        const canonicalTab: AppTab = tab === 'radios' ? 'countries' : (tab as AppTab);
        targetHash = buildHashUrl({ tab: canonicalTab, query: q, type, country });
      }

      try {
        const stateObj = { tab, q, type, country };
        if (opts.replace) {
          window.history.replaceState(stateObj, '', targetHash);
        } else if (window.location.hash !== targetHash) {
          window.history.pushState(stateObj, '', targetHash);
        }
      } catch {
        // Ignore iframe sandbox restriction
      }
    },
    []
  );

  // History & Tab Navigation
  const changeTab = useCallback(
    (newTab: string, pushHistory = true) => {
      if (mainRef.current) {
        tabScrollPositions.current[activeTabRef.current] = mainRef.current.scrollTop;
      }
      setActiveTab(newTab);
      if (pushHistory) {
        writeHistoryHash(newTab, { replace: false });
      }
      requestAnimationFrame(() => {
        if (mainRef.current) {
          mainRef.current.scrollTop = tabScrollPositions.current[newTab] ?? 0;
        }
      });
    },
    [writeHistoryHash]
  );

  // Switch active browsing country immediately (zero TR flash frame, never interrupts playback)
  const handleCountryChange = useCallback(
    (rawCountry: string) => {
      const next = (rawCountry || 'TR').trim().toUpperCase();
      if (!next) return;

      addRecentCountry(next);
      try {
        localStorage.setItem('radiocast_selected_country', next);
      } catch {
        // ignore
      }

      if (next === selectedCountryRef.current) return;

      // Cancel any in-flight country/station request right away
      stationAbortRef.current?.abort();
      activeStationRequestIdRef.current += 1;

      setSelectedCountry(next);
      setSelectedCategory('');
      setCountryError(null);
      setCountryFetchedAt(0);
      setPage(1);
      setHasMore(true);

      // Immediately swap station pool so zero frames of the old country leak under the new country
      if (next === 'TR' && !searchQueryRef.current.trim()) {
        setStations(ALL_TURKISH_STATIONS);
        setIsLoading(false);
        setCountryFetchedAt(Date.now());
      } else {
        setStations([]);
        setIsLoading(true);
      }

      const curTab = activeTabRef.current;
      if (curTab === 'search' || curTab === 'countries' || curTab === 'radios') {
        writeHistoryHash(curTab, { country: next, replace: false });
      }
    },
    [writeHistoryHash]
  );

  const handleUpdateSearchQuery = useCallback(
    (newQ: string) => {
      setSearchQuery(newQ);
      if (activeTabRef.current === 'search') {
        writeHistoryHash('search', { q: newQ, replace: true });
      }
    },
    [writeHistoryHash]
  );

  const handleUpdateSearchType = useCallback(
    (newType: SearchResultType) => {
      setSearchTabType(newType);
      if (activeTabRef.current === 'search') {
        writeHistoryHash('search', { type: newType, replace: false });
      }
    },
    [writeHistoryHash]
  );

  // Online status & PWA install prompt & iOS environment detection
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      const userAgent = navigator.userAgent || '';
      const iosDevice = /iPad|iPhone|iPod/.test(userAgent) && !(window as any).MSStream;
      const standaloneMode =
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as any).standalone === true;
      const dismissed = localStorage.getItem('pwa_ios_guide_dismissed') === 'true';

      setIsIOS(iosDevice);
      setIsStandalone(standaloneMode);
      setIosGuideDismissed(dismissed);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallPWA = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  // Sync URL hash <-> app state on mount, hashchange, and popstate (back/forward)
  useEffect(() => {
    const syncFromLocation = () => {
      const parsed = parseHashState(window.location.hash, selectedCountryRef.current || 'TR');
      const rawSeg = window.location.hash.replace(/^#\/?/, '').split('/')[0].split('?')[0].toLowerCase();

      if (LEGAL_ROUTES.includes(rawSeg)) {
        setActiveTab(rawSeg);
        return;
      }

      if (parsed.explicitCountry && parsed.country !== selectedCountryRef.current) {
        stationAbortRef.current?.abort();
        activeStationRequestIdRef.current += 1;
        setSelectedCountry(parsed.country);
        setCountryError(null);
        if (parsed.country === 'TR' && !parsed.query) {
          setStations(ALL_TURKISH_STATIONS);
          setIsLoading(false);
        } else {
          setStations([]);
          setIsLoading(true);
        }
      }

      if (parsed.tab === 'search') {
        setSearchQuery(parsed.query);
        setSearchTabType(parsed.type);
        setActiveTab('search');
      } else {
        setActiveTab(parsed.tab);
      }
    };

    if (typeof window !== 'undefined' && window.history) {
      try {
        if (!window.location.hash) {
          window.history.replaceState({ tab: 'discover', country: selectedCountryRef.current }, '', '#discover');
        }
      } catch {
        // Ignore iframe sandbox restriction
      }
    }

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (state?.overlay !== 'search') {
        setIsSearchModalOpen(false);
      }
      if (!state?.mobileSearchOverlay) {
        setIsMobileSearchOpen(false);
      }
      syncFromLocation();
      requestAnimationFrame(() => {
        if (mainRef.current) {
          const targetTab = activeTabRef.current;
          mainRef.current.scrollTop = tabScrollPositions.current[targetTab] ?? 0;
        }
      });
    };

    const handleOpenPodcastShowEvent = () => {
      setActiveTab('podcasts');
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', syncFromLocation);
    window.addEventListener('openPodcastShow', handleOpenPodcastShowEvent);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', syncFromLocation);
      window.removeEventListener('openPodcastShow', handleOpenPodcastShowEvent);
    };
  }, []);

  // Load Radio Stations with strict AbortController + request ID guard (zero cross-country races)
  const fetchStationsData = useCallback(
    async (pageNum = 1, append = false) => {
      const requestId = ++activeStationRequestIdRef.current;
      const code = (selectedCountry || 'TR').toUpperCase();
      const query = searchQuery.trim();

      stationAbortRef.current?.abort();
      const controller = new AbortController();
      stationAbortRef.current = controller;

      try {
        if (append) {
          setIsLoadingMore(true);
        } else {
          if (code === 'TR' && pageNum === 1 && !query) {
            setStations(ALL_TURKISH_STATIONS);
            setCountryError(null);
            setCountryFetchedAt(Date.now());
            setHasMore(true);
            setIsLoading(false);
            return;
          }
          setIsLoading(true);
          setCountryError(null);
        }

        let list: RadioStation[] = [];

        if (query) {
          list = await searchStations({
            name: query,
            countrycode: code,
            page: pageNum,
            signal: controller.signal,
          });
        } else {
          const res = await getStationsByCountryResult(code, pageNum, controller.signal);
          if (controller.signal.aborted || requestId !== activeStationRequestIdRef.current) {
            return;
          }
          if (!res.ok) {
            if (res.aborted) return;
            setCountryError(res.error || 'Bu ülkenin istasyonları yüklenemedi.');
            if (!append) setStations([]);
            setHasMore(false);
            return;
          }
          list = res.stations;
        }

        if (controller.signal.aborted || requestId !== activeStationRequestIdRef.current) {
          return;
        }

        setCountryError(null);
        setCountryFetchedAt(Date.now());
        setHasMore(list.length >= 15);

        if (append) {
          setStations((prev) => {
            const existingUuids = new Set(prev.map((s) => s.stationuuid || s.id));
            const uniqueNew = list.filter((s) => !existingUuids.has(s.stationuuid || s.id));
            return [...prev, ...uniqueNew];
          });
        } else {
          setStations(list);
        }
      } catch (err: any) {
        if (err?.name === 'AbortError' || controller.signal.aborted) return;
        if (requestId !== activeStationRequestIdRef.current) return;
        if (!append) {
          if (code === 'TR' && !query) {
            setStations(ALL_TURKISH_STATIONS);
          } else {
            setStations([]);
            setCountryError('Sunucuya bağlanılamadı. Lütfen tekrar deneyin.');
          }
        }
      } finally {
        if (requestId === activeStationRequestIdRef.current) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [searchQuery, selectedCountry]
  );

  // Trigger station load on country / query change
  useEffect(() => {
    setPage(1);
    setHasMore(true);

    const timer = setTimeout(() => {
      fetchStationsData(1, false);
    }, searchQuery.trim() ? 150 : 0);

    return () => {
      clearTimeout(timer);
    };
  }, [fetchStationsData, searchQuery, selectedCountry]);

  // Filtered and sorted stations memo (strict exact-match-first when searching)
  const filteredStations = useMemo(() => {
    let result = stations;

    if (searchQuery.trim()) {
      const q = searchQuery.trim();
      const scored = result
        .map((s) => ({
          station: s,
          score: turkishMatchScore(s.name, q),
        }))
        .filter((item) => item.score > 0);
      if (scored.length > 0) {
        scored.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return (b.station.votes || 0) - (a.station.votes || 0);
        });
        result = scored.map((x) => x.station);
      }
    } else {
      if (selectedCategory && selectedCategory !== 'all') {
        const catMatches = result.filter((s) => matchesCategory(s, selectedCategory));
        if (catMatches.length > 0) {
          result = catMatches;
        } else if (selectedCountry === 'TR') {
          const fallbackCat = ALL_TURKISH_STATIONS.filter((s) => matchesCategory(s, selectedCategory));
          if (fallbackCat.length > 0) result = fallbackCat;
        } else {
          result = [];
        }
      }

      if (selectedGroup && selectedGroup !== 'all_groups') {
        result = result.filter((s) => matchesGroup(s, selectedGroup));
      }
    }

    if (selectedCategory === 'populer' && selectedCountry === 'TR') {
      result = [...result].sort((a, b) => (a.popularRank ?? 999) - (b.popularRank ?? 999));
    } else if (quickFilter === 'popular') {
      result = [...result].sort((a, b) => (b.votes || 0) - (a.votes || 0));
    } else if (quickFilter === 'aac') {
      const aacList = result.filter(
        (s) => (s.codec || '').toLowerCase().includes('aac') || (s.bitrate || 0) >= 128
      );
      if (aacList.length > 0) result = aacList;
    }

    return result;
  }, [stations, selectedCategory, selectedGroup, selectedCountry, quickFilter, searchQuery]);

  // Audio Playback Engine State
  const [currentItem, setCurrentItem] = useState<PlayableItem | null>(null);
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('idle');
  const [retryCount] = useState(0);
  const [volume, setVolume] = useState(settings.volume);
  const [isMuted, setIsMuted] = useState(false);
  const [podcastEpisodesList, setPodcastEpisodesList] = useState<PodcastEpisode[]>([]);
  const activeRadioQueueRef = useRef<RadioStation[]>([]);
  const [activeQueueLabel, setActiveQueueLabel] = useState<string>('');

  // Sleep Timer & Big Screen
  const [sleepTimerSeconds, setSleepTimerSeconds] = useState<number | null>(null);
  const [isFadingOut, setIsFadingOut] = useState<boolean>(false);
  const [sleepOnEpisodeEnd, setSleepOnEpisodeEnd] = useState(false);
  const [isSleepModalOpen, setIsSleepModalOpen] = useState(false);
  const [isBigScreenOpen, setIsBigScreenOpen] = useState(false);
  const [reconnectState, setReconnectState] = useState<ReconnectState>({
    isReconnecting: false,
    attempt: 0,
    maxAttempts: 5,
    nextRetrySeconds: 0,
  });
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [dismissedCarResume, setDismissedCarResume] = useState(false);

  const lastPlayedRadio = useMemo(() => {
    try {
      const list = getRecentlyPlayed();
      const found = list.find((item) => item.type === 'radio' && item.radioStation);
      return found?.radioStation || null;
    } catch {
      return null;
    }
  }, []);

  const sleepOnEpisodeEndRef = useRef(sleepOnEpisodeEnd);
  sleepOnEpisodeEndRef.current = sleepOnEpisodeEnd;

  // Continuously preserve scroll position per tab
  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl) return;
    const handleScroll = () => {
      tabScrollPositions.current[activeTab] = mainEl.scrollTop;
    };
    mainEl.addEventListener('scroll', handleScroll, { passive: true });
    return () => mainEl.removeEventListener('scroll', handleScroll);
  }, [activeTab]);

  // Notification Toast Message
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3500);
  }, []);

  // Theme & Palette Synchronization with DOM root
  useEffect(() => {
    const root = document.documentElement;
    const isLight = settings.themeMode === 'light';
    if (isLight) {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    root.setAttribute('data-theme', settings.themeMode);
    root.setAttribute('data-theme-palette', settings.themePalette);

    const metaColor = document.getElementById('theme-color-meta');
    if (metaColor) {
      metaColor.setAttribute('content', isLight ? '#F8F8F5' : '#0F1412');
    }
    const metaApple = document.getElementById('apple-status-bar-meta');
    if (metaApple) {
      metaApple.setAttribute('content', isLight ? 'default' : 'black-translucent');
    }
  }, [settings.themeMode, settings.themePalette]);

  const getActiveRadioList = useCallback(
    (station?: RadioStation | null): RadioStation[] => {
      const cleanName = (n?: string) => (n || '').toLowerCase().replace(/[^a-z0-9çğıöşü]/g, '');
      const matchesStation = (a: RadioStation, b: RadioStation) =>
        (Boolean(a.stationuuid) && a.stationuuid === b.stationuuid) ||
        (Boolean(a.id) && a.id === b.id) ||
        (Boolean(a.name) && Boolean(b.name) && cleanName(a.name) === cleanName(b.name));

      // Active queue stays independent from subsequent country or search changes
      if (activeRadioQueueRef.current.length > 1) {
        if (!station || activeRadioQueueRef.current.some((s) => matchesStation(s, station))) {
          return activeRadioQueueRef.current;
        }
      }
      if (activeTab === 'favorites' && favorites.length > 1) {
        return favorites;
      }
      if (filteredStations.length > 1) {
        return filteredStations;
      }
      if (stations.length > 1) {
        return stations;
      }
      return ALL_TURKISH_STATIONS;
    },
    [activeTab, favorites, filteredStations, stations]
  );

  // Next / Previous Handlers
  const handleNext = useCallback(() => {
    const activeItem = audioEngine.getCurrentItem() || currentItem;
    if (activeItem?.type === 'podcast' && activeItem.podcastEpisode) {
      if (podcastEpisodesList.length > 0) {
        const idx = podcastEpisodesList.findIndex((ep) => ep.id === activeItem.podcastEpisode?.id);
        const nextEp =
          idx !== -1 && idx < podcastEpisodesList.length - 1
            ? podcastEpisodesList[idx + 1]
            : podcastEpisodesList[0];
        audioEngine.playPodcastEpisode(nextEp);
      }
    } else if (activeItem?.type === 'radio' && activeItem.radio) {
      const activeStation = activeItem.radio;
      const list = getActiveRadioList(activeStation);
      if (list.length > 0) {
        activeRadioQueueRef.current = list;
        const cleanName = (n?: string) => (n || '').toLowerCase().replace(/[^a-z0-9çğıöşü]/g, '');
        const idx = list.findIndex(
          (s) =>
            (Boolean(s.stationuuid) && s.stationuuid === activeStation.stationuuid) ||
            (Boolean(s.id) && s.id === activeStation.id) ||
            (Boolean(s.name) && cleanName(s.name) === cleanName(activeStation.name))
        );
        const nextIdx = idx !== -1 ? (idx + 1) % list.length : 0;
        audioEngine.playStation(list[nextIdx]);
      }
    }
  }, [currentItem, podcastEpisodesList, getActiveRadioList]);

  const handlePrevious = useCallback(() => {
    const activeItem = audioEngine.getCurrentItem() || currentItem;
    if (activeItem?.type === 'podcast' && activeItem.podcastEpisode) {
      if (podcastEpisodesList.length > 0) {
        const idx = podcastEpisodesList.findIndex((ep) => ep.id === activeItem.podcastEpisode?.id);
        const prevEp = idx > 0 ? podcastEpisodesList[idx - 1] : podcastEpisodesList[podcastEpisodesList.length - 1];
        audioEngine.playPodcastEpisode(prevEp);
      }
    } else if (activeItem?.type === 'radio' && activeItem.radio) {
      const activeStation = activeItem.radio;
      const list = getActiveRadioList(activeStation);
      if (list.length > 0) {
        activeRadioQueueRef.current = list;
        const cleanName = (n?: string) => (n || '').toLowerCase().replace(/[^a-z0-9çğıöşü]/g, '');
        const idx = list.findIndex(
          (s) =>
            (Boolean(s.stationuuid) && s.stationuuid === activeStation.stationuuid) ||
            (Boolean(s.id) && s.id === activeStation.id) ||
            (Boolean(s.name) && cleanName(s.name) === cleanName(activeStation.name))
        );
        const prevIdx = idx > 0 ? idx - 1 : list.length - 1;
        audioEngine.playStation(list[prevIdx]);
      }
    }
  }, [currentItem, podcastEpisodesList, getActiveRadioList]);

  const canGoNext = useMemo(() => {
    if (!currentItem) return false;
    if (currentItem.type === 'podcast') return podcastEpisodesList.length > 1;
    if (currentItem.type === 'radio') return getActiveRadioList(currentItem.radio).length > 1;
    return false;
  }, [currentItem, podcastEpisodesList, getActiveRadioList]);

  const canGoPrevious = canGoNext;

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;
  const handlePreviousRef = useRef(handlePrevious);
  handlePreviousRef.current = handlePrevious;

  // Setup Audio Engine Callbacks
  useEffect(() => {
    audioEngine.setCallbacks({
      onStatusChange: (status) => setPlaybackStatus(status),
      onItemChange: (item) => setCurrentItem(item),
      onEnded: () => {
        if (sleepOnEpisodeEndRef.current) {
          setSleepOnEpisodeEnd(false);
          audioEngine.stop();
          showToast('Bölüm bitti, uyku zamanlayıcısı durdurdu.');
        } else if (currentItem?.type === 'podcast') {
          // Do not auto-loop back to episode 0 at end; stay paused unless there is a next episode
          setPlaybackStatus('ended');
        }
      },
      onNext: canGoNext ? () => handleNextRef.current() : undefined,
      onPrevious: canGoPrevious ? () => handlePreviousRef.current() : undefined,
      onReconnectChange: (state) => {
        setReconnectState(state);
      },
      onSleepTimerTick: (state) => {
        setSleepTimerSeconds(state.active ? state.remainingSeconds : null);
        setIsFadingOut(Boolean(state.isFadingOut));
      },
      onAutoplayBlockedChange: (blocked) => {
        setAutoplayBlocked(blocked);
      },
    });
  }, [canGoNext, canGoPrevious, currentItem?.type, showToast]);

  useEffect(() => {
    audioEngine.setVolume(settings.volume);
  }, [settings.volume]);

  // Single consolidated keyboard shortcuts handler (never fires while typing)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setIsSleepModalOpen(false);
        setConfirmModal(null);
        return;
      }

      if (isTyping) return;

      if (e.code === 'Space' && currentItem) {
        e.preventDefault();
        audioEngine.togglePlayPause();
      } else if (e.key === 'm' || e.key === 'M') {
        if (!currentItem) return;
        e.preventDefault();
        setIsMuted(audioEngine.toggleMute());
      } else if (e.key === 'ArrowUp' && currentItem) {
        e.preventDefault();
        const newVol = Math.min(1, volume + 0.05);
        audioEngine.setVolume(newVol);
        setVolume(newVol);
      } else if (e.key === 'ArrowDown' && currentItem) {
        e.preventDefault();
        const newVol = Math.max(0, volume - 0.05);
        audioEngine.setVolume(newVol);
        setVolume(newVol);
      } else if (e.key === 'ArrowLeft' && currentItem && currentItem.type !== 'radio') {
        e.preventDefault();
        audioEngine.seekRelative(-15);
      } else if (e.key === 'ArrowRight' && currentItem && currentItem.type !== 'radio') {
        e.preventDefault();
        audioEngine.seekRelative(30);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [volume, currentItem]);

  // Settings Update
  const updateSettings = useCallback((newSettings: Partial<AppSettings>) => {
    setSettings((prev) => {
      const merged = { ...prev, ...newSettings };
      saveSettings(merged);
      return merged;
    });
  }, []);

  const handleLoadMore = useCallback(() => {
    setPage((prevPage) => {
      const nextPage = prevPage + 1;
      fetchStationsData(nextPage, true);
      return nextPage;
    });
  }, [fetchStationsData]);

  // Handle Play Station (stores active queue & human-readable label independent from browsing changes)
  const handlePlayStation = useCallback(
    (station: RadioStation, queue?: RadioStation[], queueLabel?: string) => {
      const countryName =
        ALL_COUNTRIES.find((c) => c.code === selectedCountry)?.name || selectedCountry;

      if (queue && queue.length > 0) {
        activeRadioQueueRef.current = queue;
        if (queueLabel) {
          setActiveQueueLabel(queueLabel);
        } else if (activeTab === 'search' && searchQuery.trim()) {
          setActiveQueueLabel(`${searchQuery.trim()} araması · ${countryName}`);
        } else if (activeTab === 'favorites') {
          setActiveQueueLabel('Favori radyolar');
        } else {
          setActiveQueueLabel(countryName);
        }
      } else if (activeRadioQueueRef.current.length <= 1) {
        const fallbackList =
          activeTab === 'favorites' && favorites.length > 1
            ? favorites
            : filteredStations.length > 1
            ? filteredStations
            : stations.length > 1
            ? stations
            : ALL_TURKISH_STATIONS;
        activeRadioQueueRef.current = fallbackList;
        setActiveQueueLabel(activeTab === 'favorites' ? 'Favori radyolar' : countryName);
      }

      const activeItem = audioEngine.getCurrentItem() || currentItem;
      const stationId = station.id || station.stationuuid;
      const currentStationId = activeItem?.radio?.id || activeItem?.radio?.stationuuid;

      if (activeItem?.type === 'radio' && currentStationId === stationId) {
        if (
          playbackStatus === 'playing' ||
          playbackStatus === 'connecting' ||
          playbackStatus === 'buffering'
        ) {
          audioEngine.togglePlayPause();
        } else {
          audioEngine.playStation(station);
        }
      } else {
        audioEngine.playStation(station);
      }
    },
    [currentItem, playbackStatus, activeTab, favorites, filteredStations, stations, selectedCountry, searchQuery]
  );

  // Handle Play Podcast Episode
  const handlePlayPodcastEpisode = useCallback(
    (episode: PodcastEpisode, episodes?: PodcastEpisode[]) => {
      if (episodes && episodes.length > 0) {
        setPodcastEpisodesList(episodes);
      }
      setActiveQueueLabel(episode.showTitle || 'Podcast');
      if (
        currentItem?.type === 'podcast' &&
        currentItem.podcastEpisode?.id === episode.id &&
        (playbackStatus === 'playing' || playbackStatus === 'connecting' || playbackStatus === 'buffering')
      ) {
        audioEngine.togglePlayPause();
      } else {
        audioEngine.playPodcastEpisode(episode);
      }
    },
    [currentItem, playbackStatus]
  );

  const handlePlayPause = useCallback(() => audioEngine.togglePlayPause(), []);
  const handleStop = useCallback(() => audioEngine.stop(), []);

  const handleVolumeChange = useCallback(
    (newVol: number) => {
      setVolume(newVol);
      audioEngine.setVolume(newVol);
      updateSettings({ volume: newVol });
    },
    [updateSettings]
  );

  const handleToggleMute = useCallback(() => {
    setIsMuted(audioEngine.toggleMute());
  }, []);

  // Favorites Toggle
  const handleToggleFavorite = useCallback((station: RadioStation) => {
    setFavorites(toggleFavoriteStation(station));
  }, []);

  const handleToggleFavoritePodcast = useCallback(
    (show: PodcastShow) => {
      const updated = toggleFavoritePodcastShow(show);
      setFavoritePodcasts(updated);
      const exists = updated.some((s) => (s.id || s.feedUrl) === (show.id || show.feedUrl));
      showToast(exists ? `"${show.title}" favorilere eklendi.` : `"${show.title}" favorilerden çıkarıldı.`);
    },
    [showToast]
  );

  const handleToggleFavoriteEpisode = useCallback(
    (episode: PodcastEpisode) => {
      const updated = toggleFavoritePodcastEpisode(episode);
      setFavoriteEpisodes(updated);
      const exists = updated.some((e) => e.id === episode.id);
      showToast(exists ? `"${episode.title}" favorilere eklendi.` : `"${episode.title}" favorilerden çıkarıldı.`);
    },
    [showToast]
  );

  const handleOpenPodcastShowFromFav = useCallback(
    (show: PodcastShow) => {
      changeTab('podcasts', false);
      if (typeof window !== 'undefined' && window.history) {
        try {
          const showId = show.id || show.feedUrl || show.title;
          window.history.pushState(
            { tab: 'podcasts', podcastShow: show },
            '',
            `#podcasts/${encodeURIComponent(showId)}`
          );
        } catch {
          // ignore
        }
      }
      window.dispatchEvent(new CustomEvent('openPodcastShow', { detail: { show } }));
    },
    [changeTab]
  );

  const handleNavigateToPodcastShow = useCallback(
    (episode: PodcastEpisode) => {
      changeTab('podcasts', false);

      const showTitleLower = (episode.showTitle || '').toLowerCase();
      const curatedMatch = CURATED_TURKISH_PODCASTS.find(
        (p) => p.id === episode.showId || (showTitleLower && p.title.toLowerCase() === showTitleLower)
      );

      const catalogMatch = !curatedMatch
        ? (GENERATED_PODCAST_CATALOG as any[]).find(
            (item) =>
              (item.id && item.id === episode.showId) ||
              (showTitleLower && item.title && item.title.toLowerCase() === showTitleLower)
          )
        : null;

      let targetShow: PodcastShow;
      if (curatedMatch) {
        targetShow = {
          id: curatedMatch.id,
          title: curatedMatch.title,
          publisher: curatedMatch.publisher,
          coverUrl: curatedMatch.coverUrl || episode.coverUrl,
          feedUrl: curatedMatch.feedUrl,
          category: curatedMatch.category || episode.category || 'Genel',
          description: curatedMatch.description || '',
          episodes: [episode],
        };
      } else if (catalogMatch) {
        targetShow = {
          id: catalogMatch.id || episode.showId || `show-${episode.id}`,
          title: catalogMatch.title || episode.showTitle || 'Podcast',
          publisher: catalogMatch.author || episode.category || 'Yayıncı',
          coverUrl: catalogMatch.image || catalogMatch.coverUrl || episode.coverUrl,
          feedUrl: catalogMatch.feedUrl,
          category: (catalogMatch.categories && catalogMatch.categories[0]) || episode.category || 'Genel',
          description: catalogMatch.description || episode.description || '',
          episodes: [episode],
        };
      } else {
        targetShow = {
          id: episode.showId || `show-${episode.id}`,
          title: episode.showTitle || 'Podcast',
          publisher: episode.category || 'Podcast',
          coverUrl: episode.coverUrl,
          category: episode.category || 'Genel',
          description: episode.description || '',
          episodes: [episode],
        };
      }

      if (typeof window !== 'undefined' && window.history) {
        try {
          const showId = targetShow.id || targetShow.feedUrl || targetShow.title;
          window.history.pushState(
            { tab: 'podcasts', podcastShow: targetShow },
            '',
            `#podcasts/${encodeURIComponent(showId)}`
          );
        } catch {
          // ignore
        }
      }
      window.dispatchEvent(new CustomEvent('openPodcastShow', { detail: { show: targetShow } }));
    },
    [changeTab]
  );

  const handleClearAllFavorites = useCallback(() => {
    setConfirmModal({
      title: 'Favori radyoları temizle',
      message: 'Tüm favori radyolarınız listeden kaldırılacak. Emin misiniz?',
      confirmLabel: 'Temizle',
      onConfirm: () => {
        saveFavorites([]);
        setFavorites([]);
        setConfirmModal(null);
        showToast('Tüm favoriler temizlendi.');
      },
    });
  }, [showToast]);

  // Playlists Management
  const handleCreatePlaylist = useCallback(
    (name: string, description?: string, initialStationUuid?: string) => {
      const newPlaylist: Playlist = {
        id: `p-${Date.now()}`,
        name,
        description,
        createdAt: Date.now(),
        stationUuids: initialStationUuid ? [initialStationUuid] : [],
      };
      setPlaylists((prev) => {
        const updated = [...prev, newPlaylist];
        savePlaylists(updated);
        return updated;
      });
      showToast(`"${name}" listesi oluşturuldu.`);
    },
    [showToast]
  );

  const handleDeletePlaylist = useCallback(
    (id: string) => {
      setPlaylists((prev) => {
        const updated = prev.filter((p) => p.id !== id);
        savePlaylists(updated);
        return updated;
      });
      showToast('Çalma listesi silindi.');
    },
    [showToast]
  );

  const handleAddToPlaylist = useCallback((playlistId: string, stationUuid: string) => {
    setPlaylists((prev) => {
      const updated = prev.map((p) => {
        if (p.id === playlistId && !p.stationUuids.includes(stationUuid)) {
          return { ...p, stationUuids: [...p.stationUuids, stationUuid] };
        }
        return p;
      });
      savePlaylists(updated);
      return updated;
    });
  }, []);

  const handleRemoveFromPlaylist = useCallback((playlistId: string, stationUuid: string) => {
    setPlaylists((prev) => {
      const updated = prev.map((p) =>
        p.id === playlistId
          ? { ...p, stationUuids: p.stationUuids.filter((id) => id !== stationUuid) }
          : p
      );
      savePlaylists(updated);
      return updated;
    });
  }, []);

  // Sleep Timer
  const handleStartSleepTimer = (minutes: number) => {
    audioEngine.startSleepTimer(minutes, () => {
      showToast('Uyku zamanlayıcısı süresi doldu. Ses durduruldu.');
    });
    setSleepOnEpisodeEnd(false);
    showToast(`Yayın ${minutes} dakika sonra durdurulacak.`);
  };

  const handleCancelSleepTimer = () => {
    audioEngine.cancelSleepTimer();
    setSleepTimerSeconds(null);
    setSleepOnEpisodeEnd(false);
    setIsFadingOut(false);
    showToast('Uyku zamanlayıcısı iptal edildi.');
  };

  const handleAddSleepMinutes = (extraMinutes: number) => {
    const currentRemaining = audioEngine.getSleepTimerRemainingSec();
    const newTotalMinutes = Math.ceil(currentRemaining / 60) + extraMinutes;
    audioEngine.startSleepTimer(newTotalMinutes, () => {
      showToast('Uyku zamanlayıcısı süresi doldu. Ses durduruldu.');
    });
    showToast(`Zamanlayıcıya +${extraMinutes} dakika eklendi.`);
  };

  const handleSetEndOfEpisodeTimer = useCallback(() => {
    setSleepOnEpisodeEnd(true);
    audioEngine.cancelSleepTimer();
    setSleepTimerSeconds(null);
    setIsFadingOut(false);
    showToast('Uyku zamanlayıcısı: Bölüm sonunda durdurulacak.');
  }, [showToast]);

  const handleResetAllData = useCallback(() => {
    setConfirmModal({
      title: 'Tüm verileri sıfırla',
      message: 'Tüm favoriler, çalma listeleri ve ayarlar varsayılana döndürülecek. Onaylıyor musunuz?',
      confirmLabel: 'Sıfırla',
      onConfirm: () => {
        localStorage.clear();
        setFavorites([]);
        setFavoritePodcasts([]);
        setFavoriteEpisodes([]);
        setPlaylists(getStoredPlaylists());
        setSettings(getStoredSettings());
        setConfirmModal(null);
        showToast('Tüm uygulama verileri varsayılana sıfırlandı.');
      },
    });
  }, [showToast]);

  const currentStation = currentItem?.type === 'radio' ? currentItem.radio || null : null;
  const currentPlayingName =
    currentItem?.type === 'podcast'
      ? currentItem.podcastEpisode?.title
      : currentItem?.type === 'audiobook'
      ? currentItem.audiobookTrack?.track.title
      : currentItem?.radio?.name;

  const isCountriesView = activeTab === 'radios' || activeTab === 'countries';

  return (
    <div className="min-h-[100dvh] h-[100dvh] max-h-[100dvh] w-full flex flex-col font-sans bg-[var(--bg-app)] text-[var(--text-primary)] antialiased selection:bg-[var(--accent)] selection:text-[var(--accent-contrast)] overflow-hidden">
      {/* Desktop Top Header (single unified search bar) */}
      <DesktopHeader
        searchQuery={searchQuery}
        setSearchQuery={handleUpdateSearchQuery}
        selectedCountry={selectedCountry}
        setSelectedCountry={handleCountryChange}
        activeCountryStations={stations}
        themeMode={settings.themeMode}
        setThemeMode={(m) => updateSettings({ themeMode: m })}
        themePalette={settings.themePalette}
        setThemePalette={(p) => updateSettings({ themePalette: p })}
        lowDataMode={settings.lowDataMode}
        setLowDataMode={(val) => updateSettings({ lowDataMode: val })}
        activeTab={activeTab}
        onNavigateToDiscover={() => {
          setSelectedCategory('');
          setSearchQuery('');
          changeTab('discover');
        }}
        onNavigateToSearch={(q, type) => {
          const nextType = type || 'all';
          setSearchQuery(q);
          setSearchTabType(nextType);
          setActiveTab('search');
          if (typeof window !== 'undefined' && window.history) {
            try {
              const hash = buildSearchHash(q, nextType, selectedCountry);
              window.history.pushState(
                { tab: 'search', q, type: nextType, country: selectedCountry },
                '',
                hash
              );
            } catch {
              // ignore
            }
          }
        }}
        onOpenSearch={() => setIsMobileSearchOpen(true)}
        onPlayStation={handlePlayStation}
        onPlayPodcastEpisode={handlePlayPodcastEpisode}
        onOpenPodcastShow={handleOpenPodcastShowFromFav}
        locale={settings.locale || 'tr'}
        onSelectLocale={(loc) => updateSettings({ locale: loc })}
      />

      {/* Main Body: Sidebar + Active View Content */}
      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={(tab) => {
            changeTab(tab);
            if (tab === 'discover' && searchQuery) setSearchQuery('');
          }}
          favoritesCount={favorites.length + favoritePodcasts.length + favoriteEpisodes.length}
          playlistsCount={playlists.length}
          currentlyPlayingName={playbackStatus === 'playing' ? currentPlayingName : undefined}
          onSelectQuickFilter={(filter) => {
            setQuickFilter(filter);
            setSelectedCategory('all');
            setSearchQuery('');
          }}
          onOpenBigScreen={() => setIsBigScreenOpen(true)}
          onOpenWrapped={() => setIsWrappedOpen(true)}
        />

        <main
          ref={mainRef}
          className={`flex-1 overflow-y-auto px-4 sm:px-6 md:px-8 pt-5 md:pt-7 ${
            currentItem ? 'pb-44 md:pb-28' : 'pb-24 md:pb-12'
          }`}
        >
          {/* Offline Warning Banner */}
          {!isOnline && (
            <div className="mb-6 p-4 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <WifiOff className="w-5 h-5 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
                <div>
                  <span className="block font-semibold">Çevrimdışı mod</span>
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    İndirilmiş podcast bölümlerini dinlemeye devam edebilirsiniz.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => changeTab('downloads')}
                className="px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-[13px] shrink-0 cursor-pointer"
              >
                İndirilenler
              </button>
            </div>
          )}

          {/* One-tap Car Resume / Autoplay recovery shortcut (never autoplays unprompted) */}
          {((settings.carResumeEnabled && !currentItem && lastPlayedRadio && !dismissedCarResume) ||
            autoplayBlocked) && (
            <div className="mb-6 p-3.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Radio className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
                <div className="min-w-0">
                  <span className="block font-semibold truncate">
                    {autoplayBlocked
                      ? 'Tarayıcı otomatik başlatmayı engelledi'
                      : `Son dinlenen: ${lastPlayedRadio?.name || ''}`}
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    {autoplayBlocked
                      ? 'Yayını başlatmak için aşağıdaki düğmeye dokunun.'
                      : 'Tek dokunuşla devam edebilirsiniz.'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (autoplayBlocked && currentItem) {
                      audioEngine.resume();
                    } else if (lastPlayedRadio) {
                      handlePlayStation(lastPlayedRadio);
                    }
                    setDismissedCarResume(true);
                  }}
                  className="h-9 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.5} />
                  <span>Son radyoyu aç</span>
                </button>
                {!autoplayBlocked && (
                  <button
                    type="button"
                    onClick={() => setDismissedCarResume(true)}
                    aria-label="Kısayolu gizle"
                    className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Dedicated Full Search Results View */}
          <div className={activeTab === 'search' ? 'block' : 'hidden'}>
            <SearchResultsView
              initialQuery={searchQuery}
              initialType={searchTabType}
              selectedCountry={selectedCountry}
              activeCountryStations={stations}
              onPlayStation={handlePlayStation}
              onPlayPodcastEpisode={handlePlayPodcastEpisode}
              onOpenPodcastShow={handleOpenPodcastShowFromFav}
              onToggleFavoriteStation={handleToggleFavorite}
              onToggleFavoritePodcast={handleToggleFavoritePodcast}
              favorites={favorites}
              favoritePodcasts={favoritePodcasts}
              currentStation={currentStation}
              currentEpisodeId={currentItem?.type === 'podcast' ? currentItem.podcastEpisode?.id || null : null}
              isPlaying={playbackStatus === 'playing'}
              playbackStatus={playbackStatus}
              playlists={playlists}
              onAddToPlaylist={handleAddToPlaylist}
              themePalette={settings.themePalette}
              onUpdateQuery={handleUpdateSearchQuery}
              onUpdateType={handleUpdateSearchType}
            />
          </div>

          <div className={activeTab === 'discover' ? 'block' : 'hidden'}>
            <DiscoverView
              stations={filteredStations}
              allStations={stations}
              isLoading={isLoading}
              isLoadingMore={isLoadingMore}
              hasMore={hasMore}
              onLoadMore={handleLoadMore}
              selectedCategory={selectedCategory}
              setSelectedCategory={(catId) => {
                setSelectedCategory(catId);
                setQuickFilter('all');
                setSearchQuery('');
              }}
              selectedGroup={selectedGroup}
              setSelectedGroup={(groupId) => {
                setSelectedGroup(groupId);
                setQuickFilter('all');
                setSearchQuery('');
              }}
              selectedCountry={selectedCountry}
              setSelectedCountry={handleCountryChange}
              currentStation={currentStation}
              isPlaying={playbackStatus === 'playing'}
              playbackStatus={playbackStatus}
              favorites={favorites}
              onPlayStation={handlePlayStation}
              onToggleFavorite={handleToggleFavorite}
              playlists={playlists}
              onAddToPlaylist={handleAddToPlaylist}
              onRefresh={() => fetchStationsData(1, false)}
              searchQuery={searchQuery}
              countryError={countryError}
              countryFetchedAt={countryFetchedAt}
              onNavigateToRadios={() => {
                tabScrollPositions.current['countries'] = 0;
                changeTab('countries');
                requestAnimationFrame(() => {
                  if (mainRef.current) mainRef.current.scrollTop = 0;
                });
              }}
              onNavigateToPodcasts={() => {
                tabScrollPositions.current['podcasts'] = 0;
                changeTab('podcasts');
                requestAnimationFrame(() => {
                  if (mainRef.current) mainRef.current.scrollTop = 0;
                });
              }}
              onOpenPodcastShow={handleOpenPodcastShowFromFav}
              onPlayPodcastEpisode={handlePlayPodcastEpisode}
            />
          </div>

          {/* Unified Radios & Countries View */}
          <div className={isCountriesView ? 'block' : 'hidden'}>
            <CountriesView
              selectedCountry={selectedCountry}
              onSelectCountry={handleCountryChange}
              stations={filteredStations}
              allStations={stations}
              isLoading={isLoading}
              isLoadingMore={isLoadingMore}
              hasMore={hasMore}
              onLoadMore={handleLoadMore}
              onPlayStation={handlePlayStation}
              onToggleFavorite={handleToggleFavorite}
              favorites={favorites}
              currentStation={currentStation}
              isPlaying={playbackStatus === 'playing'}
              playbackStatus={playbackStatus}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              playlists={playlists}
              onAddToPlaylist={handleAddToPlaylist}
              countryError={countryError}
              onRetryCountry={() => fetchStationsData(1, false)}
            />
          </div>

          <div className={activeTab === 'history' ? 'block' : 'hidden'}>
            <HistoryView
              onPlayStation={handlePlayStation}
              onPlayPodcastEpisode={handlePlayPodcastEpisode}
              currentStation={currentStation}
              isPlaying={playbackStatus === 'playing'}
            />
          </div>

          <div className={activeTab === 'podcasts' ? 'block' : 'hidden'}>
            <PodcastView
              currentEpisodeId={currentItem?.type === 'podcast' ? currentItem.podcastEpisode?.id || null : null}
              isPlaying={playbackStatus === 'playing'}
              onPlayEpisode={handlePlayPodcastEpisode}
              favoritePodcasts={favoritePodcasts}
              favoriteEpisodes={favoriteEpisodes}
              onToggleFavoritePodcast={handleToggleFavoritePodcast}
              onToggleFavoriteEpisode={handleToggleFavoriteEpisode}
            />
          </div>

          <div className={activeTab === 'downloads' ? 'block' : 'hidden'}>
            <DownloadsView
              onPlayEpisode={handlePlayPodcastEpisode}
              onNavigateToPodcasts={() => changeTab('podcasts')}
            />
          </div>

          <div className={activeTab === 'favorites' ? 'block' : 'hidden'}>
            <FavoritesView
              favorites={favorites}
              favoritePodcasts={favoritePodcasts}
              favoriteEpisodes={favoriteEpisodes}
              currentStation={currentStation}
              currentEpisodeId={currentItem?.type === 'podcast' ? currentItem.podcastEpisode?.id || null : null}
              isPlaying={playbackStatus === 'playing'}
              playbackStatus={playbackStatus}
              onPlayStation={handlePlayStation}
              onPlayPodcastEpisode={handlePlayPodcastEpisode}
              onToggleFavorite={handleToggleFavorite}
              onToggleFavoritePodcast={handleToggleFavoritePodcast}
              onToggleFavoriteEpisode={handleToggleFavoriteEpisode}
              playlists={playlists}
              onAddToPlaylist={handleAddToPlaylist}
              onClearAllFavorites={handleClearAllFavorites}
              onOpenPodcastShow={handleOpenPodcastShowFromFav}
            />
          </div>

          <div className={activeTab === 'playlists' ? 'block' : 'hidden'}>
            <PlaylistsView
              playlists={playlists}
              allStations={stations}
              favorites={favorites}
              currentStation={currentStation}
              isPlaying={playbackStatus === 'playing'}
              playbackStatus={playbackStatus}
              onPlayStation={handlePlayStation}
              onToggleFavorite={handleToggleFavorite}
              onCreatePlaylist={handleCreatePlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onRemoveFromPlaylist={handleRemoveFromPlaylist}
              onAddToPlaylist={handleAddToPlaylist}
            />
          </div>

          <div className={activeTab === 'settings' ? 'block' : 'hidden'}>
            <SettingsView
              settings={settings}
              onUpdateSettings={updateSettings}
              onResetAllData={handleResetAllData}
              onNavigate={changeTab}
              onOpenIOSGuide={() => setIsIOSModalOpen(true)}
              onInstallPWA={handleInstallPWA}
              isIOS={isIOS}
              isStandalone={isStandalone}
              hasDeferredPrompt={!!deferredPrompt}
            />
          </div>

          {LEGAL_ROUTES.includes(activeTab) && (
            <div className="block">
              <LegalView
                currentPage={activeTab as LegalPageType}
                onNavigate={(tab) => changeTab(tab)}
              />
            </div>
          )}
        </main>
      </div>

      {/* Persistent Fixed Bottom Player Bar (hidden cleanly when nothing is selected) */}
      <PlayerBar
        currentItem={currentItem}
        status={playbackStatus}
        retryCount={retryCount}
        volume={volume}
        isMuted={isMuted}
        onPlayPause={handlePlayPause}
        onStop={handleStop}
        onNext={handleNext}
        onPrevious={handlePrevious}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        isFavorite={
          currentItem?.type === 'podcast' && currentItem.podcastEpisode
            ? favoriteEpisodes.some((e) => e.id === currentItem.podcastEpisode?.id)
            : currentStation
            ? favorites.some(
                (f) => (f.id || f.stationuuid) === (currentStation.id || currentStation.stationuuid)
              )
            : false
        }
        onToggleFavorite={handleToggleFavorite}
        onToggleFavoriteEpisode={handleToggleFavoriteEpisode}
        playlists={playlists}
        onAddToPlaylist={handleAddToPlaylist}
        onCreatePlaylist={handleCreatePlaylist}
        sleepTimerSeconds={sleepTimerSeconds}
        onOpenSleepTimer={() => setIsSleepModalOpen(true)}
        lowDataMode={settings.lowDataMode}
        themePalette={settings.themePalette}
        onNavigateToDiscover={() => changeTab('discover')}
        onNavigateToPodcastShow={handleNavigateToPodcastShow}
        onOpenBigScreen={() => setIsBigScreenOpen(true)}
        reconnectState={reconnectState}
        autoplayBlocked={autoplayBlocked}
        activeQueueLabel={activeQueueLabel}
      />

      {/* Floating Notification Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium px-4 py-3 rounded-lg z-50 flex items-center gap-2.5"
        >
          <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Touch-optimized Mobile Bottom Navigation */}
      <MobileNav
        activeTab={activeTab}
        setActiveTab={(tab) => changeTab(tab)}
        favoritesCount={favorites.length + favoritePodcasts.length + favoriteEpisodes.length}
        onOpenSearch={() => setIsMobileSearchOpen(true)}
      />

      {/* Full-Screen Mobile Search Overlay */}
      <MobileSearchOverlay
        isOpen={isMobileSearchOpen}
        onClose={() => setIsMobileSearchOpen(false)}
        searchQuery={searchQuery}
        setSearchQuery={handleUpdateSearchQuery}
        selectedCountry={selectedCountry}
        activeCountryStations={stations}
        onNavigateToSearch={(q, type) => {
          const nextType = type || 'all';
          setSearchQuery(q);
          setSearchTabType(nextType);
          setActiveTab('search');
          writeHistoryHash('search', { q, type: nextType, country: selectedCountry, replace: false });
        }}
        onPlayStation={handlePlayStation}
        onOpenPodcastShow={handleOpenPodcastShowFromFav}
        onPlayPodcastEpisode={handlePlayPodcastEpisode}
      />

      {/* Sleep Timer Modal */}
      <SleepTimerModal
        isOpen={isSleepModalOpen}
        onClose={() => setIsSleepModalOpen(false)}
        activeTimerSeconds={sleepTimerSeconds}
        onStartTimer={handleStartSleepTimer}
        onCancelTimer={handleCancelSleepTimer}
        onAddMinutes={handleAddSleepMinutes}
        isFadingOut={isFadingOut}
        isPodcast={currentItem?.type === 'podcast'}
        sleepOnEpisodeEnd={sleepOnEpisodeEnd}
        onSetEndOfEpisodeTimer={handleSetEndOfEpisodeTimer}
      />

      {/* Car Mode / Big Screen Modal (secondary action) */}
      <BigScreenModal
        isOpen={isBigScreenOpen}
        onClose={() => setIsBigScreenOpen(false)}
        currentItem={currentItem}
        status={playbackStatus}
        volume={volume}
        isMuted={isMuted}
        onPlayPause={handlePlayPause}
        onNext={canGoNext ? handleNext : undefined}
        onPrevious={canGoPrevious ? handlePrevious : undefined}
        isFavorite={
          currentItem?.type === 'podcast' && currentItem.podcastEpisode
            ? favoriteEpisodes.some((e) => e.id === currentItem.podcastEpisode?.id)
            : currentStation
            ? favorites.some(
                (f) => (f.id || f.stationuuid) === (currentStation.id || currentStation.stationuuid)
              )
            : false
        }
        onToggleFavorite={() => {
          if (currentItem?.type === 'podcast' && currentItem.podcastEpisode) {
            handleToggleFavoriteEpisode(currentItem.podcastEpisode);
          } else if (currentStation) {
            handleToggleFavorite(currentStation);
          }
        }}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        reconnectState={reconnectState}
        themePalette={settings.themePalette}
        clock24h={settings.clock24h ?? true}
      />

      {/* Listening Summary Modal (moved under Kitaplık) */}
      <ListeningWrappedModal
        isOpen={isWrappedOpen}
        onClose={() => setIsWrappedOpen(false)}
      />

      {/* Global Search Modal (Cmd+K) */}
      <GlobalSearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        selectedCountry={selectedCountry}
        activeCountryStations={stations}
        onPlayStation={handlePlayStation}
        onPlayPodcastEpisode={handlePlayPodcastEpisode}
        onSelectCountry={(countryCode) => {
          handleCountryChange(countryCode);
          setSearchQuery('');
          changeTab('countries');
        }}
        onNavigateToSearch={(q, type) => {
          const nextType = type || 'all';
          setSearchQuery(q);
          setSearchTabType(nextType);
          setActiveTab('search');
          writeHistoryHash('search', { q, type: nextType, country: selectedCountry, replace: false });
        }}
      />

      {/* iOS Safari PWA Installation Guide Modal */}
      <IOSInstallGuideModal
        isOpen={isIOSModalOpen}
        onClose={() => setIsIOSModalOpen(false)}
      />

      {/* In-app confirmation dialog (replaces window.confirm) */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-[10010] bg-black/60 flex items-center justify-center p-4"
          onClick={() => setConfirmModal(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-modal-title"
            className="w-full max-w-sm rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h2 id="confirm-modal-title" className="text-[16px] font-bold text-[var(--text-primary)]">
                {confirmModal.title}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                {confirmModal.message}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-lg border border-[var(--border-subtle)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[13px] font-semibold cursor-pointer"
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

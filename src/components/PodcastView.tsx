import React, { useState, useEffect } from 'react';
import { PodcastShow, PodcastEpisode } from '../types';
import { searchPodcasts, getPopularPodcasts, fetchPodcastCatalog, getPodcastEpisodesResult, safeParseEpisodeDateMillis, getLocalCuratedPodcasts } from '../services/podcastApi';
import { getAllPodcastProgress, markPodcastEpisodeCompleted, clearPodcastProgress, PodcastProgressEntry, getRecentlyPlayed } from '../services/storage';
import { CURATED_TURKISH_PODCASTS } from '../data/curatedTurkishPodcasts';
import { 
  downloadPodcastEpisode, 
  cancelDownloadEpisode,
  isEpisodeDownloaded, 
  deleteDownloadedEpisode, 
  getActiveDownloadsMap, 
  ActiveDownloadState,
  getAllDownloadedEpisodes,
  triggerDirectFileDownload
} from '../services/offlineStorage';
import { ListeningWrappedModal } from './ListeningWrappedModal';
import { 
  Mic, 
  Play, 
  Pause, 
  Search, 
  Clock, 
  Sparkles, 
  RotateCcw, 
  ChevronRight,
  ChevronLeft,
  Headphones,
  Calendar,
  Layers,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  Trash2,
  Heart,
  X,
  LayoutGrid,
  List,
  PlayCircle,
  DownloadCloud,
  FolderDown,
  BarChart2,
  Loader2
} from 'lucide-react';

import {
  computePodcastProgress,
  formatDurationLabel,
  formatTimeMMSS,
  formatVerifiedDate,
  isGenericPlaceholderDescription,
  isPodcastOlderThanDays,
} from '../utils/formatters';

function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec))
    .replace(/<[^>]+>/g, '')
    .trim();
}

function formatPodcastCardDate(millis?: number): string {
  return formatVerifiedDate(millis);
}

const PodcastArtwork: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  iconClassName?: string;
  loading?: 'lazy' | 'eager';
}> = ({ src, alt, className = 'w-full h-full object-cover', iconClassName = 'w-8 h-8 text-zinc-400 dark:text-zinc-500', loading }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  if (!src || hasError) {
    return (
      <div className="w-full h-full bg-zinc-200 dark:bg-[#222226] flex items-center justify-center">
        <Mic className={iconClassName} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
};

interface PodcastViewProps {
  currentEpisodeId: string | null;
  isPlaying: boolean;
  onPlayEpisode: (episode: PodcastEpisode, episodes?: PodcastEpisode[]) => void;
  favoritePodcasts?: PodcastShow[];
  favoriteEpisodes?: PodcastEpisode[];
  onToggleFavoritePodcast?: (show: PodcastShow) => void;
  onToggleFavoriteEpisode?: (episode: PodcastEpisode) => void;
}

export const PodcastView: React.FC<PodcastViewProps> = React.memo(({
  currentEpisodeId,
  isPlaying,
  onPlayEpisode,
  favoritePodcasts = [],
  favoriteEpisodes = [],
  onToggleFavoritePodcast,
  onToggleFavoriteEpisode
}) => {
  const [podcasts, setPodcasts] = useState<PodcastShow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedShow, setSelectedShow] = useState<PodcastShow | null>(null);
  const [showEpisodes, setShowEpisodes] = useState<PodcastEpisode[]>([]);
  const [loadingEpisodes, setLoadingEpisodes] = useState<boolean>(false);
  const [episodeStatus, setEpisodeStatus] = useState<'idle' | 'loading' | 'success' | 'empty' | 'failed'>('idle');
  const [progressMap, setProgressMap] = useState<Record<string, PodcastProgressEntry>>({});
  const [episodeFilter, setEpisodeFilter] = useState<'all' | 'in-progress' | 'unplayed' | 'completed'>('all');
  const [historyFilter, setHistoryFilter] = useState<'in-progress' | 'completed' | 'all'>('in-progress');
  const [historyLayout, setHistoryLayout] = useState<'carousel' | 'grid'>('carousel');
  const [isHistoryExpanded, setIsHistoryExpanded] = useState<boolean>(false);
  const [isWrappedOpen, setIsWrappedOpen] = useState<boolean>(false);
  const [downloadedSet, setDownloadedSet] = useState<Set<string>>(new Set());
  const [activeDownloadsState, setActiveDownloadsState] = useState<Map<string, ActiveDownloadState>>(new Map());
  const historyCarouselRef = React.useRef<HTMLDivElement>(null);

  const syncDownloadedSet = React.useCallback(async () => {
    try {
      const items = await getAllDownloadedEpisodes();
      setDownloadedSet(new Set(items.map(i => i.episode.id)));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    syncDownloadedSet();

    const handleOfflineChange = () => syncDownloadedSet();
    const handleProgressChange = () => {
      setActiveDownloadsState(new Map(getActiveDownloadsMap()));
      syncDownloadedSet();
    };

    window.addEventListener('offlineEpisodesChanged', handleOfflineChange);
    window.addEventListener('downloadProgressChanged', handleProgressChange);

    return () => {
      window.removeEventListener('offlineEpisodesChanged', handleOfflineChange);
      window.removeEventListener('downloadProgressChanged', handleProgressChange);
    };
  }, [syncDownloadedSet]);

  const handleDownloadToggle = async (ep: PodcastEpisode, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const isDownloaded = downloadedSet.has(ep.id);
    if (isDownloaded) {
      await deleteDownloadedEpisode(ep.id);
      await syncDownloadedSet();
    } else {
      const ok = await downloadPodcastEpisode(ep);
      await syncDownloadedSet();
      if (!ok) {
        // Fallback: If IndexedDB write failed or was blocked by browser storage quota,
        // trigger direct device file download so the audio is downloaded regardless!
        triggerDirectFileDownload(ep);
      }
    }
  };

  const scrollHistoryCarousel = (direction: 'left' | 'right') => {
    if (historyCarouselRef.current) {
      const scrollAmount = direction === 'left' ? -340 : 340;
      historyCarouselRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleRemoveHistoryItem = (episodeId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    clearPodcastProgress(episodeId);
    setProgressMap(getAllPodcastProgress());
  };

  const requestIdRef = React.useRef<number>(0);
  const episodesCacheRef = React.useRef<Map<string, PodcastEpisode[]>>(new Map());

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [offset, setOffset] = useState<number>(0);
  const [totalPodcasts, setTotalPodcasts] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [catalogSort, setCatalogSort] = useState<'newest' | 'editorial' | 'az'>('newest');

  const sortedCatalogPodcasts = React.useMemo(() => {
    const list = [...podcasts];
    if (catalogSort === 'newest') {
      list.sort((a, b) => (b.releaseDateMillis || 0) - (a.releaseDateMillis || 0));
    } else if (catalogSort === 'az') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
    }
    return list;
  }, [podcasts, catalogSort]);

  const PODCAST_CATEGORIES = [
    { id: 'all', name: 'Tüm Podcastler', query: '' },
    { id: 'haber', name: 'Haber & Gündem', query: 'haber' },
    { id: 'felsefe', name: 'Felsefe & Kültür', query: 'felsefe' },
    { id: 'mizah', name: 'Mizah & Eğlence', query: 'mizah' },
    { id: 'teknoloji', name: 'Teknoloji & Bilim', query: 'teknoloji' },
    { id: 'psikoloji', name: 'Psikoloji & Yaşam', query: 'psikoloji' },
    { id: 'tarih', name: 'Tarih & Hikaye', query: 'tarih' },
    { id: 'ekonomi', name: 'İş & Ekonomi', query: 'ekonomi' },
    { id: 'spor', name: 'Spor', query: 'spor' },
    { id: 'sanat', name: 'Sanat & Edebiyat', query: 'sanat' }
  ];

  const selectedShowRef = React.useRef<PodcastShow | null>(selectedShow);
  selectedShowRef.current = selectedShow;

  const catalogScrollPosRef = React.useRef<number>(0);
  const prevSelectedShowRef = React.useRef<PodcastShow | null>(null);

  useEffect(() => {
    // Restore catalog scroll position when returning from show details
    if (prevSelectedShowRef.current && !selectedShow) {
      const pos = catalogScrollPosRef.current;
      if (pos > 0) {
        const restore = () => {
          const mainEl = document.querySelector('main');
          if (mainEl) mainEl.scrollTop = pos;
        };
        requestAnimationFrame(restore);
        setTimeout(restore, 30);
        setTimeout(restore, 100);
      }
    }
    prevSelectedShowRef.current = selectedShow;
  }, [selectedShow]);

  const resolveShowFromId = (showId: string): PodcastShow => {
    const cleanId = decodeURIComponent(showId.trim());

    // 1. Check local curated & verified Turkish podcast catalog
    const localCatalog = getLocalCuratedPodcasts();
    const curatedMatch = localCatalog.find(p => 
      p.id === cleanId || 
      p.feedUrl === cleanId ||
      p.id.replace('apple-', '') === cleanId.replace('apple-', '') ||
      p.id.replace('curated-', '') === cleanId.replace('curated-', '')
    );
    if (curatedMatch) {
      return {
        id: curatedMatch.id,
        title: curatedMatch.title,
        publisher: curatedMatch.publisher,
        feedUrl: curatedMatch.feedUrl,
        coverUrl: curatedMatch.coverUrl,
        category: curatedMatch.category,
        description: curatedMatch.description,
        episodes: []
      };
    }

    // 2. Check loaded podcasts list
    const stateMatch = podcasts.find(p => p && (p.id === cleanId || p.feedUrl === cleanId || (p.id && p.id.replace('apple-', '') === cleanId.replace('apple-', ''))));
    if (stateMatch) return stateMatch;

    // 3. Check favoritePodcasts
    const favoriteMatch = (favoritePodcasts || []).find(p => p && (p.id === cleanId || p.feedUrl === cleanId || (p.id && p.id.replace('apple-', '') === cleanId.replace('apple-', ''))));
    if (favoriteMatch) return favoriteMatch;

    // 4. Construct a dynamic show object (for iTunes/Apple ID or custom IDs)
    return {
      id: cleanId,
      title: 'Podcast Serisi',
      publisher: 'Podcast',
      feedUrl: '',
      coverUrl: '',
      category: 'Podcast',
      description: 'Podcast bölümleri yükleniyor...',
      episodes: []
    };
  };

  const syncShowFromLocation = () => {
    if (typeof window === 'undefined') return;

    const hash = window.location.hash.replace(/^#\/?/, '');
    
    // Check if hash is #podcasts/some-id or podcasts/some-id
    if (hash.startsWith('podcasts/')) {
      const showId = hash.replace(/^podcasts\//, '');
      if (showId) {
        const cleanShowId = decodeURIComponent(showId.trim());
        const curr = selectedShowRef.current;
        
        // If current selectedShow is already this ID, do nothing to prevent re-fetching
        if (curr && (curr.id === cleanShowId || curr.feedUrl === cleanShowId || (curr.id && curr.id.replace('apple-', '') === cleanShowId.replace('apple-', '')))) {
          return;
        }

        // Check window.history.state first
        if (window.history?.state?.podcastShow) {
          const showFromState = window.history.state.podcastShow as PodcastShow;
          if (showFromState && (showFromState.id === cleanShowId || showFromState.feedUrl === cleanShowId || (showFromState.id && showFromState.id.replace('apple-', '') === cleanShowId.replace('apple-', '')))) {
            setSelectedShow(showFromState);
            loadEpisodesForShow(showFromState);
            return;
          }
        }

        // Otherwise resolve show by ID
        const resolvedShow = resolveShowFromId(cleanShowId);
        setSelectedShow(resolvedShow);
        loadEpisodesForShow(resolvedShow);
        return;
      }
    }

    // If hash is just #podcasts or empty or another tab, clear selected show
    if (!hash || hash === 'podcasts' || !hash.includes('podcasts/')) {
      if (selectedShowRef.current !== null) {
        setSelectedShow(null);
      }
    }
  };

  useEffect(() => {
    loadPodcasts();

    const syncProgress = () => {
      setProgressMap(getAllPodcastProgress());
    };
    syncProgress();

    window.addEventListener('podcastProgressChanged', syncProgress);
    window.addEventListener('storage', syncProgress);

    syncShowFromLocation();

    const handlePopState = () => {
      syncShowFromLocation();
    };

    const handleHashChange = () => {
      syncShowFromLocation();
    };

    const handleOpenPodcastShowEvent = (e: Event) => {
      const customEvent = e as CustomEvent<{ show: PodcastShow }>;
      if (customEvent.detail?.show) {
        handleOpenShow(customEvent.detail.show);
      }
    };

    window.addEventListener('openPodcastShow', handleOpenPodcastShowEvent);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('podcastProgressChanged', syncProgress);
      window.removeEventListener('storage', syncProgress);
      window.removeEventListener('openPodcastShow', handleOpenPodcastShowEvent);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const loadEpisodesForShow = async (show: PodcastShow) => {
    const showKey = show.id || show.feedUrl || show.title;
    const currentReqId = ++requestIdRef.current;
    
    // Check if cached in memory for instant loading
    const cached = episodesCacheRef.current.get(showKey);
    if (cached && cached.length > 0) {
      setShowEpisodes(cached);
      setEpisodeStatus('success');
      setLoadingEpisodes(false);
    } else {
      setLoadingEpisodes(true);
      setEpisodeStatus('loading');
      setShowEpisodes([]);
    }

    try {
      const res = await getPodcastEpisodesResult(show);
      if (requestIdRef.current !== currentReqId) return;

      setSelectedShow(prev => prev ? {
        ...prev,
        ...show,
        title: decodeHtmlEntities(show.title || prev.title),
        description: decodeHtmlEntities(show.description || prev.description)
      } : {
        ...show,
        title: decodeHtmlEntities(show.title),
        description: decodeHtmlEntities(show.description)
      });

      if (res.success) {
        const sorted = [...res.episodes].sort((a, b) => {
          const timeA = safeParseEpisodeDateMillis(a);
          const timeB = safeParseEpisodeDateMillis(b);
          return timeB - timeA;
        }).map(ep => ({
          ...ep,
          title: decodeHtmlEntities(ep.title),
          description: decodeHtmlEntities(ep.description)
        }));

        episodesCacheRef.current.set(showKey, sorted);
        setShowEpisodes(sorted);
        setEpisodeStatus(sorted.length > 0 ? 'success' : 'empty');
      } else if (!cached) {
        setShowEpisodes([]);
        setEpisodeStatus('failed');
      }
    } catch {
      if (requestIdRef.current !== currentReqId) return;
      if (!cached) {
        setShowEpisodes([]);
        setEpisodeStatus('failed');
      }
    } finally {
      if (requestIdRef.current === currentReqId) {
        setLoadingEpisodes(false);
      }
    }
  };

  const loadPodcasts = async (
    query = '',
    category = activeCategory,
    isReset = true,
    sort: 'newest' | 'editorial' | 'az' = catalogSort
  ) => {
    if (isReset) {
      setLoading(true);
      setOffset(0);
    }
    try {
      const res = await fetchPodcastCatalog({
        limit: 50,
        offset: isReset ? 0 : offset,
        category,
        query,
        sort,
      });

      if (isReset) {
        setPodcasts(res.items);
      } else {
        setPodcasts(prev => {
          const seen = new Set(prev.map(p => p.feedUrl || p.id));
          const newItems = res.items.filter(p => !seen.has(p.feedUrl || p.id));
          return [...prev, ...newItems];
        });
      }

      setTotalPodcasts(res.total);
      setHasMore(res.hasMore);
      setOffset((isReset ? 0 : offset) + res.items.length);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const loadMorePodcasts = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    await loadPodcasts(searchQuery, activeCategory, false);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadPodcasts(searchQuery, activeCategory, true);
  };

  const handleCategorySelect = (catId: string) => {
    setActiveCategory(catId);
    setSearchQuery('');
    loadPodcasts('', catId, true);
  };

  const handleOpenShow = async (show: PodcastShow) => {
    const mainEl = document.querySelector('main');
    if (mainEl) {
      catalogScrollPosRef.current = mainEl.scrollTop;
    }
    setSelectedShow(show);
    setEpisodeFilter('all');
    if (typeof window !== 'undefined' && window.history) {
      const targetHash = `#podcasts/${show.id || show.feedUrl}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(
          { tab: 'podcasts', podcastShow: show },
          '',
          targetHash
        );
      }
    }
    loadEpisodesForShow(show);
    setTimeout(() => {
      const m = document.querySelector('main');
      if (m) m.scrollTop = 0;
    }, 10);
  };

  const handleBackToShows = () => {
    setSelectedShow(null);
    if (typeof window !== 'undefined' && window.history) {
      if (window.location.hash.includes('podcasts/')) {
        window.history.back();
      } else {
        window.history.pushState({ tab: 'podcasts' }, '', '#podcasts');
      }
    }
  };

  const formatDuration = (secs: number) => {
    return formatDurationLabel(secs) || 'Süre bilinmiyor';
  };

  const getEpisodeState = (ep: PodcastEpisode) => {
    if (!ep || !ep.id) {
      return {
        entry: undefined,
        savedSecs: 0,
        dur: 0,
        isCompleted: false,
        hasProgress: false,
        isUnplayed: true,
        isValidDuration: false,
        remainingSecs: 0,
        pct: null as number | null,
      };
    }
    const entry = (progressMap || {})[ep.id];
    const computed = computePodcastProgress({
      savedSeconds: entry?.timeSeconds || 0,
      // Prefer verified finite media duration saved during playback over catalog/RSS guess
      mediaDurationSeconds: entry?.durationSeconds || 0,
      episodeDurationSeconds: ep.durationSeconds || 0,
      completed: entry?.completed,
    });

    return {
      entry,
      savedSecs: computed.savedSeconds,
      dur: computed.durationSeconds,
      isCompleted: computed.isCompleted,
      hasProgress: computed.hasProgress && computed.savedSeconds > 5,
      isUnplayed: !computed.isCompleted && computed.savedSeconds <= 5,
      isValidDuration: computed.isValidDuration,
      remainingSecs: computed.remainingSeconds,
      pct: computed.pct,
    };
  };

  const handleToggleCompleted = (ep: PodcastEpisode, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const state = getEpisodeState(ep);
    if (state.isCompleted) {
      clearPodcastProgress(ep.id);
    } else {
      markPodcastEpisodeCompleted(ep.id, true, ep.durationSeconds);
    }
    setProgressMap(getAllPodcastProgress());
  };

  const handleClearAllHistory = () => {
    clearPodcastProgress();
    setProgressMap({});
  };

  const savedHistoryList = React.useMemo(() => {
    const recentList = getRecentlyPlayed();
    const savedIds = Object.keys(progressMap).filter(id => {
      const entry = progressMap[id];
      return entry && (entry.timeSeconds > 0 || entry.completed);
    });

    const recentPodcastEps = recentList
      .filter(r => r.type === 'podcast' && r.podcastEpisode)
      .map(r => r.podcastEpisode!);

    const knownEpisodesMap = new Map<string, PodcastEpisode>();

    for (const p of podcasts) {
      if (p.episodes) {
        for (const e of p.episodes) {
          knownEpisodesMap.set(e.id, e);
        }
      }
    }

    for (const e of showEpisodes) {
      knownEpisodesMap.set(e.id, e);
    }

    for (const e of (favoriteEpisodes || [])) {
      if (e && e.id) knownEpisodesMap.set(e.id, e);
    }

    for (const p of (favoritePodcasts || [])) {
      if (p && p.episodes) {
        for (const e of p.episodes) {
          if (e && e.id) knownEpisodesMap.set(e.id, e);
        }
      }
    }

    for (const ep of recentPodcastEps) {
      if (!knownEpisodesMap.has(ep.id)) {
        knownEpisodesMap.set(ep.id, ep);
      }
    }

    for (const id of savedIds) {
      const entry = progressMap[id];
      if (entry?.episode && !knownEpisodesMap.has(id)) {
        knownEpisodesMap.set(id, entry.episode);
      }
    }

    const allIdsSet = new Set([...savedIds, ...recentPodcastEps.map(e => e.id)]);
    const results: { episode: PodcastEpisode; entry?: PodcastProgressEntry; updatedAt: number }[] = [];

    allIdsSet.forEach(id => {
      const entry = progressMap[id];
      let ep = knownEpisodesMap.get(id);

      if (!ep) {
        const recentMatch = recentList.find(r => r.type === 'podcast' && (r.podcastEpisode?.id === id || r.id === `podcast-${id}`));
        if (recentMatch) {
          ep = {
            id,
            showId: recentMatch.podcastEpisode?.showId || 'unknown',
            title: recentMatch.title || 'Podcast Bölümü',
            showTitle: recentMatch.subtitle || 'Podcast',
            description: recentMatch.podcastEpisode?.description || '',
            audioUrl: recentMatch.podcastEpisode?.audioUrl || '',
            coverUrl: recentMatch.coverUrl || '',
            durationSeconds: entry?.durationSeconds || recentMatch.podcastEpisode?.durationSeconds || 0,
            publishedDate: recentMatch.podcastEpisode?.publishedDate || '',
            category: recentMatch.podcastEpisode?.category || 'Podcast'
          };
        } else if (entry?.episode) {
          ep = entry.episode;
        } else {
          ep = {
            id,
            showId: 'unknown',
            title: 'Dinlenen Podcast Bölümü',
            showTitle: 'Podcast',
            description: '',
            audioUrl: '',
            coverUrl: '',
            durationSeconds: entry?.durationSeconds || 0,
            publishedDate: '',
            category: 'Podcast'
          };
        }
      }

      const updatedAt = entry?.updatedAt || (recentList.find(r => r.type === 'podcast' && r.podcastEpisode?.id === id)?.playedAt) || 0;
      results.push({ episode: ep, entry, updatedAt });
    });

    results.sort((a, b) => b.updatedAt - a.updatedAt);
    return results;
  }, [progressMap, podcasts, showEpisodes, favoriteEpisodes, favoritePodcasts]);

  const inProgressList = React.useMemo(() => {
    return savedHistoryList.filter(item => {
      const savedSecs = item.entry?.timeSeconds || 0;
      const dur = item.episode.durationSeconds || item.entry?.durationSeconds || 0;
      const isCompleted = Boolean(item.entry?.completed || (dur > 0 && savedSecs >= dur * 0.92));
      return !isCompleted && savedSecs > 0;
    });
  }, [savedHistoryList]);

  const completedList = React.useMemo(() => {
    return savedHistoryList.filter(item => {
      const savedSecs = item.entry?.timeSeconds || 0;
      const dur = item.episode.durationSeconds || item.entry?.durationSeconds || 0;
      return Boolean(item.entry?.completed || (dur > 0 && savedSecs >= dur * 0.92));
    });
  }, [savedHistoryList]);

  const latestResumeItem = inProgressList[0] || null;

  const displayHistoryList = React.useMemo(() => {
    if (historyFilter === 'in-progress') return inProgressList;
    if (historyFilter === 'completed') return completedList;
    return savedHistoryList;
  }, [historyFilter, inProgressList, completedList, savedHistoryList]);

  // -------------------------------------------------------------
  // SINGLE SHOW EPISODES DETAIL VIEW
  // -------------------------------------------------------------
  if (selectedShow) {
    const inProgressCount = showEpisodes.filter(ep => getEpisodeState(ep).hasProgress).length;
    const completedCount = showEpisodes.filter(ep => getEpisodeState(ep).isCompleted).length;
    const unplayedCount = showEpisodes.filter(ep => getEpisodeState(ep).isUnplayed).length;

    const filteredEpisodes = showEpisodes.filter(ep => {
      const state = getEpisodeState(ep);
      if (episodeFilter === 'in-progress') return state.hasProgress;
      if (episodeFilter === 'completed') return state.isCompleted;
      if (episodeFilter === 'unplayed') return state.isUnplayed;
      return true;
    });

    // Smart banner logic
    const inProgressEpisodes = showEpisodes.filter(ep => getEpisodeState(ep).hasProgress);
    const activeResumeEp = inProgressEpisodes.length > 0
      ? inProgressEpisodes.sort((a, b) => (progressMap[b.id]?.updatedAt || 0) - (progressMap[a.id]?.updatedAt || 0))[0]
      : null;

    let recommendedNextEp: PodcastEpisode | null = null;
    if (!activeResumeEp && showEpisodes.length > 0) {
      for (let i = showEpisodes.length - 1; i >= 0; i--) {
        const epState = getEpisodeState(showEpisodes[i]);
        if (epState.isCompleted && i > 0) {
          const newerEp = showEpisodes[i - 1];
          if (getEpisodeState(newerEp).isUnplayed) {
            recommendedNextEp = newerEp;
            break;
          }
        }
      }
    }

    const activePlayingInShow = showEpisodes.some(ep => ep.id === currentEpisodeId && isPlaying);

    return (
      <div className="p-4 md:p-6 lg:p-8 space-y-8 max-w-6xl mx-auto pb-56 sm:pb-48 md:pb-40">
        {/* Back Button & General Stats */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={handleBackToShows}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-600 dark:hover:text-emerald-400 text-xs font-semibold transition-colors active:scale-95 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-emerald-500" strokeWidth={1.5} />
            <span>Tüm Podcast Serilerine Dön</span>
          </button>

          {(completedCount > 0 || inProgressCount > 0) && (
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> {completedCount} Tamamlandı
              </span>
              {inProgressCount > 0 && (
                <span className="font-semibold text-zinc-600 dark:text-zinc-300 flex items-center gap-1.5">
                  • <Clock className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.5} /> {inProgressCount} Devam Ediyor
                </span>
              )}
            </div>
          )}
        </div>

        {/* Show Banner Info */}
        <div className="relative overflow-hidden p-6 md:p-7 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row items-start md:items-center gap-6">
          <div className={`relative w-32 h-32 md:w-40 md:h-40 shrink-0 rounded-xl overflow-hidden border bg-zinc-100 dark:bg-[#222226] ${activePlayingInShow ? 'border-emerald-500/60' : 'border-zinc-200 dark:border-zinc-800'}`}>
            <PodcastArtwork
              src={selectedShow.coverUrl}
              alt={selectedShow.title}
              iconClassName="w-10 h-10 text-zinc-400 dark:text-zinc-500"
            />
          </div>

          <div className="relative z-10 space-y-3 flex-1 min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold border border-emerald-500/25">
              <Mic className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.5} />
              <span>{selectedShow.publisher || 'Podcast Serisi'}</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
              {selectedShow.title}
            </h1>
            {!isGenericPlaceholderDescription(selectedShow.description) && (
              <p className="text-xs md:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3">
                {selectedShow.description}
              </p>
            )}

            {/* Direct Play Latest Episode Button & Favorite Button */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              {showEpisodes.length > 0 && (() => {
                const firstEp = showEpisodes[0];
                const isOld = isPodcastOlderThanDays(firstEp.pubDateMillis, 180);
                const dateLabel = formatVerifiedDate(firstEp.pubDateMillis) || firstEp.publishedDate || '';
                const label = isOld ? 'Erişilebilen son bölümü dinle' : 'Son bölümü dinle';
                return (
                  <button
                    onClick={() => onPlayEpisode(firstEp, showEpisodes)}
                    className="px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-xs md:text-sm flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
                    <span>{dateLabel ? `${label} (${dateLabel})` : label}</span>
                  </button>
                );
              })()}

              {onToggleFavoritePodcast && (
                <button
                  onClick={() => onToggleFavoritePodcast(selectedShow)}
                  className={`px-4 py-2.5 rounded-lg border text-xs md:text-sm font-semibold flex items-center gap-2 transition-colors active:scale-95 cursor-pointer ${
                    favoritePodcasts.some(p => (p.id || p.feedUrl) === (selectedShow.id || selectedShow.feedUrl))
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-500 hover:bg-rose-500/25'
                      : 'bg-zinc-100 dark:bg-[#222226] border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-rose-500'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${favoritePodcasts.some(p => (p.id || p.feedUrl) === (selectedShow.id || selectedShow.feedUrl)) ? 'fill-rose-500 text-rose-500' : ''}`} strokeWidth={1.5} />
                  <span>{favoritePodcasts.some(p => (p.id || p.feedUrl) === (selectedShow.id || selectedShow.feedUrl)) ? 'Favorilerimde' : 'Favorilere Ekle'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Smart Banner: Active Resume or Next Recommended Episode */}
        {activeResumeEp && (() => {
          const rState = getEpisodeState(activeResumeEp);
          return (
            <div className="p-5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1.5 flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--accent)]">
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.5} /> Kaldığın yerden devam et
                  </span>
                  <h3 className="text-sm md:text-base font-bold text-[var(--text-primary)] line-clamp-1">
                    {activeResumeEp.title}
                  </h3>
                  <p className="text-[13px] text-[var(--text-secondary)] tnum">
                    {formatTimeMMSS(rState.savedSecs)}
                    {rState.isValidDuration ? ` / ${formatTimeMMSS(rState.dur)}` : ''}
                    {rState.pct !== null ? ` · %${rState.pct}` : ''}
                    {rState.isValidDuration ? ` · ${formatTimeMMSS(rState.remainingSecs)} kalan` : ''}
                  </p>
                </div>
                <button
                  onClick={() => onPlayEpisode(activeResumeEp, showEpisodes)}
                  className="px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-xs md:text-sm flex items-center gap-2 transition-colors shrink-0 cursor-pointer tnum"
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
                  <span>Devam et · {formatTimeMMSS(rState.savedSecs)}</span>
                </button>
              </div>
              {rState.isValidDuration && rState.pct !== null && (
                <div className="w-full h-1.5 bg-[var(--border-subtle)] rounded-sm overflow-hidden">
                  <div className="h-full bg-[var(--accent)] rounded-sm transition-all duration-300" style={{ width: `${rState.pct}%` }} />
                </div>
              )}
            </div>
          );
        })()}

        {!activeResumeEp && recommendedNextEp && (
          <div className="p-5 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-bold text-[10px] uppercase tracking-wider">
                <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} /> Sıradaki Bölüm Önerisi
              </span>
              <h3 className="text-sm md:text-base font-bold text-zinc-900 dark:text-zinc-100 line-clamp-1">
                {recommendedNextEp.title}
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Önceki bölümü başarıyla tamamladınız. Bir sonraki bölüme doğrudan geçebilirsiniz.
              </p>
            </div>
            <button
              onClick={() => onPlayEpisode(recommendedNextEp!, showEpisodes)}
              className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs md:text-sm flex items-center gap-2 transition-colors active:scale-95 shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
              <span>Sonraki Bölümü Başlat</span>
            </button>
          </div>
        )}

        {/* Episodes List Section */}
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-2.5">
              <Headphones className="w-5 h-5 text-emerald-500" strokeWidth={1.5} />
              <h2 className="text-base md:text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Podcast Bölümleri
              </h2>
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-zinc-100 dark:bg-[#121215] rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs">
              <button
                onClick={() => setEpisodeFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                  episodeFilter === 'all'
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                Tümü ({showEpisodes.length})
              </button>
              {inProgressCount > 0 && (
                <button
                  onClick={() => setEpisodeFilter('in-progress')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    episodeFilter === 'in-progress'
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.5} /> Yarıda Kalan ({inProgressCount})
                </button>
              )}
              {completedCount > 0 && (
                <button
                  onClick={() => setEpisodeFilter('completed')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
                    episodeFilter === 'completed'
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Tamamlanan ({completedCount})
                </button>
              )}
              {unplayedCount > 0 && (
                <button
                  onClick={() => setEpisodeFilter('unplayed')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all cursor-pointer ${
                    episodeFilter === 'unplayed'
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  Dinlenmedi ({unplayedCount})
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3.5">
            {episodeStatus === 'loading' && (
              <div className="p-12 text-center text-emerald-500 font-semibold flex flex-col items-center gap-3 bg-white dark:bg-[#18181B] rounded-xl border border-zinc-200 dark:border-zinc-800">
                <RefreshCw className="w-8 h-8 animate-spin" strokeWidth={1.5} />
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Bölümler yükleniyor...</p>
              </div>
            )}

            {episodeStatus === 'failed' && (
              <div className="p-10 text-center bg-rose-500/10 rounded-xl border border-rose-500/30 space-y-3">
                <p className="font-semibold text-rose-500 text-sm">Bölümler yüklenemedi. Yayıncının RSS sunucusuna veya akışına ulaşılamadı.</p>
                <button
                  onClick={() => loadEpisodesForShow(selectedShow)}
                  className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs inline-flex items-center gap-2 transition-colors active:scale-95 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                  <span>Tekrar Dene</span>
                </button>
              </div>
            )}

            {episodeStatus === 'empty' && (
              <div className="p-12 text-center bg-white dark:bg-[#18181B] rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-1">
                <p className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm">Bu podcast kanalında henüz yayınlanmış bölüm bulunmuyor.</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Yayıncı henüz RSS akışına geçerli bir ses dosyası eklememiş olabilir.</p>
              </div>
            )}

            {episodeStatus === 'success' && filteredEpisodes.length === 0 && (
              <div className="p-10 text-center bg-white dark:bg-[#18181B] rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3">
                <p className="font-semibold text-zinc-800 dark:text-zinc-200 text-sm">Bu filtreye uygun bölüm bulunamadı.</p>
                <button
                  onClick={() => setEpisodeFilter('all')}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs cursor-pointer"
                >
                  Tüm Bölümleri Göster
                </button>
              </div>
            )}

            {episodeStatus === 'success' && filteredEpisodes.map((ep) => {
              const idxInFullList = showEpisodes.findIndex(e => e.id === ep.id);
              const isThisPlaying = currentEpisodeId === ep.id && isPlaying;
              const epState = getEpisodeState(ep);

              return (
                <div
                  key={ep.id}
                  className={`p-4 md:p-5 rounded-xl border transition-colors ${
                    isThisPlaying
                      ? 'bg-emerald-500/10 border-emerald-500/60'
                      : epState.hasProgress
                      ? 'bg-white dark:bg-[#18181B] border-emerald-500/30 hover:bg-zinc-50 dark:hover:bg-[#202024]'
                      : 'bg-white dark:bg-[#18181B] border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {idxInFullList === 0 ? (
                          <span className="font-semibold text-[12px] text-[var(--accent)]">
                            {isPodcastOlderThanDays(ep.pubDateMillis, 180) ? 'Erişilebilen son bölüm' : 'Son bölüm'}
                          </span>
                        ) : (
                          <span className="tnum font-medium text-[var(--text-muted)]">
                            Bölüm {showEpisodes.length - idxInFullList}
                          </span>
                        )}

                        {epState.isCompleted ? (
                          <span className="font-medium text-[12px] text-[var(--accent)] flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Tamamlandı
                          </span>
                        ) : epState.hasProgress ? (
                          <span className="tnum font-medium text-[12px] text-[var(--accent)] flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" strokeWidth={1.5} /> {formatTimeMMSS(epState.savedSecs)}{epState.pct !== null ? ` (%${epState.pct})` : ''}
                          </span>
                        ) : null}

                        {(formatVerifiedDate(ep.pubDateMillis) || ep.publishedDate) && (
                          <>
                            <span>·</span>
                            <span className="tnum">{formatVerifiedDate(ep.pubDateMillis) || ep.publishedDate}</span>
                          </>
                        )}
                        {epState.isValidDuration && epState.dur > 0 && (
                          <>
                            <span>·</span>
                            <span className="tnum">{formatTimeMMSS(epState.dur)}</span>
                          </>
                        )}
                      </div>

                      <h3 className={`text-sm md:text-base font-bold ${isThisPlaying ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
                        {ep.title}
                      </h3>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                        {ep.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* Offline Download Button */}
                      {(() => {
                        const isDownloaded = downloadedSet.has(ep.id);
                        const activeDl = activeDownloadsState.get(ep.id);

                        if (activeDl) {
                          return (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                cancelDownloadEpisode(ep.id);
                              }}
                              title={`İndiriliyor: %${activeDl.progressPct} (İptal etmek için tıkla)`}
                              className="px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-rose-500/20 border border-emerald-500/40 hover:border-rose-500/40 text-emerald-500 hover:text-rose-500 font-mono tabular-nums text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" strokeWidth={1.5} />
                              <span>%{activeDl.progressPct} (Dur)</span>
                            </button>
                          );
                        }

                        return (
                          <button
                            onClick={(e) => handleDownloadToggle(ep, e)}
                            title={isDownloaded ? "Çevrimdışı İndirildi (Tıkla ve Sil)" : "Çevrimdışı İndir (İnternetsiz Dinle)"}
                            className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
                              isDownloaded
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/25'
                                : 'bg-zinc-100 dark:bg-[#222226] text-zinc-500 dark:text-zinc-400 hover:text-emerald-500 border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            <DownloadCloud className={`w-4 h-4 ${isDownloaded ? 'text-emerald-500' : ''}`} strokeWidth={1.5} />
                          </button>
                        );
                      })()}

                      {/* Favorite Episode Toggle Button */}
                      {onToggleFavoriteEpisode && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavoriteEpisode(ep);
                          }}
                          title={(favoriteEpisodes || []).some(e => e && e.id === ep.id) ? "Favorilerden Çıkar" : "Favorilere Ekle"}
                          className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
                            (favoriteEpisodes || []).some(e => e && e.id === ep.id)
                              ? 'bg-rose-500/15 text-rose-500 border-rose-500/40 hover:bg-rose-500/25'
                              : 'bg-zinc-100 dark:bg-[#222226] text-zinc-500 dark:text-zinc-400 hover:text-rose-500 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${(favoriteEpisodes || []).some(e => e && e.id === ep.id) ? 'fill-rose-500 text-rose-500' : ''}`} strokeWidth={1.5} />
                        </button>
                      )}

                      {/* Manual Complete/Reset Toggle Button */}
                      <button
                        onClick={(e) => handleToggleCompleted(ep, e)}
                        title={epState.isCompleted ? "Tamamlandı olarak işaretlendi (Tıkla ve sıfırla)" : "Tamamlandı olarak işaretle"}
                        className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
                          epState.isCompleted
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/25'
                            : 'bg-zinc-100 dark:bg-[#222226] text-zinc-500 dark:text-zinc-400 hover:text-emerald-500 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>

                      {/* Main Play/Resume Button */}
                      <button
                        onClick={() => onPlayEpisode(ep, showEpisodes)}
                        className={`px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors shrink-0 active:scale-95 cursor-pointer ${
                          isThisPlaying || epState.hasProgress
                            ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                            : 'bg-zinc-100 dark:bg-[#222226] hover:bg-emerald-500 hover:text-zinc-950 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500'
                        }`}
                      >
                        {isThisPlaying ? (
                          <>
                            <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} /> Duraklat
                          </>
                        ) : epState.hasProgress ? (
                          <>
                            <RotateCcw className="w-4 h-4" strokeWidth={1.5} /> Devam Et ({formatTimeMMSS(epState.savedSecs)})
                          </>
                        ) : epState.isCompleted ? (
                          <>
                            <RotateCcw className="w-4 h-4" strokeWidth={1.5} /> Yeniden Dinle
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} /> Bölümü Dinle
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Progress bar under episode */}
                  {(epState.hasProgress || epState.isCompleted) && (
                    <div className="mt-3.5 pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                      <div className="flex justify-between text-[11px] text-[var(--text-secondary)] font-medium tnum">
                        {epState.isCompleted ? (
                          <span className="text-[var(--accent)] font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} /> Tüm bölüm dinlendi (%100)
                          </span>
                        ) : (
                          <span className="text-[var(--accent)] font-semibold flex items-center gap-1">
                            <Clock className="w-3 h-3" strokeWidth={1.5} />
                            {formatTimeMMSS(epState.savedSecs)}
                            {epState.isValidDuration ? ` / ${formatTimeMMSS(epState.dur)}` : ''}
                            {epState.isValidDuration && epState.remainingSecs > 0 ? ` · ${formatTimeMMSS(epState.remainingSecs)} kalan` : ''}
                          </span>
                        )}
                        {epState.pct !== null && <span>%{epState.pct}</span>}
                      </div>
                      {epState.pct !== null && (
                        <div className="w-full h-1.5 bg-[var(--border-subtle)] rounded-sm overflow-hidden">
                          <div
                            className="h-full bg-[var(--accent)] rounded-sm transition-all duration-300"
                            style={{ width: `${epState.pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // MAIN PODCAST SHOWS CATALOG VIEW
  // -------------------------------------------------------------
  return (
    <div className="p-4 md:p-6 lg:p-8 space-y-10 max-w-7xl mx-auto pb-56 sm:pb-48 md:pb-40">
      {/* Clean Header (no Apple Podcast badge, no Wrapped button, no duplicate desktop search box) */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[var(--text-primary)] tracking-tight">
            Podcastler
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Bölüm detaylarını inceleyin ve kaldığınız saniyeden devam edin.
          </p>
        </div>

        {/* Mobile-only local search box (desktop uses single unified top bar search with Podcast scope) */}
        <form onSubmit={handleSearch} className="md:hidden flex items-center gap-2 max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Podcastlerde ara…"
              className="w-full h-11 pl-10 pr-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-[14px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
            />
          </div>
          <button
            type="submit"
            className="h-11 px-4 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-[14px] rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            Ara
          </button>
        </form>

          {/* Category Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {PODCAST_CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => handleCategorySelect(cat.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors active:scale-95 border cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500 text-zinc-950 border-emerald-500 font-bold'
                      : 'bg-zinc-100 dark:bg-[#222226] hover:bg-zinc-200/80 dark:hover:bg-[#2a2a30] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700/80'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
        </div>
      </div>

      {/* Quick Resume & Podcast History Widget (At Top) */}
      <section className="space-y-6 pb-8 border-b border-zinc-200 dark:border-zinc-800">
        {/* Header & Controls Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <Clock className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-zinc-900 dark:text-zinc-100">
                Dinleme Geçmişi ve Kaldığın Yerler
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Bölümlere kaldığınız dakikadan devam edebilir veya geçmişi yönetebilirsiniz.
              </p>
            </div>
          </div>

          {savedHistoryList.length > 0 && (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              {/* Layout toggle */}
              <div className="flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800">
                <button
                  onClick={() => setHistoryLayout('carousel')}
                  className={`p-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    historyLayout === 'carousel'
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                  title="Yatay Kaydırıcı Görünümü"
                >
                  <List className="w-4 h-4" strokeWidth={1.5} />
                </button>
                <button
                  onClick={() => setHistoryLayout('grid')}
                  className={`p-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    historyLayout === 'grid'
                      ? 'bg-emerald-500 text-zinc-950'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                  title="Kompakt Izgara Görünümü"
                >
                  <LayoutGrid className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <button
                onClick={handleClearAllHistory}
                className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Tüm dinleme geçmişini sıfırla"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Sıfırla</span>
              </button>
            </div>
          )}
        </div>

        {savedHistoryList.length === 0 ? (
          <div className="bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center space-y-2">
            <Clock className="w-8 h-8 text-zinc-400 mx-auto opacity-60" strokeWidth={1.5} />
            <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
              Henüz dinlenmiş podcast bölümünüz bulunmuyor
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
              Bir podcast bölümü dinlemeye başladığınızda, kaldığınız süre ve tamamlanma oranınız otomatik olarak burada listelenir.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Featured "Son Kaldığın Bölüm" Hero Resume Card with exact verified duration math */}
            {latestResumeItem && historyFilter !== 'completed' && (() => {
              const heroProg = computePodcastProgress({
                savedSeconds: latestResumeItem.entry?.timeSeconds || 0,
                mediaDurationSeconds: latestResumeItem.entry?.durationSeconds || 0,
                episodeDurationSeconds: latestResumeItem.episode.durationSeconds || 0,
                completed: latestResumeItem.entry?.completed,
              });
              return (
                <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <div className="relative w-16 h-16 shrink-0 rounded-md overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                        <PodcastArtwork
                          src={latestResumeItem.episode.coverUrl}
                          alt={latestResumeItem.episode.title}
                          iconClassName="w-7 h-7 text-[var(--text-muted)]"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-semibold text-[var(--accent)] flex items-center gap-1">
                            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} /> Son kaldığın yer
                          </span>
                          {heroProg.pct !== null && (
                            <span className="text-[12px] text-[var(--text-secondary)] tnum font-semibold">
                              %{heroProg.pct}
                            </span>
                          )}
                        </div>

                        <h3 className="text-[15px] font-bold text-[var(--text-primary)] truncate">
                          {latestResumeItem.episode.title}
                        </h3>
                        <p className="text-[13px] text-[var(--text-secondary)] truncate">
                          {latestResumeItem.episode.showTitle || 'Podcast'}
                        </p>

                        <div className="pt-1 space-y-1 max-w-md">
                          {heroProg.isValidDuration && heroProg.pct !== null && (
                            <div className="w-full h-1.5 bg-[var(--border-subtle)] rounded-sm overflow-hidden">
                              <div
                                className="h-full bg-[var(--accent)] rounded-sm transition-all"
                                style={{ width: `${heroProg.pct}%` }}
                              />
                            </div>
                          )}
                          <div className="flex justify-between text-[12px] text-[var(--text-secondary)] tnum">
                            <span>
                              {formatTimeMMSS(heroProg.savedSeconds)}
                              {heroProg.isValidDuration ? ` / ${formatTimeMMSS(heroProg.durationSeconds)}` : ''}
                            </span>
                            {heroProg.isValidDuration && (
                              <span>{formatTimeMMSS(heroProg.remainingSeconds)} kalan</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)]">
                      <button
                        onClick={() => onPlayEpisode(latestResumeItem.episode)}
                        className="flex-1 sm:flex-initial px-4 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-[14px] flex items-center justify-center gap-2 transition-colors cursor-pointer tnum"
                      >
                        {currentEpisodeId === latestResumeItem.episode.id && isPlaying ? (
                          <>
                            <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} />
                            <span>Duraklat</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4 fill-current" strokeWidth={1.5} />
                            <span>Devam et · {formatTimeMMSS(heroProg.savedSeconds)}</span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={(e) => handleRemoveHistoryItem(latestResumeItem.episode.id, e)}
                        className="w-10 h-10 rounded-lg border border-[var(--border-subtle)] hover:text-rose-500 text-[var(--text-muted)] flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Geçmişten kaldır"
                      >
                        <X className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Filter Tabs */}
            <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3 max-w-full overflow-hidden">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full touch-pan-x overscroll-x-contain">
                <button
                  onClick={() => setHistoryFilter('in-progress')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    historyFilter === 'in-progress'
                      ? 'bg-emerald-500 text-zinc-950 font-bold'
                      : 'bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Kaldığım Yerler ({inProgressList.length})</span>
                </button>

                <button
                  onClick={() => setHistoryFilter('completed')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    historyFilter === 'completed'
                      ? 'bg-emerald-500 text-zinc-950 font-bold'
                      : 'bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Tamamlananlar ({completedList.length})</span>
                </button>

                <button
                  onClick={() => setHistoryFilter('all')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    historyFilter === 'all'
                      ? 'bg-emerald-500 text-zinc-950 font-bold'
                      : 'bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Tüm Geçmiş ({savedHistoryList.length})</span>
                </button>
              </div>

              {/* Carousel navigation arrows */}
              {historyLayout === 'carousel' && displayHistoryList.length > 2 && (
                <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => scrollHistoryCarousel('left')}
                    className="p-1.5 rounded-lg bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-300 hover:bg-emerald-500 hover:text-zinc-950 transition-colors cursor-pointer"
                    title="Sola Kaydır"
                  >
                    <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                  <button
                    onClick={() => scrollHistoryCarousel('right')}
                    className="p-1.5 rounded-lg bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-300 hover:bg-emerald-500 hover:text-zinc-950 transition-colors cursor-pointer"
                    title="Sağa Kaydır"
                  >
                    <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              )}
            </div>

            {/* Items View (Carousel or Grid) */}
            {displayHistoryList.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-[#18181B] rounded-xl border border-zinc-200 dark:border-zinc-800">
                {historyFilter === 'in-progress' && 'Yarıda kalmış podcast bölümü bulunmuyor.'}
                {historyFilter === 'completed' && 'Tamamlanmış podcast bölümü bulunmuyor.'}
                {historyFilter === 'all' && 'Geçmiş listenizde hiç bölüm bulunmuyor.'}
              </div>
            ) : historyLayout === 'carousel' ? (
              /* CAROUSEL MODE */
              <div
                ref={historyCarouselRef}
                className="flex gap-4 overflow-x-auto pb-3 pt-1 scrollbar-none snap-x scroll-smooth max-w-full touch-pan-x overscroll-x-contain"
              >
                {displayHistoryList.map(({ episode: ep, entry }) => {
                  const prog = computePodcastProgress({
                    savedSeconds: entry?.timeSeconds || 0,
                    mediaDurationSeconds: entry?.durationSeconds || 0,
                    episodeDurationSeconds: ep.durationSeconds || 0,
                    completed: entry?.completed,
                  });
                  const isThisPlaying = currentEpisodeId === ep.id && isPlaying;

                  return (
                    <div
                      key={ep.id}
                      onClick={() => onPlayEpisode(ep)}
                      className={`w-64 md:w-72 shrink-0 snap-start flex flex-col justify-between p-4 rounded-xl border cursor-pointer transition-colors relative group ${
                        isThisPlaying
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                          : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {/* Top right delete x button (always reachable on touch) */}
                      <button
                        type="button"
                        onClick={(e) => handleRemoveHistoryItem(ep.id, e)}
                        className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-[var(--bg-app)] hover:bg-rose-500 text-[var(--text-muted)] hover:text-white opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all z-10 cursor-pointer"
                        title="Geçmişten Kaldır"
                        aria-label="Geçmişten kaldır"
                      >
                        <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>

                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-[var(--bg-app)] border border-[var(--border-subtle)]">
                          <PodcastArtwork
                            src={ep.coverUrl}
                            alt={ep.title}
                            iconClassName="w-5 h-5 text-[var(--text-muted)]"
                          />
                          <div className="absolute inset-0 bg-zinc-950/40 flex items-center justify-center">
                            {isThisPlaying ? (
                              <Pause className="w-5 h-5 text-white fill-current" strokeWidth={1.5} />
                            ) : prog.isCompleted ? (
                              <CheckCircle2 className="w-5 h-5 text-white" strokeWidth={1.5} />
                            ) : (
                              <Play className="w-5 h-5 text-white fill-current ml-0.5" strokeWidth={1.5} />
                            )}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1 pr-6">
                          <h4 className="text-xs font-bold text-[var(--text-primary)] line-clamp-1 group-hover:text-[var(--accent)] transition-colors">
                            {ep.title}
                          </h4>
                          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-1">
                            {ep.showTitle || 'Podcast'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3.5 pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5">
                        {prog.pct !== null && (
                          <div className="w-full h-1 bg-[var(--border-subtle)] rounded-sm overflow-hidden">
                            <div
                              className="h-full bg-[var(--accent)] rounded-sm"
                              style={{ width: `${prog.pct}%` }}
                            />
                          </div>
                        )}
                        <div className="flex justify-between items-center text-[11px] font-medium tnum">
                          {prog.isCompleted ? (
                            <span className="text-[var(--accent)] font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} /> Tamamlandı
                            </span>
                          ) : prog.savedSeconds > 0 ? (
                            <span className="text-[var(--accent)] font-semibold flex items-center gap-1">
                              <Clock className="w-3 h-3" strokeWidth={1.5} /> {formatTimeMMSS(prog.savedSeconds)}
                              {prog.isValidDuration ? ` / ${formatTimeMMSS(prog.durationSeconds)}` : ''}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)] font-semibold">Başlatıldı</span>
                          )}
                          {prog.pct !== null && (
                            <span className="text-[var(--accent)] font-semibold">
                              %{prog.pct}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* GRID MODE */
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(isHistoryExpanded ? displayHistoryList : displayHistoryList.slice(0, 6)).map(({ episode: ep, entry }) => {
                    const prog = computePodcastProgress({
                      savedSeconds: entry?.timeSeconds || 0,
                      mediaDurationSeconds: entry?.durationSeconds || 0,
                      episodeDurationSeconds: ep.durationSeconds || 0,
                      completed: entry?.completed,
                    });
                    const isThisPlaying = currentEpisodeId === ep.id && isPlaying;

                    return (
                      <div
                        key={ep.id}
                        onClick={() => onPlayEpisode(ep)}
                        className={`flex items-center gap-3.5 p-3.5 rounded-xl border cursor-pointer transition-colors relative group ${
                          isThisPlaying
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                            : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border-[var(--border-subtle)]'
                        }`}
                      >
                        <div className="relative w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-[var(--bg-app)] border border-[var(--border-subtle)]">
                          <PodcastArtwork
                            src={ep.coverUrl}
                            alt={ep.title}
                            iconClassName="w-5 h-5 text-[var(--text-muted)]"
                          />
                          <div className="absolute inset-0 bg-zinc-950/40 flex items-center justify-center">
                            {isThisPlaying ? (
                              <Pause className="w-5 h-5 text-white fill-current" strokeWidth={1.5} />
                            ) : prog.isCompleted ? (
                              <CheckCircle2 className="w-5 h-5 text-white" strokeWidth={1.5} />
                            ) : (
                              <Play className="w-5 h-5 text-white fill-current ml-0.5" strokeWidth={1.5} />
                            )}
                          </div>
                        </div>

                        <div className="flex-1 min-w-0 pr-7 space-y-1">
                          <h4 className="text-xs font-bold text-[var(--text-primary)] line-clamp-1 group-hover:text-[var(--accent)] transition-colors">
                            {ep.title}
                          </h4>
                          <p className="text-[11px] text-[var(--text-secondary)] line-clamp-1">
                            {ep.showTitle || 'Podcast'}
                          </p>
                          <div className="space-y-1">
                            {prog.pct !== null && (
                              <div className="w-full h-1 bg-[var(--border-subtle)] rounded-sm overflow-hidden">
                                <div
                                  className="h-full bg-[var(--accent)] rounded-sm"
                                  style={{ width: `${prog.pct}%` }}
                                />
                              </div>
                            )}
                            <div className="flex justify-between text-[11px] font-medium tnum">
                              {prog.isCompleted ? (
                                <span className="text-[var(--accent)] font-semibold flex items-center gap-1">
                                  <CheckCircle2 className="w-2.5 h-2.5" strokeWidth={1.5} /> Tamamlandı
                                </span>
                              ) : prog.savedSeconds > 0 ? (
                                <span className="text-[var(--accent)] font-semibold">
                                  {formatTimeMMSS(prog.savedSeconds)}
                                  {prog.isValidDuration ? ` / ${formatTimeMMSS(prog.durationSeconds)}` : ''}
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)] font-semibold">Başlatıldı</span>
                              )}
                              {prog.pct !== null && (
                                <span className="text-[var(--accent)] font-semibold">%{prog.pct}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => handleRemoveHistoryItem(ep.id, e)}
                          className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-[var(--bg-app)] hover:bg-rose-500 text-[var(--text-muted)] hover:text-white opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all z-10 cursor-pointer"
                          title="Geçmişten Kaldır"
                          aria-label="Geçmişten kaldır"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {displayHistoryList.length > 6 && (
                  <div className="text-center pt-2">
                    <button
                      onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
                      className="px-4 py-2 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-[#222226] dark:hover:bg-[#2a2a30] text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isHistoryExpanded ? (
                        <>Daralt</>
                      ) : (
                        <>Tümünü Göster ({displayHistoryList.length} öge)</>
                      )}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="bg-white dark:bg-[#18181B] rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 animate-pulse space-y-3">
              <div className="aspect-square bg-zinc-200 dark:bg-[#222226] rounded-lg" />
              <div className="h-4 bg-zinc-200 dark:bg-[#222226] rounded w-3/4" />
              <div className="h-3 bg-zinc-200 dark:bg-[#222226] rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : podcasts.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#18181B] rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-3 p-8">
          <Mic className="w-12 h-12 text-zinc-400 dark:text-zinc-600 mx-auto" strokeWidth={1.5} />
          <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">Podcast Bulunamadı</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Arama sorgunuzu değiştirmeyi deneyin.</p>
        </div>
      ) : (
        <div className="space-y-10">
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Mic className="w-5 h-5 text-emerald-500" strokeWidth={1.5} />
                  Öne Çıkan Podcast Yayınları
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  {totalPodcasts || podcasts.length} yayın listeleniyor · Gerçek RSS akışıyla güncellenir
                </p>
              </div>

              {/* Recency and Sorting Controls */}
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-zinc-400 text-[11px] font-medium hidden sm:inline mr-1">Sıralama:</span>
                <button
                  onClick={() => {
                    setCatalogSort('newest');
                    loadPodcasts(searchQuery, activeCategory, true, 'newest');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                    catalogSort === 'newest'
                      ? 'bg-emerald-500 text-zinc-950 font-bold'
                      : 'bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>En Yeni Bölüm</span>
                </button>
                <button
                  onClick={() => {
                    setCatalogSort('editorial');
                    loadPodcasts(searchQuery, activeCategory, true, 'editorial');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    catalogSort === 'editorial'
                      ? 'bg-emerald-500 text-zinc-950 font-bold'
                      : 'bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  Editör seçkisi
                </button>
                <button
                  onClick={() => {
                    setCatalogSort('az');
                    loadPodcasts(searchQuery, activeCategory, true, 'az');
                  }}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    catalogSort === 'az'
                      ? 'bg-emerald-500 text-zinc-950 font-bold'
                      : 'bg-zinc-100 dark:bg-[#222226] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  A – Z
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {sortedCatalogPodcasts.map((show) => {
                const showEpIds = show.episodes ? show.episodes.map(e => e.id) : [];
                const listenedInShow = showEpIds.filter(id => progressMap[id]);
                const completedInShow = showEpIds.filter(id => progressMap[id]?.completed);

                return (
                  <div
                    key={show.id}
                    onClick={() => handleOpenShow(show)}
                    className="group bg-white dark:bg-[#18181B] hover:bg-zinc-50 dark:hover:bg-[#202024] border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 rounded-xl p-4 transition-colors duration-200 cursor-pointer flex flex-col justify-between relative overflow-hidden"
                  >
                    <div className="space-y-3">
                      <div className="relative aspect-square rounded-lg overflow-hidden bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800">
                        <PodcastArtwork
                          src={show.coverUrl}
                          alt={show.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          iconClassName="w-12 h-12 text-zinc-400 dark:text-zinc-500"
                        />
                        <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="w-11 h-11 bg-emerald-500 text-zinc-950 rounded-lg flex items-center justify-center transform translate-y-1 group-hover:translate-y-0 transition-transform font-bold">
                            <Play className="w-5 h-5 fill-current ml-0.5" strokeWidth={1.5} />
                          </span>
                        </div>

                        {/* Category badge on cover */}
                        <div className="absolute bottom-2.5 left-2.5 pointer-events-none">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-zinc-950/85 text-emerald-400 border border-zinc-800 uppercase tracking-wide">
                            {show.category || 'Podcast'}
                          </span>
                        </div>

                        {/* Favorite button on cover */}
                        {onToggleFavoritePodcast && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavoritePodcast(show);
                            }}
                            title={favoritePodcasts.some(p => (p.id || p.feedUrl) === (show.id || show.feedUrl)) ? "Favorilerden Çıkar" : "Favorilere Ekle"}
                            className={`absolute top-2.5 left-2.5 p-2 rounded-lg border transition-colors z-10 cursor-pointer ${
                              favoritePodcasts.some(p => (p.id || p.feedUrl) === (show.id || show.feedUrl))
                                ? 'bg-rose-500 border-rose-500 text-white'
                                : 'bg-zinc-950/80 border-zinc-800 hover:bg-rose-500 hover:border-rose-500 text-white opacity-90 hover:opacity-100'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${favoritePodcasts.some(p => (p.id || p.feedUrl) === (show.id || show.feedUrl)) ? 'fill-current' : ''}`} strokeWidth={1.5} />
                          </button>
                        )}

                        {/* Listening indicator badge on cover */}
                        {completedInShow.length > 0 ? (
                          <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-emerald-500 text-zinc-950 font-bold text-[10px] flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" strokeWidth={1.5} /> {completedInShow.length} Dinlendi
                          </div>
                        ) : listenedInShow.length > 0 ? (
                          <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-zinc-950/85 text-emerald-400 border border-emerald-500/35 font-semibold text-[10px] flex items-center gap-1">
                            <Clock className="w-3 h-3" strokeWidth={1.5} /> Devam Ediyor
                          </div>
                        ) : null}
                      </div>

                      <div>
                        <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm line-clamp-1 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                          {show.title}
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1 mt-0.5">{show.publisher}</p>
                      </div>

                      {!isGenericPlaceholderDescription(show.description) && (
                        <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                          {show.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 mt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-[12px] text-[var(--text-muted)]">
                      <span className="truncate tnum">
                        {formatPodcastCardDate(show.releaseDateMillis)}
                      </span>
                      <span className="flex items-center gap-1 text-[var(--accent)] font-semibold shrink-0">
                        Bölümler <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {hasMore && (
              <div className="text-center pt-6">
                <button
                  onClick={loadMorePodcasts}
                  disabled={loadingMore}
                  className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-zinc-950 font-bold rounded-lg transition-colors inline-flex items-center gap-2 text-sm disabled:opacity-50 cursor-pointer"
                >
                  {loadingMore ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                      Yükleniyor...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                      Daha Fazla Podcast Göster ({podcasts.length} / {totalPodcasts})
                    </>
                  )}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
      {/* Listening Wrapped Modal */}
      <ListeningWrappedModal
        isOpen={isWrappedOpen}
        onClose={() => setIsWrappedOpen(false)}
      />
    </div>
  );
});

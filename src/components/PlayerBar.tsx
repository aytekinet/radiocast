import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { 
  Play, 
  Pause, 
  Square, 
  Volume2, 
  VolumeX, 
  Timer, 
  Radio, 
  Heart, 
  RefreshCw,
  RotateCcw,
  RotateCw,
  Mic,
  ListPlus,
  Check,
  SkipBack,
  SkipForward,
  Share2,
  ChevronDown,
  ChevronRight,
  Maximize2,
  X,
  DownloadCloud,
  CheckCircle2,
  Loader2,
  Zap,
  Shuffle,
  Repeat
} from 'lucide-react';
import { RadioStation, PlayableItem, ThemePalette, Playlist, PodcastEpisode } from '../types';
import { PlaybackStatus, audioEngine } from '../services/audioEngine';
import { AudioVisualizer } from './AudioVisualizer';
import { 
  downloadPodcastEpisode, 
  deleteDownloadedEpisode, 
  isEpisodeDownloaded, 
  getActiveDownloadsMap,
  ActiveDownloadState
} from '../services/offlineStorage';

interface PlayerBarProps {
  currentItem: PlayableItem | null;
  status: PlaybackStatus;
  retryCount: number;
  volume: number;
  isMuted: boolean;
  currentTime?: number;
  duration?: number;
  onPlayPause: () => void;
  onStop: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  isFavorite: boolean;
  onToggleFavorite: (station: RadioStation) => void;
  onToggleFavoriteEpisode?: (episode: PodcastEpisode) => void;
  playlists?: Playlist[];
  onAddToPlaylist?: (playlistId: string, stationUuid: string) => void;
  onCreatePlaylist?: (name: string, description?: string, initialStationUuid?: string) => void;
  sleepTimerSeconds: number | null;
  onOpenSleepTimer: () => void;
  lowDataMode: boolean;
  themePalette: ThemePalette;
  onNavigateToDiscover?: () => void;
  onNavigateToPodcastShow?: (episode: PodcastEpisode) => void;
  onOpenBigScreen?: () => void;
  reconnectState?: { isReconnecting: boolean; attempt: number; maxAttempts: number; nextRetrySeconds: number };
}

export const PlayerBar: React.FC<PlayerBarProps> = React.memo(({
  currentItem,
  status,
  volume,
  isMuted,
  currentTime: propCurrentTime,
  duration: propDuration,
  onPlayPause,
  onStop,
  onNext,
  onPrevious,
  onVolumeChange,
  onToggleMute,
  isFavorite,
  onToggleFavorite,
  onToggleFavoriteEpisode,
  playlists = [],
  onAddToPlaylist,
  onCreatePlaylist,
  sleepTimerSeconds,
  onOpenSleepTimer,
  themePalette,
  onNavigateToDiscover,
  onNavigateToPodcastShow,
  onOpenBigScreen,
  reconnectState
}) => {
  const [localCurrentTime, setLocalCurrentTime] = useState(0);
  const [localDuration, setLocalDuration] = useState(0);

  const currentTime = propCurrentTime !== undefined ? propCurrentTime : localCurrentTime;
  const duration = propDuration !== undefined ? propDuration : localDuration;

  useEffect(() => {
    setLocalCurrentTime(0);
    setLocalDuration(0);
  }, [currentItem]);

  useEffect(() => {
    const unsubscribe = audioEngine.subscribeTimeUpdate((curr, dur) => {
      setLocalCurrentTime(curr);
      setLocalDuration(dur);
    });
    return () => unsubscribe();
  }, []);

  const [imgError, setImgError] = useState(false);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [playlistNotice, setPlaylistNotice] = useState<string | null>(null);
  const [showCreateInput, setShowCreateInput] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [liveIcyTitle, setLiveIcyTitle] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragTime, setDragTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [shareNotice, setShareNotice] = useState(false);
  const playlistRef = useRef<HTMLDivElement>(null);

  const handleShare = () => {
    if (!currentItem) return;
    const title = currentItem.type === 'podcast' ? (currentItem.podcastEpisode?.title || 'Podcast Episode') : (currentItem.radio?.name || 'Radyo');
    const shareUrl = window.location.href;

    if (navigator.share) {
      navigator.share({
        title: `RadioCast - ${title}`,
        text: `${title} dinliyorum! RadioCast ile kesintisiz radyo ve podcast dinle:`,
        url: shareUrl
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl).then(() => {
        setShareNotice(true);
        setTimeout(() => setShareNotice(false), 3000);
      });
    }
  };

  useEffect(() => {
    setImgError(false);
  }, [currentItem]);

  // Close playlist popover on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (playlistRef.current && !playlistRef.current.contains(e.target as Node)) {
        setShowPlaylistMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch live ICY radio metadata (paused when tab hidden)
  useEffect(() => {
    if (currentItem?.type === 'radio' && currentItem.radio && status === 'playing') {
      const fetchIcy = async () => {
        if (document.visibilityState === 'hidden') return;
        try {
          const rawUrl = currentItem.radio?.url_resolved || currentItem.radio?.url;
          if (!rawUrl) return;
          const res = await fetch(`/api/radio/icy-metadata?url=${encodeURIComponent(rawUrl)}`);
          if (res.ok) {
            const data = await res.json();
            if (data.title) {
              setLiveIcyTitle(data.title);
            }
          }
        } catch {
          // Ignore ICY errors
        }
      };

      fetchIcy();
      const interval = setInterval(fetchIcy, 20000);
      return () => clearInterval(interval);
    } else {
      setLiveIcyTitle(null);
    }
  }, [currentItem, status]);

  const [isExpanded, setIsExpanded] = useState(false);
  const isExpandedRef = React.useRef(isExpanded);
  isExpandedRef.current = isExpanded;

  const handleSetExpanded = React.useCallback((expanded: boolean) => {
    if (expanded === isExpandedRef.current) return;
    setIsExpanded(expanded);
    if (expanded) {
      if (typeof window !== 'undefined' && window.history) {
        window.history.pushState(
          { ...window.history.state, overlay: 'player' },
          '',
          window.location.hash || '#discover'
        );
      }
    } else {
      if (typeof window !== 'undefined' && window.history && window.history.state?.overlay === 'player') {
        window.history.back();
      }
    }
  }, []);

  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (isExpandedRef.current && e.state?.overlay !== 'player') {
        setIsExpanded(false);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!currentItem) {
      setIsExpanded(false);
    }
  }, [currentItem]);

  // Download State Management for Podcast Episodes
  const [isDownloaded, setIsDownloaded] = useState(false);
  const [activeDownload, setActiveDownload] = useState<ActiveDownloadState | null>(null);

  const episodeId = currentItem?.type === 'podcast' ? currentItem.podcastEpisode?.id : null;

  const syncDownloadState = React.useCallback(async () => {
    if (!episodeId) {
      setIsDownloaded(false);
      setActiveDownload(null);
      return;
    }
    try {
      const downloaded = await isEpisodeDownloaded(episodeId);
      setIsDownloaded(downloaded);

      const activeMap = getActiveDownloadsMap();
      setActiveDownload(activeMap.get(episodeId) || null);
    } catch {
      // ignore
    }
  }, [episodeId]);

  useEffect(() => {
    syncDownloadState();

    const handleOfflineChange = () => syncDownloadState();
    const handleProgressChange = () => syncDownloadState();

    window.addEventListener('offlineEpisodesChanged', handleOfflineChange);
    window.addEventListener('downloadProgressChanged', handleProgressChange);

    return () => {
      window.removeEventListener('offlineEpisodesChanged', handleOfflineChange);
      window.removeEventListener('downloadProgressChanged', handleProgressChange);
    };
  }, [syncDownloadState]);

  useEffect(() => {
    if (isExpanded) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isExpanded]);

  if (!currentItem) {
    return (
      <div className="fixed bottom-14 md:bottom-0 inset-x-0 z-40 h-14 md:h-20 bg-white/95 dark:bg-[#121215]/95 backdrop-blur-lg border-t border-zinc-200 dark:border-zinc-800/80 px-4 sm:px-8 flex items-center justify-between gap-4 select-none transition-colors">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <Radio className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              Canlı Radyo & Podcast Çalar
            </h4>
            <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 truncate">
              Dinlemek istediğiniz radyo istasyonu veya podcast bölümüne dokunun
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenSleepTimer}
            className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200 dark:hover:bg-[#202024] text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Timer className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
            <span className="hidden sm:inline">Uyku Zamanlayıcı</span>
          </button>
        </div>
      </div>
    );
  }

  const handleDownloadToggle = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!currentItem?.podcastEpisode) return;
    const ep = currentItem.podcastEpisode;
    
    if (isDownloaded) {
      if (confirm(`"${ep.title}" bölümünü yerel hafızadan silmek istiyor musunuz?`)) {
        await deleteDownloadedEpisode(ep.id);
        await syncDownloadState();
      }
    } else {
      const ok = await downloadPodcastEpisode(ep);
      await syncDownloadState();
      if (!ok) {
        alert(`"${ep.title}" bölümü indirilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.`);
      }
    }
  };

  const isPodcast = currentItem.type === 'podcast';
  const radio = currentItem.radio || null;
  const podcastEpisode = currentItem.podcastEpisode || null;

  const title = isPodcast
    ? (podcastEpisode?.title || 'Podcast Bölümü')
    : (radio?.name || 'Radyo İstasyonu');

  const subtitle = liveIcyTitle 
    ? `🎵 ${liveIcyTitle}` 
    : (isPodcast 
        ? (podcastEpisode?.showTitle || podcastEpisode?.category || 'Podcast') 
        : (radio?.tags ? `Canlı • ${radio.tags}` : 'Canlı Akış'));

  const coverUrl = isPodcast 
    ? (podcastEpisode?.coverUrl || '') 
    : (radio?.favicon || '');

  const favoriteStationTarget: RadioStation | null = !isPodcast ? (radio || null) : null;

  const formatTime = (sec: number) => {
    if (isNaN(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleNextRate = () => {
    const rates = [0.8, 1, 1.2, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    audioEngine.setPlaybackRate(next);
  };

  const activeDuration = isPodcast
    ? (duration || localDuration || podcastEpisode?.durationSeconds || 0)
    : 0;

  const currentPos = isDragging ? dragTime : currentTime;
  const progressPercent = activeDuration > 0 ? Math.min(100, Math.max(0, (currentPos / activeDuration) * 100)) : 0;

  const handleSkip = (seconds: number) => {
    const nextTime = Math.max(0, Math.min(activeDuration, currentTime + seconds));
    audioEngine.seek(nextTime);
  };

  const handlePlaylistSelect = (playlistId: string, playlistName: string) => {
    const targetUuid = radio?.stationuuid || radio?.id || (podcastEpisode ? `podcast-${podcastEpisode.id}` : null);
    if (targetUuid && onAddToPlaylist) {
      onAddToPlaylist(playlistId, targetUuid);
      setPlaylistNotice(playlistName);
      setTimeout(() => setPlaylistNotice(null), 3000);
    }
  };

  const handleQuickCreateAndAdd = () => {
    if (!newPlaylistName.trim()) return;
    const targetUuid = radio?.stationuuid || radio?.id || (podcastEpisode ? `podcast-${podcastEpisode.id}` : null);
    const name = newPlaylistName.trim();
    if (onCreatePlaylist && targetUuid) {
      onCreatePlaylist(name, undefined, targetUuid);
      setNewPlaylistName('');
      setShowCreateInput(false);
      setPlaylistNotice(name);
      setTimeout(() => setPlaylistNotice(null), 3000);
    }
  };

  return (
    <>
      {/* Fixed Bottom Player Bar */}
      {!isExpanded && (
        <div className="fixed bottom-[calc(3.8rem+env(safe-area-inset-bottom))] md:bottom-0 inset-x-2 md:inset-x-0 z-40 md:h-20 bg-white/95 dark:bg-[#18181B]/95 md:bg-white md:dark:bg-[#121215] backdrop-blur-md border border-zinc-200 dark:border-zinc-800 md:border-t md:border-x-0 md:border-b-0 md:border-zinc-200 md:dark:border-zinc-800/80 rounded-2xl md:rounded-none shadow-2xl shrink-0 select-none transition-all duration-200 overflow-hidden">
          {/* Top Progress Bar for Podcasts */}
          {isPodcast && activeDuration > 0 && (
            <div className="w-full h-1 bg-zinc-200 dark:bg-zinc-800 relative">
              <div
                className="h-full bg-emerald-500 dark:bg-emerald-400 transition-all duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          <div className="px-4 sm:px-8 h-14 md:h-full flex items-center justify-between gap-4">
            {/* Left: Artwork with subtle ambient glow when playing, Title & Live Status */}
            <div
              onClick={() => handleSetExpanded(true)}
              className="flex items-center gap-3.5 min-w-0 flex-1 md:flex-initial md:w-80 cursor-pointer group py-0.5"
              title="Tam Ekran Çalara Geç"
            >
              <div className="relative shrink-0">
                {status === 'playing' && (
                  coverUrl && !imgError ? (
                    <div
                      className="absolute -inset-2 rounded-xl bg-cover bg-center opacity-25 blur-md pointer-events-none"
                      style={{ backgroundImage: `url(${coverUrl})` }}
                    />
                  ) : (
                    <div className="absolute -inset-1.5 rounded-xl bg-emerald-500/20 blur-md pointer-events-none" />
                  )
                )}
                {coverUrl && !imgError ? (
                  <img
                    src={coverUrl}
                    alt={title || ''}
                    onError={() => setImgError(true)}
                    className="relative w-10 h-10 md:w-12 md:h-12 rounded-xl object-cover bg-zinc-200 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 shadow-sm group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="relative w-10 h-10 md:w-12 md:h-12 rounded-xl bg-zinc-100 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-semibold text-xs tracking-wider">
                    {isPodcast ? <Mic className="w-4 h-4" strokeWidth={1.5} /> : <Radio className="w-4 h-4" strokeWidth={1.5} />}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="font-semibold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    {title}
                  </h4>
                  {!isPodcast && status === 'connecting' && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                      <RefreshCw className="w-2.5 h-2.5 animate-spin" strokeWidth={1.5} />
                      Bağlanıyor...
                    </span>
                  )}
                  {!isPodcast && status === 'buffering' && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 shrink-0">
                      Tamponlanıyor...
                    </span>
                  )}
                  {!isPodcast && status === 'playing' && (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Canlı
                    </span>
                  )}
                  {!isPodcast && status === 'error' && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-500/15 text-rose-500 shrink-0">
                      Hata
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  {status === 'error' ? 'Yayın başlatılamadı. Tekrar deneyin.' : subtitle}
                </p>
              </div>
            </div>

            {/* Center Controls */}
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <button
                className="hidden md:flex p-2 text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Karıştır"
              >
                <Shuffle className="w-4 h-4" strokeWidth={1.5} />
              </button>

              {onPrevious && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onPrevious();
                  }}
                  className="p-1.5 sm:p-2 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Önceki"
                >
                  <SkipBack className="w-4 h-4 sm:w-5 sm:h-5 fill-current" strokeWidth={1.5} />
                </button>
              )}

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayPause();
                }}
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-all shadow-md active:scale-95 cursor-pointer ${
                  status === 'error'
                    ? 'bg-rose-500 text-white hover:bg-rose-400 hover:scale-105'
                    : status === 'playing'
                    ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400 hover:scale-105'
                    : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:scale-105'
                }`}
                title={status === 'error' ? 'Tekrar Dene' : status === 'playing' ? 'Duraklat' : 'Oynat'}
              >
                {status === 'connecting' || status === 'buffering' ? (
                  <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                ) : status === 'playing' ? (
                  <Pause className="w-5 h-5 fill-current" strokeWidth={1.5} />
                ) : status === 'error' ? (
                  <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" strokeWidth={1.5} />
                )}
              </button>

              {status === 'error' && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayPause();
                  }}
                  className="hidden sm:flex px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-500 hover:bg-rose-500/25 text-[11px] font-semibold items-center gap-1 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3 h-3" strokeWidth={1.5} />
                  <span>Tekrar Dene</span>
                </button>
              )}

              {onNext && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onNext();
                  }}
                  className="p-1.5 sm:p-2 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Sonraki"
                >
                  <SkipForward className="w-4 h-4 sm:w-5 sm:h-5 fill-current" strokeWidth={1.5} />
                </button>
              )}

              {isPodcast ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSkip(-15);
                  }}
                  className="hidden md:flex p-2 text-zinc-500 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  title="15s Geri Sar"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                </button>
              ) : (
                <button
                  className="hidden md:flex p-2 text-zinc-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Tekrarla"
                >
                  <Repeat className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
            </div>

            {/* Right: Volume & Utility Buttons (Desktop) */}
            <div className="hidden md:flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  onClick={onToggleMute}
                  className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-rose-500" strokeWidth={1.5} />
                  ) : (
                    <Volume2 className="w-4 h-4" strokeWidth={1.5} />
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                  className="w-24 h-1 bg-zinc-200 dark:bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  title={`Ses: %${Math.round(volume * 100)}`}
                />
              </div>

              <button
                onClick={onOpenSleepTimer}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#18181B] hover:bg-zinc-200 dark:hover:bg-[#202024] text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white flex items-center gap-2 transition-all cursor-pointer"
                title="Uyku Zamanlayıcı"
              >
                <Timer className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
                <span>Uyku Zamanlayıcı</span>
              </button>

              {onOpenBigScreen && (
                <button
                  onClick={onOpenBigScreen}
                  className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#18181B] hover:bg-zinc-200 dark:hover:bg-[#202024] text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white flex items-center gap-2 transition-all cursor-pointer"
                  title="Büyük Ekran Modu"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
                  <span>Büyük Ekran</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FULL-SCREEN OVERLAY PLAYER */}
      {isExpanded &&
        createPortal(
          <div className="fixed inset-0 z-[9000] bg-[#FAFAFA] dark:bg-[#0E0E10] text-zinc-900 dark:text-zinc-50 flex flex-col justify-between px-5 sm:px-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto no-scrollbar w-screen h-screen min-h-[100dvh] max-h-[100dvh] select-none touch-none overscroll-none animate-in fade-in duration-200">
            {/* Top Bar Navigation */}
            <div className="flex items-center justify-between w-full max-w-lg mx-auto pt-1 shrink-0 gap-2 relative z-10">
              <button
                onClick={() => handleSetExpanded(false)}
                className="p-2.5 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white border border-zinc-300 dark:border-zinc-800 transition-all cursor-pointer active:scale-95 flex items-center gap-1 shrink-0"
                title="Çaları Daralt"
              >
                <ChevronDown className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
              </button>

              <div className="text-center truncate min-w-0">
                <span className="text-[11px] uppercase font-semibold tracking-widest text-emerald-600 dark:text-emerald-400 truncate inline-block">
                  {isPodcast ? 'Podcast Çalar' : 'Canlı Radyo'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleShare}
                  className="p-2.5 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 border border-zinc-300 dark:border-zinc-800 transition-all cursor-pointer relative"
                  title="Paylaş"
                >
                  <Share2 className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={1.5} />
                  {shareNotice && (
                    <span className="absolute -bottom-8 right-0 bg-emerald-500 text-zinc-950 text-[10px] font-semibold px-2.5 py-0.5 rounded-full shadow-lg whitespace-nowrap z-50">
                      Kopyalandı!
                    </span>
                  )}
                </button>
                <button
                  onClick={onOpenSleepTimer}
                  className={`p-2.5 rounded-full border transition-all cursor-pointer ${
                    sleepTimerSeconds !== null
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 font-mono'
                      : 'bg-zinc-200/80 dark:bg-[#18181B] border-zinc-300 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                  title="Uyku Zamanlayıcı"
                >
                  <Timer className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={1.5} />
                </button>
                <button
                  onClick={() => handleSetExpanded(false)}
                  className="p-2.5 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-rose-500/15 text-zinc-700 dark:text-zinc-300 hover:text-rose-500 border border-zinc-300 dark:border-zinc-800 transition-all cursor-pointer active:scale-95"
                  title="Kapat"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Center Content Section: Artwork + Title + Visualizer */}
            <div className="w-full max-w-md mx-auto my-auto py-3 flex flex-col items-center text-center space-y-4 flex-1 justify-center min-h-0 relative z-10">
              {/* Album Artwork Cover with Soft Low-Opacity Ambient Glow strictly behind the artwork */}
              <div className="relative shrink-0 flex items-center justify-center">
                {coverUrl && !imgError ? (
                  <div
                    className="absolute -inset-12 rounded-full bg-cover bg-center opacity-[0.14] dark:opacity-[0.16] blur-3xl pointer-events-none"
                    style={{ backgroundImage: `url(${coverUrl})` }}
                  />
                ) : (
                  <div className="absolute -inset-8 rounded-full bg-emerald-500/[0.08] blur-3xl pointer-events-none" />
                )}
                <div
                  onClick={() => {
                    if (isPodcast && currentItem?.podcastEpisode && onNavigateToPodcastShow) {
                      handleSetExpanded(false);
                      onNavigateToPodcastShow(currentItem.podcastEpisode);
                    }
                  }}
                  className={`relative w-32 h-32 xs:w-40 xs:h-40 sm:w-52 sm:h-52 md:w-60 md:h-60 max-h-[26vh] sm:max-h-[30vh] aspect-square rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#18181B] shrink-0 group ${
                    isPodcast ? 'cursor-pointer' : ''
                  }`}
                  title={isPodcast ? 'Podcast Kanalına Git' : undefined}
                >
                {coverUrl && !imgError ? (
                  <img
                    src={coverUrl}
                    alt={title || ''}
                    onError={() => setImgError(true)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full bg-zinc-100 dark:bg-[#18181B] flex items-center justify-center text-emerald-500">
                    {isPodcast ? <Mic className="w-12 h-12 sm:w-14 sm:h-14" strokeWidth={1.25} /> : <Radio className="w-12 h-12 sm:w-14 sm:h-14" strokeWidth={1.25} />}
                  </div>
                )}
                </div>
              </div>

              {/* Title & Subtitle */}
              <div className="space-y-1 w-full px-2 max-w-full flex flex-col items-center">
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-sm sm:text-base md:text-lg font-bold text-zinc-900 dark:text-zinc-50 text-center leading-snug line-clamp-2">
                    {title}
                  </h2>
                  {isPodcast && podcastEpisode && onToggleFavoriteEpisode ? (
                    <button
                      onClick={() => onToggleFavoriteEpisode(podcastEpisode)}
                      className="text-zinc-400 hover:text-rose-500 transition-colors p-1 shrink-0 active:scale-90 cursor-pointer"
                      title={isFavorite ? 'Favorilerden Çıkar' : 'Favori Bölümlere Ekle'}
                    >
                      <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} strokeWidth={1.5} />
                    </button>
                  ) : favoriteStationTarget && (
                    <button
                      onClick={() => onToggleFavorite(favoriteStationTarget)}
                      className="text-zinc-400 hover:text-rose-500 transition-colors p-1 shrink-0 active:scale-90 cursor-pointer"
                      title={isFavorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
                    >
                      <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} strokeWidth={1.5} />
                    </button>
                  )}
                </div>

                {isPodcast && currentItem?.podcastEpisode ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSetExpanded(false);
                      if (onNavigateToPodcastShow && currentItem?.podcastEpisode) {
                        onNavigateToPodcastShow(currentItem.podcastEpisode);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1 mt-1 rounded-lg bg-zinc-200/70 dark:bg-[#18181B] hover:bg-zinc-200 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-emerald-700 dark:text-emerald-400 text-xs sm:text-sm font-medium transition-all cursor-pointer active:scale-95 group/chan max-w-full"
                    title="Podcast Kanalına / Sayfasına Git"
                  >
                    <Mic className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.5} />
                    <span className="truncate max-w-[240px] sm:max-w-[320px]">{subtitle}</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover/chan:translate-x-0.5 transition-transform" strokeWidth={1.5} />
                  </button>
                ) : (
                  <p className="text-xs sm:text-sm font-medium text-emerald-600 dark:text-emerald-400 text-center truncate px-2">
                    {subtitle}
                  </p>
                )}
              </div>

              {/* Visualizer Wave */}
              <div className="w-full max-w-xs shrink-0 pt-0.5">
                <AudioVisualizer
                  status={status}
                  barCount={20}
                  colorTheme={themePalette}
                  className="w-full h-5 sm:h-6"
                />
              </div>
            </div>

            {/* Bottom Interactive Controls */}
            <div className="w-full max-w-lg mx-auto space-y-3 pb-1 shrink-0 relative z-10">
              {isPodcast && (
                <div className="space-y-1 px-1">
                  <div className="relative w-full group cursor-pointer py-1 flex items-center">
                    <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden relative">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <div
                      className="absolute w-3.5 h-3.5 sm:w-4 sm:h-4 bg-emerald-500 border-2 border-white dark:border-[#0E0E10] rounded-full shadow-lg pointer-events-none transform -translate-x-1/2 top-1/2 -translate-y-1/2 z-20"
                      style={{ left: `${progressPercent}%` }}
                    />
                    <input
                      type="range"
                      min="0"
                      max={activeDuration || 100}
                      step="0.5"
                      value={currentPos}
                      onMouseDown={() => setIsDragging(true)}
                      onTouchStart={() => setIsDragging(true)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setDragTime(val);
                        audioEngine.seek(val);
                      }}
                      onMouseUp={(e) => {
                        const val = parseFloat((e.target as HTMLInputElement).value);
                        audioEngine.seek(val);
                        setTimeout(() => {
                          setIsDragging(false);
                          setDragTime(0);
                        }, 150);
                      }}
                      onTouchEnd={(e) => {
                        const val = parseFloat((e.target as HTMLInputElement).value);
                        audioEngine.seek(val);
                        setTimeout(() => {
                          setIsDragging(false);
                          setDragTime(0);
                        }, 150);
                      }}
                      className="absolute inset-0 w-full h-full opacity-0 z-30 cursor-pointer"
                    />
                  </div>

                  <div className="flex justify-between items-center text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 font-medium px-0.5">
                    <span>{formatTime(currentPos)}</span>
                    <span>{formatTime(activeDuration)}</span>
                  </div>
                </div>
              )}

              {isPodcast && (
                <div className="flex items-center justify-center gap-3 py-1">
                  <button
                    onClick={handleNextRate}
                    className="px-3.5 py-1.5 rounded-xl bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-emerald-700 dark:text-emerald-400 text-xs font-semibold font-mono tabular-nums transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                    title="Oynatma Hızı"
                  >
                    <Zap className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>{playbackRate}x Hız</span>
                  </button>

                  <button
                    onClick={handleDownloadToggle}
                    className={`px-3.5 py-1.5 rounded-xl border transition-all active:scale-95 cursor-pointer flex items-center gap-1.5 text-xs font-medium ${
                      isDownloaded
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                        : activeDownload
                        ? 'bg-zinc-200 dark:bg-[#18181B] border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                        : 'bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border-zinc-300 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                    title={
                      activeDownload
                        ? `İndiriliyor: %${activeDownload.progressPct.toFixed(0)}`
                        : isDownloaded
                        ? 'Cihazda İndirilmiş (Silmek İçin Tıkla)'
                        : 'Çevrimdışı Dinlemek İçin İndir'
                    }
                  >
                    {activeDownload ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" strokeWidth={1.5} />
                        <span>%{activeDownload.progressPct.toFixed(0)}</span>
                      </>
                    ) : isDownloaded ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
                        <span>İndirildi</span>
                      </>
                    ) : (
                      <>
                        <DownloadCloud className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>İndir</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* 5-SLOT SYMMETRICAL CONTROL ROW */}
              <div className="grid grid-cols-5 items-center justify-items-center w-full gap-1 sm:gap-2 px-1">
                <div className="flex items-center justify-center">
                  {isPodcast ? (
                    onPrevious ? (
                      <button
                        onClick={onPrevious}
                        className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all active:scale-90 cursor-pointer flex items-center justify-center"
                        title="Önceki Bölüm"
                      >
                        <SkipBack className="w-4 h-4 sm:w-5 sm:h-5 fill-current" strokeWidth={1.5} />
                      </button>
                    ) : (
                      <div className="w-10 h-10 sm:w-12 sm:h-12" />
                    )
                  ) : (
                    <button
                      onClick={onStop}
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] border border-zinc-300 dark:border-zinc-800 hover:bg-zinc-300 dark:hover:bg-[#202024] text-zinc-700 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-all active:scale-95 cursor-pointer flex items-center justify-center"
                      title="Durdur"
                    >
                      <Square className="w-4 h-4 sm:w-5 sm:h-5 fill-current" strokeWidth={1.5} />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-center">
                  {isPodcast ? (
                    <button
                      onClick={() => handleSkip(-15)}
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all active:scale-90 cursor-pointer flex items-center justify-center"
                      title="15 saniye geri sar"
                    >
                      <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={1.5} />
                    </button>
                  ) : onPrevious ? (
                    <button
                      onClick={onPrevious}
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all active:scale-90 cursor-pointer flex items-center justify-center"
                      title="Önceki Radyo"
                    >
                      <SkipBack className="w-4 h-4 sm:w-5 sm:h-5 fill-current" strokeWidth={1.5} />
                    </button>
                  ) : (
                    <div className="w-10 h-10 sm:w-12 sm:h-12" />
                  )}
                </div>

                <div className="flex items-center justify-center">
                  <button
                    onClick={onPlayPause}
                    className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-all shadow-xl active:scale-90 cursor-pointer ${
                      status === 'playing'
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 scale-105'
                        : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white'
                    }`}
                    title={status === 'playing' ? 'Duraklat' : 'Oynat'}
                  >
                    {status === 'connecting' || status === 'buffering' ? (
                      <RefreshCw className="w-6 h-6 sm:w-7 sm:h-7 animate-spin" strokeWidth={1.5} />
                    ) : status === 'playing' ? (
                      <Pause className="w-6 h-6 sm:w-7 sm:h-7 fill-current" strokeWidth={1.5} />
                    ) : (
                      <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" strokeWidth={1.5} />
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-center">
                  {isPodcast ? (
                    <button
                      onClick={() => handleSkip(30)}
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all active:scale-90 cursor-pointer flex items-center justify-center"
                      title="30 saniye ileri sar"
                    >
                      <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={1.5} />
                    </button>
                  ) : onNext ? (
                    <button
                      onClick={onNext}
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all active:scale-90 cursor-pointer flex items-center justify-center"
                      title="Sonraki Radyo"
                    >
                      <SkipForward className="w-4 h-4 sm:w-5 sm:h-5 fill-current" strokeWidth={1.5} />
                    </button>
                  ) : (
                    <div className="w-10 h-10 sm:w-12 sm:h-12" />
                  )}
                </div>

                <div className="flex items-center justify-center">
                  {isPodcast ? (
                    onNext ? (
                      <button
                        onClick={onNext}
                        className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] hover:bg-zinc-300 dark:hover:bg-[#202024] border border-zinc-300 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-all active:scale-90 cursor-pointer flex items-center justify-center"
                        title="Sonraki Bölüm"
                      >
                        <SkipForward className="w-4 h-4 sm:w-5 sm:h-5 fill-current" strokeWidth={1.5} />
                      </button>
                    ) : (
                      <div className="w-10 h-10 sm:w-12 sm:h-12" />
                    )
                  ) : favoriteStationTarget ? (
                    <button
                      onClick={() => onToggleFavorite(favoriteStationTarget)}
                      className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-zinc-200/80 dark:bg-[#18181B] border border-zinc-300 dark:border-zinc-800 hover:bg-zinc-300 dark:hover:bg-[#202024] text-zinc-700 dark:text-zinc-300 hover:text-rose-500 transition-all active:scale-95 cursor-pointer flex items-center justify-center"
                      title={isFavorite ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
                    >
                      <Heart className={`w-4 h-4 sm:w-5 sm:h-5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} strokeWidth={1.5} />
                    </button>
                  ) : (
                    <div className="w-10 h-10 sm:w-12 sm:h-12" />
                  )}
                </div>
              </div>

              {/* Volume Control Bar */}
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  onClick={onToggleMute}
                  className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors p-1.5 cursor-pointer"
                  title={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500" strokeWidth={1.5} />
                  ) : (
                    <Volume2 className="w-4 h-4 sm:w-5 sm:h-5 text-zinc-700 dark:text-zinc-300" strokeWidth={1.5} />
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                  className="w-28 xs:w-36 sm:w-48 accent-emerald-500 cursor-pointer h-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800"
                />
              </div>
            </div>
          </div>,
        document.body
      )}
    </>
  );
});



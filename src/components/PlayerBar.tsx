import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Heart,
  Maximize2,
  ChevronDown,
  MoreHorizontal,
  Moon,
  MonitorPlay,
  RotateCcw,
  RotateCw,
  Loader2,
  X,
  Mic,
  Radio,
} from 'lucide-react';
import { PlayableItem, Playlist, ReconnectState, ThemePalette, PodcastShow } from '../types';
import { PlaybackStatus, audioEngine } from '../services/audioEngine';
import { getPodcastProgressEntry } from '../services/storage';
import {
  computePodcastProgress,
  formatTimeMMSS,
  getStationMonogram,
  cleanStationMeta,
} from '../utils/formatters';

interface PlayerBarProps {
  currentItem: PlayableItem | null;
  status: PlaybackStatus;
  retryCount: number;
  volume: number;
  isMuted: boolean;
  onPlayPause: () => void;
  onStop: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  isFavorite: boolean;
  onToggleFavorite: (station: any) => void;
  onToggleFavoriteEpisode?: (ep: any) => void;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, stationUuid: string) => void;
  onCreatePlaylist: (name: string, description?: string, initialStationUuid?: string) => void;
  sleepTimerSeconds: number | null;
  onOpenSleepTimer: () => void;
  lowDataMode: boolean;
  themePalette: ThemePalette;
  onNavigateToDiscover: () => void;
  onNavigateToPodcastShow?: (show: PodcastShow | any) => void;
  onOpenBigScreen?: () => void;
  reconnectState?: ReconnectState;
  autoplayBlocked?: boolean;
  activeQueueLabel?: string;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2];

export const PlayerBar: React.FC<PlayerBarProps> = ({
  currentItem,
  status,
  volume,
  isMuted,
  onPlayPause,
  onNext,
  onPrevious,
  onVolumeChange,
  onToggleMute,
  isFavorite,
  onToggleFavorite,
  onToggleFavoriteEpisode,
  sleepTimerSeconds,
  onOpenSleepTimer,
  onNavigateToPodcastShow,
  onOpenBigScreen,
  reconnectState,
  autoplayBlocked = false,
  activeQueueLabel,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(() => audioEngine.getPlaybackRate());
  const moreRef = useRef<HTMLDivElement>(null);
  const expandBtnRef = useRef<HTMLButtonElement>(null);
  const collapseBtnRef = useRef<HTMLButtonElement>(null);

  const isPodcast = currentItem?.type === 'podcast' && Boolean(currentItem.podcastEpisode);
  const isAudiobook = currentItem?.type === 'audiobook' && Boolean(currentItem.audiobookTrack);
  const isOnDemand = isPodcast || isAudiobook;
  const isRadio = currentItem?.type === 'radio' && Boolean(currentItem.radio);

  const episode = isPodcast ? currentItem?.podcastEpisode : undefined;
  const radio = isRadio ? currentItem?.radio : undefined;

  const title = isPodcast
    ? episode?.title || ''
    : isAudiobook
    ? currentItem?.audiobookTrack?.track.title || ''
    : radio?.name || '';

  const subtitle = isPodcast
    ? episode?.showTitle || 'Podcast'
    : isAudiobook
    ? currentItem?.audiobookTrack?.book.authors || ''
    : radio
    ? cleanStationMeta(radio).metaLine || radio.country || ''
    : '';

  const coverUrl = isPodcast
    ? episode?.coverUrl
    : isAudiobook
    ? currentItem?.audiobookTrack?.book.cover
    : radio?.favicon;

  useEffect(() => {
    setImgError(false);
  }, [coverUrl]);

  // Subscribe to time & verified finite duration updates for on-demand media
  useEffect(() => {
    if (!isOnDemand) {
      setCurrentTime(0);
      setMediaDuration(0);
      setPlaybackRate(1);
      return;
    }
    setPlaybackRate(audioEngine.getPlaybackRate());
    if (episode) {
      const entry = getPodcastProgressEntry(episode.id);
      if (entry) {
        setCurrentTime(entry.timeSeconds || 0);
        if (entry.durationSeconds && entry.durationSeconds > 0) {
          setMediaDuration(entry.durationSeconds);
        } else {
          setMediaDuration(episode.durationSeconds || 0);
        }
      } else {
        setCurrentTime(0);
        setMediaDuration(episode.durationSeconds || 0);
      }
    }
    const unsub = audioEngine.subscribeTimeUpdate((curr, dur) => {
      setCurrentTime(curr);
      if (Number.isFinite(dur) && dur > 0) {
        setMediaDuration(dur);
      }
    });
    return unsub;
  }, [isOnDemand, episode?.id, episode?.durationSeconds]);

  // Close overflow menu on outside click / Escape
  useEffect(() => {
    if (!moreOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [moreOpen]);

  // Expanded player modal focus + Esc handling
  useEffect(() => {
    if (!isExpanded) return;
    const t = setTimeout(() => collapseBtnRef.current?.focus(), 20);
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsExpanded(false);
        expandBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onEsc);
    };
  }, [isExpanded]);

  // Do NOT show a large empty player bar on first visit!
  if (!currentItem) {
    return null;
  }

  const isPlaying = status === 'playing';
  const isConnecting = status === 'connecting' || status === 'buffering';
  const isError = status === 'error';

  const statusLabel = isPlaying
    ? isRadio ? 'Yayında' : 'Oynatılıyor'
    : autoplayBlocked
    ? 'Devam etmek için dokunun'
    : reconnectState?.waitingForOnline
    ? 'Çevrimdışı — bağlantı bekleniyor'
    : isConnecting
    ? reconnectState?.isReconnecting && reconnectState.attempt > 0
      ? `Yeniden bağlanıyor (${reconnectState.attempt}/${reconnectState.maxAttempts})`
      : 'Bağlanıyor…'
    : isError
    ? 'Bağlantı kurulamadı'
    : status === 'ended'
    ? isRadio ? 'Bağlantı kesildi' : 'Bölüm bitti'
    : 'Duraklatıldı';

  const primaryActionLabel = isPlaying
    ? 'Duraklat'
    : isConnecting
    ? 'Bağlantıyı iptal et'
    : isError
    ? 'Tekrar dene'
    : autoplayBlocked
    ? 'Son radyoyu aç'
    : 'Oynat';

  const progress = computePodcastProgress({
    savedSeconds: currentTime,
    mediaDurationSeconds: mediaDuration,
    episodeDurationSeconds: episode?.durationSeconds || 0,
    completed: status === 'ended',
  });

  const handleSpeedChange = (nextRate: number) => {
    audioEngine.setPlaybackRate(nextRate);
    setPlaybackRate(nextRate);
  };

  const handleFavClick = () => {
    if (isPodcast && episode && onToggleFavoriteEpisode) {
      onToggleFavoriteEpisode(episode);
    } else if (radio) {
      onToggleFavorite(radio);
    }
  };

  const renderArtwork = (sizeClass: string, iconClass: string) => (
    <div
      className={`${sizeClass} rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] shrink-0 overflow-hidden flex items-center justify-center`}
    >
      {coverUrl && !imgError ? (
        <img
          src={coverUrl}
          alt=""
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : isPodcast ? (
        <Mic className={`${iconClass} text-[var(--text-muted)]`} strokeWidth={1.5} />
      ) : radio?.name ? (
        <span className="text-[13px] font-bold text-[var(--text-secondary)]">
          {getStationMonogram(radio.name)}
        </span>
      ) : (
        <Radio className={`${iconClass} text-[var(--text-muted)]`} strokeWidth={1.5} />
      )}
    </div>
  );

  const renderPlayButton = (sizeClass = 'w-10 h-10') => (
    <button
      type="button"
      onClick={onPlayPause}
      aria-label={primaryActionLabel}
      title={primaryActionLabel}
      className={`${sizeClass} rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
        isError
          ? 'bg-red-600 text-white hover:bg-red-700'
          : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)]'
      }`}
    >
      {isPlaying ? (
        <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} />
      ) : isConnecting ? (
        <span className="relative flex items-center justify-center">
          <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
        </span>
      ) : isError ? (
        <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
      ) : (
        <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
      )}
    </button>
  );

  return (
    <>
      {/* Sticky Bottom Player Bar (positioned above mobile nav on mobile, bottom edge on desktop) */}
      <div
        role="region"
        aria-label="Şimdi çalan oynatıcı"
        className="fixed bottom-16 md:bottom-0 left-0 right-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] safe-pb"
      >
        {/* Podcast thin progress line on top edge of mini player */}
        {isOnDemand && progress.isValidDuration && progress.pct !== null && (
          <div className="h-[2px] w-full bg-[var(--border-subtle)]">
            <div
              className="h-full bg-[var(--accent)] transition-all"
              style={{ width: `${progress.pct}%` }}
            />
          </div>
        )}

        <div className="h-[68px] md:h-[76px] px-3 sm:px-5 md:px-6 flex items-center justify-between gap-3 md:gap-6">
          {/* Left: Track Info */}
          <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-[290px]">
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              aria-label="Çaları genişlet"
              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded-md"
            >
              {renderArtwork('w-11 h-11', 'w-5 h-5')}
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                  {title}
                </div>
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] truncate">
                  <span
                    className={`font-medium shrink-0 ${
                      isError
                        ? 'text-red-600 dark:text-red-400'
                        : isPlaying
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {statusLabel}
                  </span>
                  {subtitle && (
                    <>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="truncate">{subtitle}</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          </div>

          {/* Center: Transport Controls (+ Podcast timeline on desktop) */}
          <div className="flex items-center md:flex-col justify-center gap-1.5 md:flex-1 max-w-xl">
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={onPrevious}
                aria-label="Önceki"
                className="hidden sm:flex w-9 h-9 rounded-lg items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <SkipBack className="w-4 h-4" strokeWidth={1.5} />
              </button>

              {isOnDemand && (
                <button
                  type="button"
                  onClick={() => audioEngine.seekRelative(-15)}
                  aria-label="15 saniye geri sar"
                  className="hidden md:flex w-9 h-9 rounded-lg items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
                  title="-15 sn"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}

              {renderPlayButton('w-10 h-10')}

              {isConnecting && (
                <button
                  type="button"
                  onClick={onPlayPause}
                  aria-label="Bağlantıyı iptal et"
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 h-9 rounded-lg border border-[var(--border-subtle)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>İptal</span>
                </button>
              )}

              {isOnDemand && (
                <button
                  type="button"
                  onClick={() => audioEngine.seekRelative(30)}
                  aria-label="30 saniye ileri sar"
                  className="hidden md:flex w-9 h-9 rounded-lg items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
                  title="+30 sn"
                >
                  <RotateCw className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}

              <button
                type="button"
                onClick={onNext}
                aria-label="Sonraki"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <SkipForward className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {isOnDemand && (
              <div className="hidden md:flex items-center gap-2.5 w-full max-w-md">
                <span className="text-[12px] text-[var(--text-muted)] tnum w-11 text-right shrink-0">
                  {formatTimeMMSS(progress.savedSeconds)}
                </span>
                <input
                  type="range"
                  min="0"
                  max={progress.durationSeconds > 0 ? progress.durationSeconds : 100}
                  step="1"
                  value={progress.durationSeconds > 0 ? Math.min(progress.savedSeconds, progress.durationSeconds) : 0}
                  disabled={!progress.isValidDuration}
                  onChange={(e) => audioEngine.seek(Number(e.target.value))}
                  aria-label="Bölüm konumu"
                  className="matte-slider flex-1"
                />
                <span className="text-[12px] text-[var(--text-muted)] tnum w-11 shrink-0">
                  {progress.isValidDuration ? formatTimeMMSS(progress.durationSeconds) : '—'}
                </span>
              </div>
            )}
          </div>

          {/* Right: Favorite, Volume, Visible Expand Button, Overflow Menu (Sunum modu inside!) */}
          <div className="flex items-center justify-end gap-1.5 md:w-[300px] shrink-0">
            {(isRadio || isPodcast) && (
              <button
                type="button"
                onClick={handleFavClick}
                aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                aria-pressed={isFavorite}
                className={`hidden sm:flex w-9 h-9 rounded-lg items-center justify-center transition-colors cursor-pointer ${
                  isFavorite
                    ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} strokeWidth={1.5} />
              </button>
            )}

            <div className="hidden lg:flex items-center gap-2 w-28 mx-1">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted ? 'Sesi aç' : 'Sesi kapat'}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" strokeWidth={1.5} />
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
                aria-label="Ses düzeyi"
                className="matte-slider w-full"
              />
            </div>

            <button
              ref={expandBtnRef}
              type="button"
              onClick={() => setIsExpanded(true)}
              aria-label="Çaları genişlet"
              title="Çaları genişlet"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] hover:bg-[var(--bg-surface-elevated)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden xl:inline">Çaları genişlet</span>
            </button>

            <div ref={moreRef} className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                aria-label="Daha fazla seçenek"
                aria-expanded={moreOpen}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" strokeWidth={1.5} />
              </button>
              {moreOpen && (
                <div
                  role="menu"
                  className="absolute right-0 bottom-11 w-52 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 z-50"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      onOpenSleepTimer();
                    }}
                    className="w-full px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Moon className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                    <span>
                      Uyku zamanlayıcısı
                      {sleepTimerSeconds ? ` (${Math.ceil(sleepTimerSeconds / 60)} dk)` : ''}
                    </span>
                  </button>
                  {onOpenBigScreen && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMoreOpen(false);
                        onOpenBigScreen();
                      }}
                      className="w-full px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] flex items-center gap-2.5 cursor-pointer"
                    >
                      <MonitorPlay className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                      <span>Araç modu</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMoreOpen(false);
                      setIsExpanded(true);
                    }}
                    className="w-full px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Maximize2 className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                    <span>Çaları genişlet</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Primary Expanded Player (full-screen on mobile, clean focused modal on desktop) */}
      {isExpanded && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Genişletilmiş oynatıcı"
          className="fixed inset-0 z-50 bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col safe-pt safe-pb"
        >
          <div className="h-16 px-4 sm:px-8 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
            <button
              ref={collapseBtnRef}
              type="button"
              onClick={() => {
                setIsExpanded(false);
                expandBtnRef.current?.focus();
              }}
              aria-label="Oynatıcıyı küçült"
              className="w-10 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-5 h-5" strokeWidth={1.5} />
            </button>
            <div className="text-[13px] font-medium text-[var(--text-secondary)] truncate px-3">
              {activeQueueLabel || (isRadio ? 'Canlı radyo' : 'Podcast bölümü')}
            </div>
            <button
              type="button"
              onClick={() => onOpenSleepTimer()}
              aria-label="Uyku zamanlayıcısı"
              className="w-10 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] flex items-center justify-center cursor-pointer"
            >
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-6 py-8">
            <div className="w-full max-w-md flex flex-col items-center text-center space-y-6">
              {renderArtwork('w-52 h-52 sm:w-64 sm:h-64 rounded-xl', 'w-16 h-16')}

              <div className="space-y-2 w-full">
                <div className="text-[13px] font-medium text-[var(--accent)]">
                  {statusLabel}
                </div>
                <h2 className="text-[22px] sm:text-[26px] font-bold tracking-tight leading-snug">
                  {title}
                </h2>
                {isPodcast && episode && onNavigateToPodcastShow ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsExpanded(false);
                      onNavigateToPodcastShow({
                        id: episode.showId,
                        title: episode.showTitle,
                        publisher: episode.showTitle,
                        coverUrl: episode.coverUrl,
                        category: episode.category,
                        description: '',
                        episodes: [],
                      });
                    }}
                    className="text-[14px] text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {subtitle}
                  </button>
                ) : (
                  subtitle && (
                    <p className="text-[14px] text-[var(--text-secondary)]">{subtitle}</p>
                  )
                )}
              </div>

              {/* On-demand Timeline, Seek, and Speed (hidden on live radio!) */}
              {isOnDemand && (
                <div className="w-full space-y-2 pt-2">
                  <input
                    type="range"
                    min="0"
                    max={progress.durationSeconds > 0 ? progress.durationSeconds : 100}
                    step="1"
                    value={progress.durationSeconds > 0 ? Math.min(progress.savedSeconds, progress.durationSeconds) : 0}
                    disabled={!progress.isValidDuration}
                    onChange={(e) => audioEngine.seek(Number(e.target.value))}
                    aria-label="Bölüm konumu"
                    className="matte-slider w-full"
                  />
                  <div className="flex items-center justify-between text-[13px] text-[var(--text-secondary)] tnum">
                    <span>{formatTimeMMSS(progress.savedSeconds)}</span>
                    {progress.isValidDuration && progress.pct !== null && (
                      <span>%{progress.pct} · {formatTimeMMSS(progress.remainingSeconds)} kalan</span>
                    )}
                    <span>{progress.isValidDuration ? formatTimeMMSS(progress.durationSeconds) : '—'}</span>
                  </div>
                </div>
              )}

              {/* Main Transport */}
              <div className="flex items-center justify-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onPrevious}
                  aria-label="Önceki"
                  className="w-11 h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center cursor-pointer"
                >
                  <SkipBack className="w-5 h-5" strokeWidth={1.5} />
                </button>

                {isOnDemand && (
                  <button
                    type="button"
                    onClick={() => audioEngine.seekRelative(-15)}
                    aria-label="15 saniye geri sar"
                    className="w-11 h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[12px] font-semibold cursor-pointer"
                  >
                    -15
                  </button>
                )}

                {renderPlayButton('w-14 h-14')}

                {isOnDemand && (
                  <button
                    type="button"
                    onClick={() => audioEngine.seekRelative(30)}
                    aria-label="30 saniye ileri sar"
                    className="w-11 h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center text-[12px] font-semibold cursor-pointer"
                  >
                    +30
                  </button>
                )}

                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Sonraki"
                  className="w-11 h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </div>

              {/* Podcast Speed Selector */}
              {isOnDemand && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => handleSpeedChange(rate)}
                      className={`px-3 h-9 rounded-lg border text-[13px] font-medium tnum cursor-pointer ${
                        Math.abs(playbackRate - rate) < 0.01
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)] font-semibold'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}

              {/* Bottom Controls: Volume & Favorite */}
              <div className="w-full pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 flex-1">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    aria-label={isMuted ? 'Sesi aç' : 'Sesi kapat'}
                    className="w-10 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center cursor-pointer"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" strokeWidth={1.5} />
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
                    aria-label="Ses düzeyi"
                    className="matte-slider flex-1"
                  />
                </div>

                {(isRadio || isPodcast) && (
                  <button
                    type="button"
                    onClick={handleFavClick}
                    aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                    aria-pressed={isFavorite}
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center cursor-pointer ${
                      isFavorite
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} strokeWidth={1.5} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

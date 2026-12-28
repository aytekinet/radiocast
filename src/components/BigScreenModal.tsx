import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Heart,
  Volume2,
  VolumeX,
  Radio,
  Mic,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { PlayableItem, ReconnectState, ThemePalette } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { getStationMonogram } from '../utils/formatters';

interface BigScreenModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentItem: PlayableItem | null;
  status: PlaybackStatus;
  volume: number;
  isMuted: boolean;
  onPlayPause: () => void;
  onNext?: () => void;
  onPrevious?: () => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  reconnectState?: ReconnectState;
  themePalette?: ThemePalette;
  clock24h?: boolean;
}

export const BigScreenModal: React.FC<BigScreenModalProps> = ({
  isOpen,
  onClose,
  currentItem,
  status,
  volume,
  isMuted,
  onPlayPause,
  onNext,
  onPrevious,
  isFavorite = false,
  onToggleFavorite,
  onVolumeChange,
  onToggleMute,
  reconnectState,
  clock24h = true,
}) => {
  const [timeStr, setTimeStr] = useState('');
  const [imgError, setImgError] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const coverUrl =
    currentItem?.type === 'podcast'
      ? currentItem.podcastEpisode?.coverUrl
      : currentItem?.type === 'audiobook'
      ? currentItem.audiobookTrack?.book.cover
      : currentItem?.radio?.favicon;

  const title =
    currentItem?.type === 'podcast'
      ? currentItem.podcastEpisode?.title
      : currentItem?.type === 'audiobook'
      ? currentItem.audiobookTrack?.track.title
      : currentItem?.radio?.name || 'Yayın seçilmedi';

  const subtitle =
    currentItem?.type === 'podcast'
      ? currentItem.podcastEpisode?.showTitle
      : currentItem?.type === 'audiobook'
      ? currentItem.audiobookTrack?.book.authors
      : currentItem?.radio?.country || '';

  useEffect(() => {
    setImgError(false);
  }, [coverUrl]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => closeBtnRef.current?.focus(), 20);

    const updateClock = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: !clock24h,
        })
      );
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      clearTimeout(t);
      clearInterval(interval);
      window.removeEventListener('keydown', handleKey);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose, clock24h]);

  if (!isOpen) return null;

  const isPlaying = status === 'playing';
  const isConnecting = status === 'connecting' || status === 'buffering';
  const isError = status === 'error';

  const statusText = isPlaying
    ? currentItem?.type === 'radio'
      ? 'Yayında'
      : 'Oynatılıyor'
    : reconnectState?.waitingForOnline
    ? 'Çevrimdışı — bağlantı bekleniyor'
    : isConnecting
    ? reconnectState?.isReconnecting && reconnectState.attempt > 0
      ? `Yeniden bağlanıyor (${reconnectState.attempt}/${reconnectState.maxAttempts})`
      : 'Bağlanıyor…'
    : isError
    ? 'Bağlantı kurulamadı'
    : 'Duraklatıldı';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Araç modu"
      className="fixed inset-0 z-50 bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col items-center justify-between p-5 sm:p-8 safe-pt safe-pb"
    >
      {/* Top Bar: Mode title, Clock, Close */}
      <div className="w-full max-w-3xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-[14px] font-semibold text-[var(--text-secondary)]">
            Araç modu
          </span>
          <span className="text-[15px] font-semibold text-[var(--text-muted)] tnum">
            {timeStr}
          </span>
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Araç modunu kapat"
          className="h-12 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] flex items-center gap-2 text-[14px] font-medium cursor-pointer shrink-0"
        >
          <X className="w-5 h-5" strokeWidth={1.5} />
          <span>Kapat</span>
        </button>
      </div>

      {/* Center: High-contrast Station/Episode Identity */}
      <div className="flex flex-col items-center text-center max-w-2xl w-full space-y-5 my-auto py-4">
        <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex items-center justify-center shrink-0">
          {coverUrl && !imgError ? (
            <img
              src={coverUrl}
              alt=""
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : currentItem?.type === 'podcast' ? (
            <Mic className="w-12 h-12 text-[var(--text-muted)]" strokeWidth={1.5} />
          ) : currentItem?.radio?.name ? (
            <span className="text-[36px] font-bold text-[var(--text-secondary)]">
              {getStationMonogram(currentItem.radio.name)}
            </span>
          ) : (
            <Radio className="w-12 h-12 text-[var(--text-muted)]" strokeWidth={1.5} />
          )}
        </div>

        <div className="space-y-2 w-full px-2">
          <h2 className="text-[28px] sm:text-[40px] font-bold tracking-tight leading-tight line-clamp-2">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[16px] sm:text-[18px] text-[var(--text-secondary)] truncate">
              {subtitle}
            </p>
          )}
          <p
            className={`text-[15px] font-semibold pt-1 ${
              isError ? 'text-red-600 dark:text-red-400' : 'text-[var(--accent)]'
            }`}
          >
            {statusText}
          </p>
        </div>
      </div>

      {/* Bottom: Wide Fixed Driving Controls (no typing, no settings while driving) */}
      <div className="w-full max-w-2xl space-y-4">
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={onPrevious}
            disabled={!onPrevious}
            aria-label="Önceki istasyon"
            className="h-20 sm:h-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] disabled:opacity-40 flex flex-col items-center justify-center gap-1.5 cursor-pointer"
          >
            <SkipBack className="w-7 h-7" strokeWidth={1.5} />
            <span className="text-[13px] font-semibold">Önceki</span>
          </button>

          <button
            type="button"
            onClick={onPlayPause}
            aria-label={
              isPlaying
                ? 'Duraklat'
                : isConnecting
                ? 'Bağlantıyı iptal et'
                : isError
                ? 'Tekrar dene'
                : 'Oynat'
            }
            className={`h-20 sm:h-24 rounded-xl font-bold text-[15px] flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
              isError
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="w-8 h-8 fill-current" strokeWidth={1.5} />
                <span>Duraklat</span>
              </>
            ) : isConnecting ? (
              <>
                <Loader2 className="w-8 h-8 animate-spin" strokeWidth={1.5} />
                <span>İptal</span>
              </>
            ) : isError ? (
              <>
                <RotateCcw className="w-7 h-7" strokeWidth={1.5} />
                <span>Tekrar dene</span>
              </>
            ) : (
              <>
                <Play className="w-8 h-8 fill-current ml-0.5" strokeWidth={1.5} />
                <span>Oynat</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!onNext}
            aria-label="Sonraki istasyon"
            className="h-20 sm:h-24 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] disabled:opacity-40 flex flex-col items-center justify-center gap-1.5 cursor-pointer"
          >
            <SkipForward className="w-7 h-7" strokeWidth={1.5} />
            <span className="text-[13px] font-semibold">Sonraki</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
          {onToggleFavorite && currentItem ? (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              aria-pressed={isFavorite}
              className={`h-12 px-4 rounded-lg border text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0 ${
                isFavorite
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} strokeWidth={1.5} />
              <span>{isFavorite ? 'Favoride' : 'Favori'}</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-3 flex-1 max-w-[260px]">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Sesi aç' : 'Sesi kapat'}
              className="w-12 h-12 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center cursor-pointer shrink-0"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-5 h-5" strokeWidth={1.5} />
              ) : (
                <Volume2 className="w-5 h-5" strokeWidth={1.5} />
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
        </div>
      </div>
    </div>
  );
};

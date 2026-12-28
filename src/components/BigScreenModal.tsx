import React, { useState, useEffect, useRef } from 'react';
import { X, Play, Pause, Volume2, VolumeX, Radio, Mic, Loader2 } from 'lucide-react';
import { PlayableItem, ThemePalette } from '../types';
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
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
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
  onVolumeChange,
  onToggleMute,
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sunum modu"
      className="fixed inset-0 z-50 bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col items-center justify-between p-6 sm:p-10"
    >
      <div className="w-full max-w-4xl flex items-center justify-between">
        <span className="text-[13px] font-medium text-[var(--text-muted)]">
          Sunum modu
        </span>
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Sunum modunu kapat"
          className="w-11 h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex flex-col items-center text-center max-w-xl w-full space-y-6 my-auto">
        <div className="text-[48px] sm:text-[64px] font-bold tracking-tight tnum leading-none text-[var(--text-primary)]">
          {timeStr}
        </div>

        <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex items-center justify-center">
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

        <div className="space-y-1.5">
          <h2 className="text-[24px] sm:text-[32px] font-bold tracking-tight leading-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-[15px] text-[var(--text-secondary)]">{subtitle}</p>
          )}
          <p className="text-[13px] font-medium text-[var(--accent)] pt-1">
            {isPlaying
              ? currentItem?.type === 'radio' ? 'Yayında' : 'Oynatılıyor'
              : isConnecting
              ? 'Bağlanıyor…'
              : status === 'error'
              ? 'Bağlantı hatası'
              : 'Duraklatıldı'}
          </p>
        </div>
      </div>

      <div className="w-full max-w-md flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-6">
        <button
          type="button"
          onClick={onPlayPause}
          aria-label={isPlaying ? 'Duraklat' : isConnecting ? 'Bağlantıyı iptal et' : 'Oynat'}
          className="h-12 px-6 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-[15px] flex items-center gap-2 cursor-pointer"
        >
          {isPlaying ? (
            <>
              <Pause className="w-5 h-5 fill-current" strokeWidth={1.5} />
              <span>Duraklat</span>
            </>
          ) : isConnecting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.5} />
              <span>İptal</span>
            </>
          ) : (
            <>
              <Play className="w-5 h-5 fill-current ml-0.5" strokeWidth={1.5} />
              <span>Oynat</span>
            </>
          )}
        </button>

        <div className="flex items-center gap-2.5 flex-1 max-w-[180px]">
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
            className="matte-slider w-full"
          />
        </div>
      </div>
    </div>
  );
};

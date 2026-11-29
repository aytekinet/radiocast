import React, { useState, useEffect } from 'react';
import { PlayableItem } from '../types';
import { audioEngine, PlaybackStatus } from '../services/audioEngine';
import { AppLocale, getTranslation } from '../services/localization';
import { Play, Pause, Volume2, VolumeX, X, Radio, Disc3, Maximize, Minimize } from 'lucide-react';

interface BigScreenModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentItem: PlayableItem | null;
  status: PlaybackStatus;
  locale: AppLocale;
  clock24h?: boolean;
}

export function BigScreenModal({
  isOpen,
  onClose,
  currentItem,
  status,
  locale,
  clock24h = true
}: BigScreenModalProps) {
  const [timeStr, setTimeStr] = useState<string>('');
  const [secondsStr, setSecondsStr] = useState<string>('');
  const [volume, setVolume] = useState<number>(() => audioEngine.getVolume());
  const [isMuted, setIsMuted] = useState<boolean>(() => audioEngine.isMuted());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [imgError, setImgError] = useState<boolean>(false);

  useEffect(() => {
    setImgError(false);
  }, [currentItem]);

  useEffect(() => {
    if (!isOpen) return;

    const updateClock = () => {
      const now = new Date();
      let hours = now.getHours();
      const minutes = now.getMinutes().toString().padStart(2, '0');
      const seconds = now.getSeconds().toString().padStart(2, '0');

      if (!clock24h) {
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
        setTimeStr(`${hours}:${minutes} ${ampm}`);
      } else {
        setTimeStr(`${hours.toString().padStart(2, '0')}:${minutes}`);
      }
      setSecondsStr(seconds);
    };

    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, [isOpen, clock24h]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.code === 'Space' && (e.target as HTMLElement).tagName !== 'INPUT') {
        e.preventDefault();
        audioEngine.togglePlayPause();
      } else if (e.key.toLowerCase() === 'm' && (e.target as HTMLElement).tagName !== 'INPUT') {
        e.preventDefault();
        const muted = audioEngine.toggleMute();
        setIsMuted(muted);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen not permitted in iframe sandbox
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    audioEngine.setVolume(val);
    if (isMuted && val > 0) {
      audioEngine.toggleMute();
      setIsMuted(false);
    }
  };

  const handleMuteToggle = () => {
    const muted = audioEngine.toggleMute();
    setIsMuted(muted);
  };

  if (!isOpen) return null;

  let title = 'RadioCast';
  let subtitle = getTranslation('appName', locale);
  let coverUrl = '';
  const isRadio = currentItem?.type === 'radio';

  if (currentItem?.type === 'radio' && currentItem.radio) {
    title = currentItem.radio.name;
    subtitle = [currentItem.radio.country, currentItem.radio.tags].filter(Boolean).join(' · ');
    coverUrl = currentItem.radio.favicon || '';
  } else if (currentItem?.type === 'podcast' && currentItem.podcastEpisode) {
    title = currentItem.podcastEpisode.title;
    subtitle = currentItem.podcastEpisode.showTitle;
    coverUrl = currentItem.podcastEpisode.coverUrl || '';
  }

  const isPlaying = status === 'playing';
  const isConnecting = status === 'connecting';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={getTranslation('bigScreen', locale)}
      className="fixed inset-0 z-50 bg-[#FAFAFA] dark:bg-[#0E0E10] text-zinc-900 dark:text-zinc-50 flex flex-col justify-between p-6 md:p-12 select-none overflow-hidden"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between relative z-10">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Radio className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">RadioCast</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 block">{getTranslation('bigScreen', locale)}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {isRadio && isPlaying && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-semibold tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {getTranslation('live', locale)}
            </div>
          )}

          <button
            onClick={toggleFullscreen}
            title="Tam Ekran"
            className="p-2.5 rounded-xl bg-zinc-200/80 dark:bg-[#18181B] border border-zinc-300 dark:border-zinc-800 hover:bg-zinc-300 dark:hover:bg-[#202024] text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Tam Ekran"
          >
            {isFullscreen ? <Minimize className="w-5 h-5" strokeWidth={1.5} /> : <Maximize className="w-5 h-5" strokeWidth={1.5} />}
          </button>

          <button
            onClick={onClose}
            title={getTranslation('escapeToExit', locale)}
            className="p-2.5 rounded-xl bg-zinc-200/80 dark:bg-[#18181B] border border-zinc-300 dark:border-zinc-800 hover:bg-rose-500/15 hover:text-rose-500 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Center Display */}
      <div className="flex flex-col items-center justify-center my-auto text-center max-w-4xl mx-auto w-full relative z-10">
        <div className="mb-8 select-none">
          <div className="font-mono tabular-nums text-6xl sm:text-8xl md:text-9xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 flex items-baseline justify-center gap-2.5">
            <span>{timeStr}</span>
            <span className="text-2xl sm:text-4xl text-emerald-600 dark:text-emerald-400/85 font-normal">{secondsStr}</span>
          </div>
        </div>

        {/* Media Artwork with Soft Low-Opacity Ambient Glow ONLY behind active playing artwork */}
        <div className="relative mb-7">
          {isPlaying && (
            coverUrl && !imgError ? (
              <div
                className="absolute -inset-8 rounded-full bg-cover bg-center opacity-[0.14] blur-3xl pointer-events-none"
                style={{ backgroundImage: `url(${coverUrl})` }}
              />
            ) : (
              <div className="absolute -inset-6 rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" />
            )
          )}
          <div className="w-48 h-48 sm:w-64 sm:h-64 rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-2xl relative bg-zinc-100 dark:bg-[#18181B] flex items-center justify-center">
            {coverUrl && !imgError ? (
              <img
                src={coverUrl}
                alt={title}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
              />
            ) : (
              <Disc3 className="w-20 h-20 text-zinc-400 dark:text-zinc-600" strokeWidth={1.25} />
            )}
          </div>
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-2 max-w-2xl px-4">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-zinc-900 dark:text-zinc-50 tracking-tight line-clamp-2">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium line-clamp-1">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Controls Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-zinc-200 dark:border-zinc-800/80 relative z-10">
        <span className="text-xs text-zinc-500 hidden sm:block">
          {getTranslation('escapeToExit', locale)} · Space: {isPlaying ? getTranslation('pause', locale) : getTranslation('play', locale)} · M: Sessiz
        </span>

        <div className="flex items-center gap-4">
          <button
            onClick={() => audioEngine.togglePlayPause()}
            disabled={isConnecting}
            className="w-16 h-16 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-zinc-950 flex items-center justify-center shadow-lg transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/30 cursor-pointer"
            aria-label={isPlaying ? getTranslation('pause', locale) : getTranslation('play', locale)}
          >
            {isConnecting ? (
              <div className="w-6 h-6 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-7 h-7 fill-current" strokeWidth={1.5} />
            ) : (
              <Play className="w-7 h-7 fill-current translate-x-0.5" strokeWidth={1.5} />
            )}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleMuteToggle}
            className="text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            aria-label={isMuted ? 'Sesi Aç' : 'Sessiz'}
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="w-5 h-5 text-rose-500" strokeWidth={1.5} />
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
            onChange={handleVolumeChange}
            className="w-24 sm:w-32 accent-emerald-500 cursor-pointer h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-lg"
            aria-label={getTranslation('volume', locale)}
          />
        </div>
      </div>
    </div>
  );
}

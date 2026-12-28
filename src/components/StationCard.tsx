import React, { useState, useEffect } from 'react';
import { Play, Pause, Heart, Loader2, X, ListPlus } from 'lucide-react';
import { RadioStation, Playlist } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { cleanStationMeta, getStationMonogram } from '../utils/formatters';

interface StationCardProps {
  station: RadioStation;
  isCurrentStation: boolean;
  isPlaying: boolean;
  playbackStatus?: PlaybackStatus;
  isFavorite: boolean;
  onPlay: (station: RadioStation) => void;
  onToggleFavorite: (station: RadioStation) => void;
  playlists?: Playlist[];
  onAddToPlaylist?: (playlistId: string, stationUuid: string) => void;
  rank?: number;
  compact?: boolean;
  showCountryCode?: boolean;
}

export const StationCard: React.FC<StationCardProps> = React.memo(({
  station,
  isCurrentStation,
  isPlaying,
  playbackStatus = 'idle',
  isFavorite,
  onPlay,
  onToggleFavorite,
  playlists = [],
  onAddToPlaylist,
  rank,
  compact = false,
  showCountryCode = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [station.favicon]);

  const effectiveStatus: PlaybackStatus = isCurrentStation
    ? (playbackStatus !== 'idle' ? playbackStatus : (isPlaying ? 'playing' : 'paused'))
    : 'idle';

  const isLivePlaying = effectiveStatus === 'playing';
  const isConnecting = effectiveStatus === 'connecting' || effectiveStatus === 'buffering';
  const isError = effectiveStatus === 'error';

  const meta = cleanStationMeta(station);
  const subtitleParts: string[] = [];
  if (showCountryCode && meta.countryCode) subtitleParts.push(meta.countryCode);
  if (meta.city) subtitleParts.push(meta.city);
  if (meta.genre) subtitleParts.push(meta.genre);
  const subtitle = subtitleParts.join(' · ') || station.country || '';

  const playAriaLabel = isLivePlaying
    ? `${station.name} yayınını duraklat`
    : isConnecting
    ? `${station.name} bağlantısını iptal et`
    : isError
    ? `${station.name} için tekrar dene`
    : `${station.name} istasyonunu dinle`;

  const statusText = isLivePlaying
    ? 'Yayında'
    : isConnecting
    ? 'Bağlanıyor…'
    : isError
    ? 'Bağlanamadı'
    : '';

  const stationId = station.id || station.stationuuid;

  return (
    <div
      className={`group flex items-center gap-3 px-3 sm:px-3.5 border-b border-[var(--border-subtle)] transition-colors ${
        compact ? 'min-h-[58px] py-2' : 'min-h-[64px] py-2.5'
      } ${
        isCurrentStation
          ? 'bg-[var(--bg-surface-elevated)]'
          : 'hover:bg-[var(--bg-surface-elevated)]/60'
      }`}
    >
      {/* Optional clean rank number for Discover popular stations */}
      {typeof rank === 'number' && (
        <span className="w-6 text-right text-[13px] font-medium text-[var(--text-muted)] tnum shrink-0">
          {rank}
        </span>
      )}

      {/* Main row button — separate from Favorite & Playlist buttons (no nested buttons!) */}
      <button
        type="button"
        onClick={() => onPlay(station)}
        aria-label={playAriaLabel}
        className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer py-0.5 rounded-md"
      >
        {/* 40-44px Logo or clean monogram */}
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] shrink-0 overflow-hidden flex items-center justify-center">
          {station.favicon && !imgError ? (
            <img
              src={station.favicon}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-[13px] font-bold text-[var(--text-secondary)]">
              {getStationMonogram(station.name)}
            </span>
          )}
        </div>

        {/* Name (2-line wrap allowed) + clean metadata */}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2 min-w-0">
            <span
              className={`text-[15px] font-semibold leading-snug line-clamp-2 ${
                isCurrentStation ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {station.name}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)] leading-snug mt-0.5 min-w-0">
            {statusText ? (
              <span
                className={`font-medium shrink-0 ${
                  isError
                    ? 'text-red-600 dark:text-red-400'
                    : isLivePlaying
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {statusText}
              </span>
            ) : null}
            {statusText && subtitle ? <span className="text-[var(--text-muted)]">·</span> : null}
            {subtitle ? <span className="truncate">{subtitle}</span> : null}
          </div>
        </div>
      </button>

      {/* Sibling action buttons (always visible, ≥ 40px touch friendly) */}
      <div className="flex items-center gap-1 shrink-0 relative">
        <button
          type="button"
          onClick={() => onToggleFavorite(station)}
          aria-label={
            isFavorite
              ? `${station.name} istasyonunu favorilerden çıkar`
              : `${station.name} istasyonunu favorilere ekle`
          }
          aria-pressed={isFavorite}
          className={`w-10 h-10 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            isFavorite
              ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
          }`}
        >
          <Heart
            className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`}
            strokeWidth={1.5}
          />
        </button>

        {onAddToPlaylist && playlists.length > 0 && (
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={`${station.name} istasyonunu listeye ekle`}
              aria-expanded={menuOpen}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            >
              <ListPlus className="w-4 h-4" strokeWidth={1.5} />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1 w-48 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1 z-30"
              >
                <div className="px-3 py-1 text-[12px] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                  Listeye ekle
                </div>
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onAddToPlaylist(pl.id, stationId);
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer truncate"
                  >
                    {pl.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => onPlay(station)}
          className={`w-10 h-10 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer border ${
            isLivePlaying
              ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]'
              : isConnecting
              ? 'bg-[var(--bg-surface)] border-[var(--accent)] text-[var(--accent)]'
              : isError
              ? 'bg-[var(--bg-surface)] border-red-500/50 text-red-600 dark:text-red-400'
              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
          }`}
        >
          {isLivePlaying ? (
            <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} />
          ) : isConnecting ? (
            <span className="relative flex items-center justify-center">
              <Loader2 className="w-4 h-4 animate-spin group-hover:hidden" strokeWidth={1.5} />
              <X className="w-4 h-4 hidden group-hover:block" strokeWidth={1.5} />
            </span>
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
          )}
        </button>
      </div>
    </div>
  );
});

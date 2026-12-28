import React, { useMemo, useState, useEffect } from 'react';
import {
  RefreshCw,
  Mic,
  ArrowRight,
  AlertCircle,
  ChevronRight,
} from 'lucide-react';
import { RadioStation, Playlist, PodcastShow, PodcastEpisode } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { ALL_COUNTRIES } from '../constants/categories';
import { getLocalCuratedPodcasts, fetchRecentPodcastsFromApi } from '../services/podcastApi';
import {
  formatVerifiedDate,
  isGenericPlaceholderDescription,
} from '../utils/formatters';
import { StationCard } from './StationCard';
import { CountryPicker } from './CountryPicker';

interface DiscoverViewProps {
  stations: RadioStation[];
  allStations: RadioStation[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  selectedGroup: string;
  setSelectedGroup: (group: string) => void;
  selectedCountry: string;
  setSelectedCountry: (code: string) => void;
  currentStation: RadioStation | null;
  isPlaying: boolean;
  playbackStatus?: PlaybackStatus;
  favorites: RadioStation[];
  onPlayStation: (station: RadioStation, queue?: RadioStation[]) => void;
  onToggleFavorite: (station: RadioStation) => void;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, stationUuid: string) => void;
  onRefresh: () => void;
  searchQuery?: string;
  onNavigateToRadios?: () => void;
  onNavigateToPodcasts?: () => void;
  onOpenPodcastShow?: (show: PodcastShow) => void;
  onPlayPodcastEpisode?: (episode: PodcastEpisode, episodes?: PodcastEpisode[]) => void;
  countryError?: string | null;
  countryFetchedAt?: number;
}

export const DiscoverView: React.FC<DiscoverViewProps> = React.memo(({
  allStations,
  isLoading,
  selectedCountry,
  setSelectedCountry,
  currentStation,
  isPlaying,
  playbackStatus = 'idle',
  favorites,
  onPlayStation,
  onToggleFavorite,
  playlists,
  onAddToPlaylist,
  onRefresh,
  onNavigateToRadios,
  onNavigateToPodcasts,
  onOpenPodcastShow,
  countryError,
  countryFetchedAt,
}) => {
  const [showAll20, setShowAll20] = useState(false);
  const [liveRecentPodcasts, setLiveRecentPodcasts] = useState<PodcastShow[] | null>(null);

  useEffect(() => {
    let active = true;
    fetchRecentPodcastsFromApi(12)
      .then((items) => {
        if (active && items && items.length > 0) {
          setLiveRecentPodcasts(items);
        }
      })
      .catch(() => {
        // Fallback silently to local curated list
      });
    return () => {
      active = false;
    };
  }, []);

  const countryObj = useMemo(
    () =>
      ALL_COUNTRIES.find((c) => c.code === selectedCountry.toUpperCase()) || {
        code: selectedCountry.toUpperCase(),
        name: selectedCountry.toUpperCase(),
      },
    [selectedCountry]
  );

  // Strictly show only stations matching selectedCountry (zero cross-country flash!)
  const countryStations = useMemo(() => {
    const cc = selectedCountry.toUpperCase();
    return allStations.filter((s) => (s.countrycode || s.countryCode || '').toUpperCase() === cc);
  }, [allStations, selectedCountry]);

  const popularStations = useMemo(() => {
    const sorted = [...countryStations];
    if (selectedCountry.toUpperCase() === 'TR') {
      sorted.sort((a, b) => (a.popularRank ?? 999) - (b.popularRank ?? 999));
    } else {
      sorted.sort((a, b) => (b.votes || 0) - (a.votes || 0));
    }
    return sorted.slice(0, 20);
  }, [countryStations, selectedCountry]);

  const visibleStations = showAll20 ? popularStations : popularStations.slice(0, 10);

  // Prefer fresh server podcasts from /api/podcasts/recent; fall back to local curated catalog offline
  const featuredPodcasts = useMemo(() => {
    const source =
      liveRecentPodcasts && liveRecentPodcasts.length > 0
        ? liveRecentPodcasts
        : getLocalCuratedPodcasts();
    return [...source]
      .sort((a, b) => (b.releaseDateMillis || 0) - (a.releaseDateMillis || 0))
      .slice(0, 8);
  }, [liveRecentPodcasts]);

  const updatedLabel = useMemo(() => {
    if (!countryFetchedAt || selectedCountry.toUpperCase() === 'TR') return '';
    try {
      return new Date(countryFetchedAt).toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  }, [countryFetchedAt, selectedCountry]);

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)] leading-tight">
            Keşfet
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            Radyo ülkesi · {countryObj.name}
            {updatedLabel ? ` · Güncellendi ${updatedLabel}` : ''}
          </p>
        </div>

        {/* Mobile radio/podcast quick switch + Country picker */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="sm:hidden">
            <CountryPicker
              selectedCountry={selectedCountry}
              onSelectCountry={setSelectedCountry}
              compact
            />
          </div>
          {onNavigateToRadios && (
            <button
              type="button"
              onClick={onNavigateToRadios}
              className="md:hidden h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Radyolar
            </button>
          )}
          {onNavigateToPodcasts && (
            <button
              type="button"
              onClick={onNavigateToPodcasts}
              className="md:hidden h-10 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer"
            >
              Podcastler
            </button>
          )}
        </div>
      </div>

      {/* Desktop Split Grid: Popular Stations Left, Recent Podcasts Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* LEFT COLUMN: Popular Stations */}
        <section className="lg:col-span-7 space-y-3" aria-label={`Popüler radyolar (${countryObj.name})`}>
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-[var(--border-subtle)]">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-[18px] font-bold text-[var(--text-primary)] tracking-tight">
                Popüler radyolar
              </h2>
              <span className="text-[13px] text-[var(--text-muted)] tnum">
                {showAll20 ? `İlk ${visibleStations.length}` : 'İlk 10'}
              </span>
            </div>

            {onNavigateToRadios && (
              <button
                type="button"
                onClick={onNavigateToRadios}
                className="text-[13px] font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Tüm radyolar</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>

          {countryError && !isLoading ? (
            <div className="py-10 px-4 text-center space-y-3 border-b border-[var(--border-subtle)]">
              <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" strokeWidth={1.5} />
              <p className="text-[14px] text-[var(--text-primary)] font-medium">
                {countryError}
              </p>
              <button
                type="button"
                onClick={onRefresh}
                className="h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                <span>Tekrar dene</span>
              </button>
            </div>
          ) : isLoading ? (
            <div className="divide-y divide-[var(--border-subtle)]">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-16 flex items-center gap-3 px-3 animate-pulse">
                  <div className="w-6 h-3 rounded bg-[var(--bg-surface-elevated)]" />
                  <div className="w-10 h-10 rounded-md bg-[var(--bg-surface-elevated)]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/5 rounded bg-[var(--bg-surface-elevated)]" />
                    <div className="h-3 w-1/4 rounded bg-[var(--bg-surface-elevated)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleStations.length === 0 ? (
            <div className="py-10 text-center space-y-3 border-b border-[var(--border-subtle)]">
              <p className="text-[14px] text-[var(--text-secondary)]">
                {countryObj.name} için henüz radyo istasyonu yüklenemedi.
              </p>
              <button
                type="button"
                onClick={onRefresh}
                className="h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                <span>Tekrar dene</span>
              </button>
            </div>
          ) : (
            <>
              <div>
                {visibleStations.map((station, idx) => {
                  const sid = station.id || station.stationuuid;
                  const curId = currentStation?.id || currentStation?.stationuuid;
                  return (
                    <StationCard
                      key={sid || `${station.name}-${idx}`}
                      station={station}
                      compact
                      isCurrentStation={Boolean(curId && curId === sid)}
                      isPlaying={isPlaying}
                      playbackStatus={playbackStatus}
                      isFavorite={favorites.some((f) => (f.id || f.stationuuid) === sid)}
                      onPlay={(st) => onPlayStation(st, popularStations)}
                      onToggleFavorite={onToggleFavorite}
                      playlists={playlists}
                      onAddToPlaylist={onAddToPlaylist}
                    />
                  );
                })}
              </div>

              {popularStations.length > 10 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAll20((v) => !v)}
                    className="h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[14px] font-medium text-[var(--text-primary)] cursor-pointer transition-colors"
                  >
                    {showAll20 ? 'İlk 10 istasyonu göster' : `${popularStations.length} istasyonu gör`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* RIGHT COLUMN: Recent Podcasts */}
        <section className="lg:col-span-5 space-y-3" aria-label="Podcastler">
          <div className="flex items-center justify-between gap-3 pb-2 border-b border-[var(--border-subtle)]">
            <h2 className="text-[18px] font-bold text-[var(--text-primary)] tracking-tight">
              Podcastler
            </h2>
            {onNavigateToPodcasts && (
              <button
                type="button"
                onClick={onNavigateToPodcasts}
                className="text-[13px] font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>Tüm podcastler</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {featuredPodcasts.map((show) => {
              const verifiedDate = formatVerifiedDate(show.releaseDateMillis);
              const cleanDesc = !isGenericPlaceholderDescription(show.description)
                ? show.description
                : '';

              return (
                <button
                  key={show.id}
                  type="button"
                  onClick={() => onOpenPodcastShow && onOpenPodcastShow(show)}
                  className="w-full py-3 px-2 -mx-2 rounded-lg hover:bg-[var(--bg-surface-elevated)]/60 flex items-start gap-3 text-left transition-colors cursor-pointer"
                >
                  {show.coverUrl ? (
                    <img
                      src={show.coverUrl}
                      alt=""
                      loading="lazy"
                      className="w-12 h-12 rounded-md object-cover border border-[var(--border-subtle)] bg-[var(--bg-app)] shrink-0 mt-0.5"
                    />
                  ) : (
                    <span className="w-12 h-12 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] flex items-center justify-center shrink-0 mt-0.5">
                      <Mic className="w-5 h-5 text-[var(--text-muted)]" strokeWidth={1.5} />
                    </span>
                  )}

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[15px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
                      {show.title}
                    </div>
                    <div className="text-[13px] text-[var(--text-secondary)] truncate">
                      {show.publisher}
                      {verifiedDate ? ` · ${verifiedDate}` : ''}
                    </div>
                    {cleanDesc && (
                      <p className="text-[13px] text-[var(--text-muted)] line-clamp-1">
                        {cleanDesc}
                      </p>
                    )}
                  </div>

                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-3" strokeWidth={1.5} />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
});

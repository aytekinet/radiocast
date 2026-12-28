import React, { useMemo, useState, useEffect } from 'react';
import {
  Play,
  RefreshCw,
  Mic,
  ArrowRight,
  AlertCircle,
  Clock,
  ChevronRight,
} from 'lucide-react';
import { RadioStation, Playlist, PodcastShow, PodcastEpisode } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { ALL_COUNTRIES } from '../constants/categories';
import { getLocalCuratedPodcasts } from '../services/podcastApi';
import { getAllPodcastProgress, PodcastProgressEntry } from '../services/storage';
import {
  computePodcastProgress,
  formatTimeMMSS,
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
  onPlayPodcastEpisode,
  countryError,
  countryFetchedAt,
}) => {
  const [showAll20, setShowAll20] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, PodcastProgressEntry>>(() =>
    getAllPodcastProgress()
  );

  useEffect(() => {
    const sync = () => setProgressMap(getAllPodcastProgress());
    window.addEventListener('podcastProgressChanged', sync);
    return () => window.removeEventListener('podcastProgressChanged', sync);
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

  // Verified local podcast catalog (no fake future dates!)
  const featuredPodcasts = useMemo(() => {
    const list = getLocalCuratedPodcasts();
    return [...list]
      .sort((a, b) => (b.releaseDateMillis || 0) - (a.releaseDateMillis || 0))
      .slice(0, 8);
  }, []);

  // Compact Continue Listening item for returning users
  const resumeItem = useMemo(() => {
    const entries = Object.entries(progressMap)
      .filter(([, entry]) => {
        if (!entry || !entry.episode || entry.completed) return false;
        const p = computePodcastProgress({
          savedSeconds: entry.timeSeconds,
          mediaDurationSeconds: entry.durationSeconds,
          episodeDurationSeconds: entry.episode.durationSeconds,
          completed: entry.completed,
        });
        return p.hasProgress && p.savedSeconds > 10;
      })
      .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
    if (!entries.length) return null;
    const [, entry] = entries[0];
    if (!entry.episode) return null;
    const progress = computePodcastProgress({
      savedSeconds: entry.timeSeconds,
      mediaDurationSeconds: entry.durationSeconds,
      episodeDurationSeconds: entry.episode.durationSeconds,
      completed: entry.completed,
    });
    return { episode: entry.episode, progress };
  }, [progressMap]);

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

      {/* Single compact Continue Listening row for returning users */}
      {resumeItem && onPlayPodcastEpisode && (
        <section
          aria-label="Kaldığın yerden devam et"
          className="border-y border-[var(--border-subtle)] py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            {resumeItem.episode.coverUrl ? (
              <img
                src={resumeItem.episode.coverUrl}
                alt=""
                className="w-11 h-11 rounded-md object-cover border border-[var(--border-subtle)] shrink-0"
              />
            ) : (
              <span className="w-11 h-11 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              </span>
            )}
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[var(--accent)] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Kaldığın yerden devam et</span>
              </div>
              <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                {resumeItem.episode.title}
              </div>
              <div className="text-[13px] text-[var(--text-secondary)] tnum">
                {resumeItem.progress.isValidDuration && resumeItem.progress.pct !== null
                  ? `${formatTimeMMSS(resumeItem.progress.savedSeconds)} / ${formatTimeMMSS(resumeItem.progress.durationSeconds)} · %${resumeItem.progress.pct} · ${formatTimeMMSS(resumeItem.progress.remainingSeconds)} kalan`
                  : formatTimeMMSS(resumeItem.progress.savedSeconds)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onPlayPodcastEpisode(resumeItem.episode)}
            className="h-10 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] text-[14px] font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer tnum"
          >
            <Play className="w-4 h-4 fill-current" strokeWidth={1.5} />
            <span>Devam et · {formatTimeMMSS(resumeItem.progress.savedSeconds)}</span>
          </button>
        </section>
      )}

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
                      rank={idx + 1}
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

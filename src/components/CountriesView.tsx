import React, { useMemo, useState } from 'react';
import { RefreshCw, AlertCircle, ChevronRight } from 'lucide-react';
import { RadioStation, Playlist } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { ALL_COUNTRIES, GENRE_CATEGORIES, getSubcategoriesForGroup } from '../constants/categories';
import { CountryPicker } from './CountryPicker';
import { StationCard } from './StationCard';

interface CountriesViewProps {
  selectedCountry: string;
  onSelectCountry: (code: string) => void;
  stations: RadioStation[];
  allStations: RadioStation[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  onPlayStation: (station: RadioStation, queue?: RadioStation[]) => void;
  onToggleFavorite: (station: RadioStation) => void;
  favorites: RadioStation[];
  currentStation: RadioStation | null;
  isPlaying: boolean;
  playbackStatus?: PlaybackStatus;
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  playlists?: Playlist[];
  onAddToPlaylist?: (playlistId: string, stationUuid: string) => void;
  countryError?: string | null;
  onRetryCountry?: () => void;
}

export const CountriesView: React.FC<CountriesViewProps> = ({
  selectedCountry,
  onSelectCountry,
  stations,
  allStations,
  isLoading,
  isLoadingMore,
  hasMore,
  onLoadMore,
  onPlayStation,
  onToggleFavorite,
  favorites,
  currentStation,
  isPlaying,
  playbackStatus = 'idle',
  selectedCategory,
  setSelectedCategory,
  playlists = [],
  onAddToPlaylist,
  countryError,
  onRetryCountry,
}) => {
  const [expandedMainId, setExpandedMainId] = useState<string>('');

  const countryObj = useMemo(
    () =>
      ALL_COUNTRIES.find((c) => c.code === selectedCountry.toUpperCase()) || {
        code: selectedCountry.toUpperCase(),
        name: selectedCountry.toUpperCase(),
      },
    [selectedCountry]
  );

  // Strictly scope displayed list to selectedCountry — zero stale flash!
  const scopedStations = useMemo(() => {
    const cc = selectedCountry.toUpperCase();
    return stations.filter((s) => (s.countrycode || s.countryCode || '').toUpperCase() === cc);
  }, [stations, selectedCountry]);

  const mainCategories = useMemo(
    () => GENRE_CATEGORIES.filter((c) => c.id !== 'all'),
    []
  );

  const activeMain = useMemo(
    () => mainCategories.find((m) => m.id === expandedMainId) || null,
    [mainCategories, expandedMainId]
  );

  const activeSubCategories = useMemo(
    () => (activeMain ? getSubcategoriesForGroup(activeMain.id) : []),
    [activeMain]
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header row with unified searchable CountryPicker */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
            Radyolar
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            {countryObj.name} ({countryObj.code})
            {!isLoading && !countryError ? ` · ${scopedStations.length} istasyon` : ''}
          </p>
        </div>

        <CountryPicker
          selectedCountry={selectedCountry}
          onSelectCountry={(code) => {
            setExpandedMainId('');
            setSelectedCategory('');
            onSelectCountry(code);
          }}
        />
      </div>

      {/* Simple clean category navigation (only for TR where structured categories exist) */}
      {selectedCountry.toUpperCase() === 'TR' && (
        <div className="space-y-2 border-y border-[var(--border-subtle)] py-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => {
                setExpandedMainId('');
                setSelectedCategory('');
              }}
              className={`text-[14px] cursor-pointer pb-0.5 border-b-2 transition-colors ${
                !selectedCategory
                  ? 'border-[var(--accent)] text-[var(--accent)] font-semibold'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Tümü
            </button>
            {mainCategories.map((main) => {
              const isOpen = expandedMainId === main.id;
              const subs = getSubcategoriesForGroup(main.id);
              return (
                <button
                  key={main.id}
                  type="button"
                  onClick={() => {
                    if (isOpen) {
                      setExpandedMainId('');
                      setSelectedCategory('');
                    } else {
                      setExpandedMainId(main.id);
                      if (subs.length === 1) {
                        setSelectedCategory(subs[0].id);
                      } else {
                        setSelectedCategory(main.id);
                      }
                    }
                  }}
                  className={`text-[14px] cursor-pointer pb-0.5 border-b-2 transition-colors inline-flex items-center gap-1 ${
                    isOpen
                      ? 'border-[var(--accent)] text-[var(--accent)] font-semibold'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{main.name}</span>
                  {subs.length > 1 && (
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-90' : ''}`}
                      strokeWidth={1.5}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {activeMain && activeSubCategories.length > 1 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setSelectedCategory(activeMain.id)}
                className={`text-[13px] cursor-pointer ${
                  selectedCategory === activeMain.id
                    ? 'text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Tüm {activeMain.name}
              </button>
              {activeSubCategories.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedCategory(sub.id)}
                  className={`text-[13px] cursor-pointer ${
                    selectedCategory === sub.id
                      ? 'text-[var(--accent)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Results list */}
      {countryError && !isLoading ? (
        <div className="py-12 text-center space-y-3 border-b border-[var(--border-subtle)]">
          <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 mx-auto" strokeWidth={1.5} />
          <p className="text-[14px] text-[var(--text-primary)] font-medium">{countryError}</p>
          {onRetryCountry && (
            <button
              type="button"
              onClick={onRetryCountry}
              className="h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
              <span>Tekrar dene</span>
            </button>
          )}
        </div>
      ) : isLoading ? (
        <div className="divide-y divide-[var(--border-subtle)]">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-16 flex items-center gap-3 px-3 animate-pulse">
              <div className="w-10 h-10 rounded-md bg-[var(--bg-surface-elevated)]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-2/5 rounded bg-[var(--bg-surface-elevated)]" />
                <div className="h-3 w-1/4 rounded bg-[var(--bg-surface-elevated)]" />
              </div>
            </div>
          ))}
        </div>
      ) : scopedStations.length === 0 ? (
        <div className="py-12 text-center space-y-2 border-b border-[var(--border-subtle)]">
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            {countryObj.name} için istasyon bulunamadı.
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Başka bir kategori seçebilir veya yeniden deneyebilirsiniz.
          </p>
          {onRetryCountry && (
            <button
              type="button"
              onClick={onRetryCountry}
              className="mt-2 h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
              <span>Tekrar dene</span>
            </button>
          )}
        </div>
      ) : (
        <div>
          {scopedStations.map((station, idx) => {
            const sid = station.id || station.stationuuid;
            const curId = currentStation?.id || currentStation?.stationuuid;
            return (
              <StationCard
                key={sid || `${station.name}-${idx}`}
                station={station}
                isCurrentStation={Boolean(curId && curId === sid)}
                isPlaying={isPlaying}
                playbackStatus={playbackStatus}
                isFavorite={favorites.some((f) => (f.id || f.stationuuid) === sid)}
                onPlay={(st) => onPlayStation(st, scopedStations)}
                onToggleFavorite={onToggleFavorite}
                playlists={playlists}
                onAddToPlaylist={onAddToPlaylist}
              />
            );
          })}

          {hasMore && allStations.length >= 25 && (
            <div className="pt-6 text-center">
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className="h-10 px-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[14px] font-semibold text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
              >
                {isLoadingMore ? 'Yükleniyor…' : 'Daha fazla istasyon göster'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  RefreshCw,
  AlertCircle,
  Search,
  X,
  Sparkles,
  Music,
  Newspaper,
  Trophy,
  Flame,
  Heart,
  Globe,
  Compass,
  Disc,
  Guitar,
  Mic,
  Zap,
  Music2,
  Sun,
  Radio,
  GraduationCap,
  Smile,
  MapPin,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { RadioStation, Playlist } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import {
  ALL_COUNTRIES,
  RADIO_TILE_CATEGORIES,
  matchesCategory,
} from '../constants/categories';
import { turkishMatchScore, normalizeTurkishText } from '../utils/turkishSearch';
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

const CATEGORY_ICON_MAP: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  Sparkles,
  Music,
  Newspaper,
  Trophy,
  Flame,
  Heart,
  Globe,
  Compass,
  Disc,
  Guitar,
  Mic,
  Zap,
  Music2,
  Piano: Music,
  Sun,
  Radio,
  GraduationCap,
  Smile,
  MapPin,
};

function deduplicateStationsList(list: RadioStation[]): RadioStation[] {
  const seen = new Set<string>();
  const out: RadioStation[] = [];
  for (const s of list) {
    const key = (s.id || s.stationuuid || `${normalizeTurkishText(s.name)}__${s.url}`).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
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
  const [inlineQuery, setInlineQuery] = useState('');
  const [showAllMobileCategories, setShowAllMobileCategories] = useState(false);

  const countryCode = selectedCountry.toUpperCase();
  const countryObj = useMemo(
    () =>
      ALL_COUNTRIES.find((c) => c.code === countryCode) || {
        code: countryCode,
        name: countryCode,
      },
    [countryCode]
  );

  // Deduplicated full station pool for the selected country (used for accurate category counts)
  const countryPool = useMemo(() => {
    const scoped = allStations.filter(
      (s) => (s.countrycode || s.countryCode || '').toUpperCase() === countryCode
    );
    return deduplicateStationsList(scoped);
  }, [allStations, countryCode]);

  // Accurate per-category counts (hide categories with 0 stations!)
  const categoryTilesWithCounts = useMemo(() => {
    return RADIO_TILE_CATEGORIES.map((tile) => ({
      ...tile,
      count: countryPool.filter((s) => matchesCategory(s, tile.id)).length,
    })).filter((tile) => tile.count > 0);
  }, [countryPool]);

  const frequentTiles = useMemo(
    () => categoryTilesWithCounts.filter((t) => t.frequent).slice(0, 6),
    [categoryTilesWithCounts]
  );

  const hasExtraCategories = categoryTilesWithCounts.length > frequentTiles.length;

  // Strictly scoped list filtered by category (from parent) + inline query
  const displayedStations = useMemo(() => {
    const scoped = deduplicateStationsList(
      stations.filter((s) => (s.countrycode || s.countryCode || '').toUpperCase() === countryCode)
    );
    const q = inlineQuery.trim();
    if (!q) return scoped;
    return scoped
      .map((station) => ({
        station,
        score: turkishMatchScore(station.name, q),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (b.station.votes || 0) - (a.station.votes || 0);
      })
      .map((x) => x.station);
  }, [stations, countryCode, inlineQuery]);

  const activeCategoryLabel = useMemo(() => {
    if (!selectedCategory || selectedCategory === 'all') return '';
    return RADIO_TILE_CATEGORIES.find((t) => t.id === selectedCategory)?.label || '';
  }, [selectedCategory]);

  const renderTileButton = (tile: (typeof categoryTilesWithCounts)[number]) => {
    const Icon = CATEGORY_ICON_MAP[tile.iconName] || Radio;
    const isActive = selectedCategory === tile.id;
    return (
      <button
        key={tile.id}
        type="button"
        onClick={() => {
          setSelectedCategory(isActive ? '' : tile.id);
        }}
        aria-pressed={isActive}
        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer min-h-[48px] ${
          isActive
            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]'
            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${
            isActive ? 'text-[var(--accent-contrast)]' : 'text-[var(--accent)]'
          }`}
          strokeWidth={1.5}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold leading-tight truncate">
            {tile.label}
          </span>
          <span
            className={`block text-[11px] tnum leading-tight mt-0.5 ${
              isActive ? 'text-[var(--accent-contrast)]/80' : 'text-[var(--text-muted)]'
            }`}
          >
            {tile.count} istasyon
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header row with single CountryPicker (DesktopHeader hides its picker on Radios) */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[24px] sm:text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
            Radyolar
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">
            {countryObj.name} ({countryObj.code})
            {!isLoading && !countryError ? (
              <>
                {' · '}
                <span className="tnum">{displayedStations.length}</span> istasyon
              </>
            ) : (
              ''
            )}
          </p>
        </div>

        <CountryPicker
          selectedCountry={selectedCountry}
          onSelectCountry={(code) => {
            setInlineQuery('');
            setShowAllMobileCategories(false);
            setSelectedCategory('');
            onSelectCountry(code);
          }}
        />
      </div>

      {/* Inline station search within active country */}
      <div className="relative max-w-md">
        <Search
          className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.5}
        />
        <input
          type="search"
          value={inlineQuery}
          onChange={(e) => setInlineQuery(e.target.value)}
          placeholder={`${countryObj.name} içinde istasyon ara…`}
          aria-label={`${countryObj.name} içinde istasyon ara`}
          className="w-full h-10 pl-9 pr-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] [&::-webkit-search-cancel-button]:hidden"
        />
        {inlineQuery && (
          <button
            type="button"
            onClick={() => setInlineQuery('')}
            aria-label="İstasyon aramasını temizle"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Clean icon + label + accurate count category grid (hides empty categories) */}
      {!isLoading && !countryError && categoryTilesWithCounts.length > 0 && (
        <section aria-label="Radyo kategorileri" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[var(--text-secondary)]">
              {activeCategoryLabel ? `Kategori: ${activeCategoryLabel}` : 'Kategoriler'}
            </h2>
            {selectedCategory && selectedCategory !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className="text-[13px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Tümüne dön
              </button>
            )}
          </div>

          {/* Mobile: 2-column grid with 6 frequent categories + toggle */}
          <div className="grid grid-cols-2 gap-2 md:hidden">
            {(showAllMobileCategories ? categoryTilesWithCounts : frequentTiles).map(renderTileButton)}
          </div>
          {hasExtraCategories && (
            <button
              type="button"
              onClick={() => setShowAllMobileCategories((v) => !v)}
              className="md:hidden w-full h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] font-semibold text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {showAllMobileCategories ? (
                <>
                  <span>Daha az kategori</span>
                  <ChevronUp className="w-4 h-4" strokeWidth={1.5} />
                </>
              ) : (
                <>
                  <span>Tüm kategoriler ({categoryTilesWithCounts.length})</span>
                  <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
                </>
              )}
            </button>
          )}

          {/* Desktop: 4–5 column grid showing all non-empty categories */}
          <div className="hidden md:grid md:grid-cols-4 lg:grid-cols-5 gap-2.5">
            {categoryTilesWithCounts.map(renderTileButton)}
          </div>
        </section>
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
      ) : displayedStations.length === 0 ? (
        <div className="py-12 text-center space-y-2 border-b border-[var(--border-subtle)]">
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            {inlineQuery.trim()
              ? `“${inlineQuery.trim()}” ile eşleşen istasyon bulunamadı.`
              : `${countryObj.name} için istasyon bulunamadı.`}
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            {inlineQuery.trim()
              ? 'Arama terimini değiştirip tekrar deneyebilirsiniz.'
              : 'Başka bir kategori seçebilir veya yeniden deneyebilirsiniz.'}
          </p>
          {(inlineQuery.trim() || selectedCategory) ? (
            <button
              type="button"
              onClick={() => {
                setInlineQuery('');
                setSelectedCategory('');
              }}
              className="mt-2 h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] font-semibold cursor-pointer"
            >
              Filtreleri temizle
            </button>
          ) : (
            onRetryCountry && (
              <button
                type="button"
                onClick={onRetryCountry}
                className="mt-2 h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                <span>Tekrar dene</span>
              </button>
            )
          )}
        </div>
      ) : (
        <div>
          {displayedStations.map((station, idx) => {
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
                onPlay={(st) => onPlayStation(st, displayedStations)}
                onToggleFavorite={onToggleFavorite}
                playlists={playlists}
                onAddToPlaylist={onAddToPlaylist}
              />
            );
          })}

          {hasMore && allStations.length >= 25 && !inlineQuery.trim() && (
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

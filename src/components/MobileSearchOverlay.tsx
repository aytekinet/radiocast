import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Search,
  X,
  Play,
  Radio,
  Mic,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { RadioStation, PodcastShow, PodcastEpisode } from '../types';
import { ALL_COUNTRIES } from '../constants/categories';
import { getLocalSearchMatches, runUnifiedSearch } from '../services/searchService';
import { cleanStationMeta, formatVerifiedDate, getStationMonogram } from '../utils/formatters';

interface MobileSearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCountry?: string;
  activeCountryStations?: RadioStation[];
  onNavigateToSearch: (query: string, type?: 'all' | 'radio' | 'podcast' | 'episode') => void;
  onPlayStation: (station: RadioStation, queue?: RadioStation[]) => void;
  onOpenPodcastShow?: (show: PodcastShow) => void;
  onPlayPodcastEpisode?: (episode: PodcastEpisode) => void;
}

const POPULAR_SEARCH_TR = ['Kafa Radyo', 'Alem FM', 'Kral Pop', 'TRT FM', 'Evrim Ağacı', 'PowerTürk'];
const POPULAR_SEARCH_GLOBAL = ['Haber', 'Pop', 'Caz', 'Rock', 'Evrim Ağacı', 'Klasik'];

export const MobileSearchOverlay: React.FC<MobileSearchOverlayProps> = ({
  isOpen,
  onClose,
  searchQuery,
  setSearchQuery,
  selectedCountry = 'TR',
  activeCountryStations = [],
  onNavigateToSearch,
  onPlayStation,
  onOpenPodcastShow,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [remoteRadios, setRemoteRadios] = useState<RadioStation[]>([]);
  const [remotePodcasts, setRemotePodcasts] = useState<PodcastShow[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState(searchQuery);
  const pushedHistoryRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const countryLabel = useMemo(() => {
    const found = ALL_COUNTRIES.find((c) => c.code === selectedCountry.toUpperCase());
    return found ? found.name : selectedCountry.toUpperCase();
  }, [selectedCountry]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchQuery), 200);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Auto-focus input when opened & wire Android hardware back button
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => inputRef.current?.focus(), 60);

      try {
        if (!pushedHistoryRef.current) {
          window.history.pushState({ mobileSearchOverlay: true }, '');
          pushedHistoryRef.current = true;
        }
      } catch {
        // sandbox safe
      }

      const handlePopState = () => {
        pushedHistoryRef.current = false;
        onClose();
      };

      window.addEventListener('popstate', handlePopState);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('popstate', handlePopState);
      };
    } else {
      pushedHistoryRef.current = false;
      abortRef.current?.abort();
    }
  }, [isOpen, onClose]);

  const handleBackClose = useCallback(() => {
    abortRef.current?.abort();
    if (pushedHistoryRef.current) {
      pushedHistoryRef.current = false;
      try {
        window.history.back();
      } catch {
        onClose();
      }
    } else {
      onClose();
    }
  }, [onClose]);

  // Shared instant local matches scoped strictly to active country
  const localMatches = useMemo(() => {
    if (!debouncedQuery.trim()) {
      return { radios: [] as RadioStation[], podcasts: [] as PodcastShow[], preferRadiosFirst: true };
    }
    return getLocalSearchMatches({
      query: debouncedQuery,
      countryCode: selectedCountry,
      activeCountryStations,
      scope: 'all',
    });
  }, [debouncedQuery, selectedCountry, activeCountryStations]);

  // Remote debounced search with AbortController (never races across country switches)
  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!isOpen || trimmed.length < 2) {
      setRemoteRadios([]);
      setRemotePodcasts([]);
      setIsSearchingRemote(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsSearchingRemote(true);

    runUnifiedSearch({
      query: trimmed,
      countryCode: selectedCountry,
      activeCountryStations,
      scope: 'all',
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setRemoteRadios(res.radios);
        setRemotePodcasts(res.podcasts);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRemoteRadios([]);
          setRemotePodcasts([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsSearchingRemote(false);
      });

    return () => controller.abort();
  }, [isOpen, debouncedQuery, selectedCountry, activeCountryStations]);

  const matchingStations = useMemo(() => {
    if (!debouncedQuery.trim()) return [];
    const seen = new Set<string>();
    const combined: RadioStation[] = [];
    for (const s of [...remoteRadios, ...localMatches.radios]) {
      const id = s.stationuuid || s.id || s.name;
      if (seen.has(id)) continue;
      seen.add(id);
      combined.push(s);
    }
    return combined.slice(0, 8);
  }, [debouncedQuery, remoteRadios, localMatches.radios]);

  const matchingPodcasts = useMemo(() => {
    if (!debouncedQuery.trim()) return [];
    const seen = new Set<string>();
    const combined: PodcastShow[] = [];
    for (const p of [...remotePodcasts, ...localMatches.podcasts]) {
      const key = p.feedUrl || p.id || p.title;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(p);
    }
    return combined.slice(0, 6);
  }, [debouncedQuery, remotePodcasts, localMatches.podcasts]);

  const handleSubmitSearch = useCallback(() => {
    const q = searchQuery.trim();
    if (!q) return;
    onNavigateToSearch(q, 'all');
    handleBackClose();
  }, [searchQuery, onNavigateToSearch, handleBackClose]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmitSearch();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleBackClose();
    }
  };

  if (!isOpen) return null;

  const quickChips = selectedCountry.toUpperCase() === 'TR' ? POPULAR_SEARCH_TR : POPULAR_SEARCH_GLOBAL;

  const radioSection = matchingStations.length > 0 && (
    <div className="space-y-1">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[12px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
          <Radio className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
          Radyolar ({countryLabel}) · {matchingStations.length} gösteriliyor
        </span>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {matchingStations.map((station) => {
          const stId = station.stationuuid || station.id;
          const meta = cleanStationMeta(station);
          return (
            <button
              key={stId}
              type="button"
              onClick={() => {
                onPlayStation(station, matchingStations);
                handleBackClose();
              }}
              className="w-full min-h-[58px] px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 min-w-[40px] rounded-md bg-[var(--bg-app)] border border-[var(--border-subtle)] flex items-center justify-center font-semibold text-xs text-[var(--accent)] shrink-0 overflow-hidden">
                  {station.favicon ? (
                    <img
                      src={station.favicon}
                      alt=""
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    getStationMonogram(station.name)
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                    {station.name}
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                    {meta.metaLine || countryLabel}
                  </div>
                </div>
              </div>
              <div className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)] shrink-0">
                <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const podcastSection = matchingPodcasts.length > 0 && (
    <div className="space-y-1">
      <div className="flex items-center justify-between px-1 pb-1">
        <span className="text-[12px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
          <Mic className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
          Podcastler · {matchingPodcasts.length} gösteriliyor
        </span>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {matchingPodcasts.map((podcast) => {
          const verifiedDate = formatVerifiedDate(podcast.releaseDateMillis);
          return (
            <button
              key={podcast.id || podcast.feedUrl}
              type="button"
              onClick={() => {
                if (onOpenPodcastShow) {
                  onOpenPodcastShow(podcast);
                } else {
                  handleSubmitSearch();
                }
                handleBackClose();
              }}
              className="w-full min-h-[58px] px-3 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 min-w-[40px] rounded-md bg-[var(--bg-app)] border border-[var(--border-subtle)] flex items-center justify-center font-semibold text-xs text-[var(--text-muted)] shrink-0 overflow-hidden">
                  {podcast.coverUrl ? (
                    <img
                      src={podcast.coverUrl}
                      alt=""
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    getStationMonogram(podcast.title)
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-[14px] text-[var(--text-primary)] truncate">
                    {podcast.title}
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5 tnum">
                    {podcast.publisher}
                    {verifiedDate ? ` · ${verifiedDate}` : ''}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Arama"
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] overscroll-contain h-[100dvh]"
    >
      {/* Search Header Bar */}
      <div className="flex items-center gap-2 px-3 py-2.5 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] shrink-0 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={handleBackClose}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          aria-label="Aramayı kapat"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.5} />
        </button>

        <div className="flex-1 relative flex items-center">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 pointer-events-none" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`${countryLabel} radyoları veya podcast ara…`}
            className="w-full h-11 pl-9 pr-10 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder-[var(--text-muted)] text-[16px] focus:outline-none focus:border-[var(--accent)] transition-colors"
          />

          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                inputRef.current?.focus();
              }}
              className="absolute right-0 top-0 bottom-0 w-11 h-11 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Aramayı temizle"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {searchQuery.trim() && (
          <button
            type="button"
            onClick={handleSubmitSearch}
            className="h-11 px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-[13px] transition-colors shrink-0 cursor-pointer"
          >
            Ara
          </button>
        )}
      </div>

      {/* Scrollable Results & Suggestions Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 overscroll-contain pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {isSearchingRemote && (
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]" aria-live="polite">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" strokeWidth={1.5} />
            <span>Sonuçlar güncelleniyor…</span>
          </div>
        )}

        {!debouncedQuery.trim() ? (
          <div className="space-y-4">
            <div className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Hızlı aramalar · {countryLabel}
            </div>
            <div className="flex flex-wrap gap-2">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setSearchQuery(chip);
                    inputRef.current?.focus();
                  }}
                  className="px-3.5 min-h-[44px] rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[13px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={handleSubmitSearch}
              className="w-full min-h-[48px] px-3.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            >
              <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                “{searchQuery.trim()}” için tüm sonuçları gör
              </span>
              <ArrowRight className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
            </button>

            {localMatches.preferRadiosFirst ? (
              <>
                {radioSection}
                {podcastSection}
              </>
            ) : (
              <>
                {podcastSection}
                {radioSection}
              </>
            )}

            {matchingStations.length === 0 && matchingPodcasts.length === 0 && !isSearchingRemote && (
              <div className="py-12 text-center space-y-3">
                <Search className="w-8 h-8 text-[var(--text-muted)] mx-auto" strokeWidth={1.5} />
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">Sonuç bulunamadı</div>
                <p className="text-[13px] text-[var(--text-secondary)] max-w-xs mx-auto">
                  {countryLabel} içinde “{searchQuery.trim()}” ile eşleşen radyo veya podcast bulunamadı.
                </p>
                <button
                  type="button"
                  onClick={handleSubmitSearch}
                  className="px-4 min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-contrast)] font-semibold text-[13px] transition-colors cursor-pointer"
                >
                  Tüm sonuç sayfasında ara
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

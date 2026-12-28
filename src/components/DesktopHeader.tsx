import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  Sun,
  Moon,
  Radio,
  Mic,
  Play,
  ArrowRight,
} from 'lucide-react';
import { RadioStation, PodcastShow, PodcastEpisode, AppThemeMode, ThemePalette } from '../types';
import { getLocalSearchMatches } from '../services/searchService';
import { ALL_COUNTRIES } from '../constants/categories';
import { cleanStationMeta, getStationMonogram } from '../utils/formatters';
import { CountryPicker } from './CountryPicker';

interface DesktopHeaderProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCountry: string;
  setSelectedCountry: (c: string) => void;
  activeCountryStations?: RadioStation[];
  themeMode: AppThemeMode;
  setThemeMode: (mode: AppThemeMode) => void;
  themePalette: ThemePalette;
  setThemePalette: (p: ThemePalette) => void;
  lowDataMode: boolean;
  setLowDataMode: (val: boolean) => void;
  activeTab: string;
  onNavigateToDiscover: () => void;
  onNavigateToSearch: (q: string, type?: 'all' | 'radio' | 'podcast' | 'episode') => void;
  onOpenSearch: () => void;
  onPlayStation: (s: RadioStation) => void;
  onPlayPodcastEpisode: (ep: PodcastEpisode, list?: PodcastEpisode[]) => void;
  onOpenPodcastShow: (show: PodcastShow) => void;
  locale: 'tr' | 'en' | 'ru';
  onSelectLocale: (loc: 'tr' | 'en' | 'ru') => void;
}

export const DesktopHeader: React.FC<DesktopHeaderProps> = ({
  searchQuery,
  setSearchQuery,
  selectedCountry,
  setSelectedCountry,
  activeCountryStations = [],
  themeMode,
  setThemeMode,
  activeTab,
  onNavigateToDiscover,
  onNavigateToSearch,
  onOpenSearch,
  onPlayStation,
  onOpenPodcastShow,
}) => {
  const [draftQuery, setDraftQuery] = useState(searchQuery);
  const [debouncedDraft, setDebouncedDraft] = useState(searchQuery);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync draft when committed searchQuery changes externally (e.g. back/forward or clear)
  useEffect(() => {
    setDraftQuery(searchQuery);
    setDebouncedDraft(searchQuery);
  }, [searchQuery]);

  // 200ms debounce for suggestions
  useEffect(() => {
    const t = setTimeout(() => setDebouncedDraft(draftQuery), 200);
    return () => clearTimeout(t);
  }, [draftQuery]);

  // Close suggestions on outside click
  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const isPodcastPage = activeTab === 'podcasts';
  const scope = isPodcastPage ? 'podcast' : 'all';

  const countryLabel = useMemo(() => {
    const found = ALL_COUNTRIES.find((c) => c.code === selectedCountry.toUpperCase());
    return found?.name || selectedCountry.toUpperCase() || 'TR';
  }, [selectedCountry]);

  // Shared single-source suggestion pool (fixes SWR3 missing under DE!)
  const matches = useMemo(() => {
    const q = debouncedDraft.trim();
    if (!q) return { radios: [], podcasts: [], bestRadioScore: 0, bestPodcastScore: 0, preferRadiosFirst: true };
    return getLocalSearchMatches({
      query: q,
      countryCode: selectedCountry,
      activeCountryStations,
      scope,
    });
  }, [debouncedDraft, selectedCountry, activeCountryStations, scope]);

  const radioSuggestions = matches.radios.slice(0, 5);
  const podcastSuggestions = matches.podcasts.slice(0, 4);

  const flatItems = useMemo(() => {
    const items: Array<
      | { kind: 'radio'; station: RadioStation }
      | { kind: 'podcast'; show: PodcastShow }
    > = [];
    if (matches.preferRadiosFirst) {
      radioSuggestions.forEach((s) => items.push({ kind: 'radio', station: s }));
      podcastSuggestions.forEach((p) => items.push({ kind: 'podcast', show: p }));
    } else {
      podcastSuggestions.forEach((p) => items.push({ kind: 'podcast', show: p }));
      radioSuggestions.forEach((s) => items.push({ kind: 'radio', station: s }));
    }
    return items;
  }, [matches.preferRadiosFirst, radioSuggestions, podcastSuggestions]);

  const commitSearch = (q: string) => {
    const trimmed = q.trim();
    setIsDropdownOpen(false);
    setActiveIndex(-1);
    if (!trimmed) {
      setSearchQuery('');
      onNavigateToSearch('', isPodcastPage ? 'podcast' : 'all');
      return;
    }
    setSearchQuery(trimmed);
    onNavigateToSearch(trimmed, isPodcastPage ? 'podcast' : 'all');
  };

  const handleClear = () => {
    setDraftQuery('');
    setDebouncedDraft('');
    setIsDropdownOpen(false);
    setActiveIndex(-1);
    setSearchQuery('');
    if (activeTab === 'search') {
      onNavigateToSearch('', 'all');
    }
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isDropdownOpen) setIsDropdownOpen(true);
      setActiveIndex((prev) => (prev + 1) % Math.max(1, flatItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsDropdownOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isDropdownOpen && activeIndex >= 0 && flatItems[activeIndex]) {
        const picked = flatItems[activeIndex];
        setIsDropdownOpen(false);
        setActiveIndex(-1);
        if (picked.kind === 'radio') {
          onPlayStation(picked.station);
        } else {
          onOpenPodcastShow(picked.show);
        }
      } else {
        commitSearch(draftQuery);
      }
    }
  };

  const placeholder = isPodcastPage
    ? 'Podcastlerde ara…'
    : `Radyo veya podcast ara (${countryLabel})…`;

  const liveAnnouncement =
    isDropdownOpen && debouncedDraft.trim()
      ? `${radioSuggestions.length} radyo önerisi, ${podcastSuggestions.length} podcast önerisi`
      : '';

  return (
    <header className="h-16 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-6 md:px-8 flex items-center justify-between gap-4 z-40">
      {/* Mobile Brand */}
      <button
        type="button"
        onClick={onNavigateToDiscover}
        className="md:hidden flex items-center gap-2 shrink-0 cursor-pointer min-h-[44px]"
        aria-label="RadioCast ana sayfa"
      >
        <span className="w-7 h-7 rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center">
          <Radio className="w-4 h-4" strokeWidth={1.5} />
        </span>
        <span className="text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
          RadioCast
        </span>
      </button>

      {/* Single Desktop Search Bar aligned with main content axis */}
      <div ref={containerRef} className="hidden md:block relative flex-1 max-w-xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitSearch(draftQuery);
          }}
          role="search"
          aria-label="Radyo ve podcast arama"
        >
          <Search
            className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            ref={inputRef}
            type="search"
            value={draftQuery}
            onChange={(e) => {
              setDraftQuery(e.target.value);
              setIsDropdownOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => {
              if (draftQuery.trim()) setIsDropdownOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label={placeholder}
            aria-expanded={isDropdownOpen && Boolean(debouncedDraft.trim())}
            aria-autocomplete="list"
            className="w-full h-10 pl-10 pr-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[14px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors [&::-webkit-search-cancel-button]:hidden"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {draftQuery && (
              <button
                type="button"
                onClick={handleClear}
                aria-label="Aramayı temizle"
                className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}
            <button
              type="submit"
              aria-label="Ara"
              className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-surface-elevated)] cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </form>

        {/* Visually hidden live region for screen readers */}
        <span className="sr-only" aria-live="polite">
          {liveAnnouncement}
        </span>

        {/* Unified Suggestions Popover */}
        {isDropdownOpen && debouncedDraft.trim() && (
          <div className="absolute left-0 right-0 mt-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] z-50 overflow-hidden">
            {flatItems.length === 0 ? (
              <div className="px-4 py-5 text-[14px] text-[var(--text-secondary)] flex items-center justify-between gap-3">
                <span>“{debouncedDraft.trim()}” için hızlı öneri bulunamadı.</span>
                <button
                  type="button"
                  onClick={() => commitSearch(draftQuery)}
                  className="text-[var(--accent)] font-semibold hover:underline shrink-0 cursor-pointer"
                >
                  Tüm sonuçlarda ara
                </button>
              </div>
            ) : (
              <div className="py-1.5 max-h-[65vh] overflow-y-auto">
                <div className="px-3.5 py-1 text-[12px] text-[var(--text-muted)]">
                  Hızlı öneriler · toplam sonuçlar için Enter’a basın
                </div>
                {flatItems.map((entry, idx) => {
                  const isSelected = idx === activeIndex;
                  if (entry.kind === 'radio') {
                    const st = entry.station;
                    const meta = cleanStationMeta(st);
                    return (
                      <button
                        key={`sug-r-${st.stationuuid || st.name}-${idx}`}
                        type="button"
                        onClick={() => {
                          setIsDropdownOpen(false);
                          onPlayStation(st);
                        }}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--bg-surface-elevated)]'
                            : 'hover:bg-[var(--bg-surface-elevated)]/70'
                        }`}
                      >
                        {st.favicon ? (
                          <img
                            src={st.favicon}
                            alt=""
                            loading="lazy"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.display = 'none';
                            }}
                            className="w-9 h-9 rounded-md object-cover border border-[var(--border-subtle)] bg-[var(--bg-app)] shrink-0"
                          />
                        ) : (
                          <span className="w-9 h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[12px] font-semibold text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                            {getStationMonogram(st.name)}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                            {st.name}
                          </div>
                          <div className="text-[12px] text-[var(--text-muted)] truncate">
                            Radyo{meta.metaLine ? ` · ${meta.metaLine}` : ''}
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
                      </button>
                    );
                  }

                  const show = entry.show;
                  return (
                    <button
                      key={`sug-p-${show.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenPodcastShow(show);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--bg-surface-elevated)]'
                          : 'hover:bg-[var(--bg-surface-elevated)]/70'
                      }`}
                    >
                      {show.coverUrl ? (
                        <img
                          src={show.coverUrl}
                          alt=""
                          loading="lazy"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                          className="w-9 h-9 rounded-md object-cover border border-[var(--border-subtle)] bg-[var(--bg-app)] shrink-0"
                        />
                      ) : (
                        <span className="w-9 h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] flex items-center justify-center shrink-0">
                          <Mic className="w-4 h-4 text-[var(--text-muted)]" strokeWidth={1.5} />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                          {show.title}
                        </div>
                        <div className="text-[12px] text-[var(--text-muted)] truncate">
                          Podcast{show.publisher ? ` · ${show.publisher}` : ''}
                        </div>
                      </div>
                      <Mic className="w-4 h-4 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
                    </button>
                  );
                })}
                <div className="border-t border-[var(--border-subtle)] mt-1 pt-1 px-2">
                  <button
                    type="button"
                    onClick={() => commitSearch(draftQuery)}
                    className="w-full py-2 px-2.5 rounded-md text-left text-[13px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-surface-elevated)] flex items-center justify-between cursor-pointer"
                  >
                    <span>“{debouncedDraft.trim()}” için tüm sonuçları gör</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right actions: Radio Country Picker (hidden on Podcast page!) + Theme toggle */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Ara"
          className="md:hidden w-11 h-11 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
        >
          <Search className="w-4 h-4" strokeWidth={1.5} />
        </button>

        {!isPodcastPage && activeTab !== 'countries' && activeTab !== 'radios' && (
          <div className="hidden sm:block">
            <CountryPicker
              selectedCountry={selectedCountry}
              onSelectCountry={setSelectedCountry}
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => setThemeMode(themeMode === 'dark' ? 'light' : 'dark')}
          aria-label={themeMode === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
          className="w-10 h-10 md:w-10 md:h-10 min-w-[40px] min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
        >
          {themeMode === 'dark' ? (
            <Sun className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <Moon className="w-4 h-4" strokeWidth={1.5} />
          )}
        </button>
      </div>
    </header>
  );
};

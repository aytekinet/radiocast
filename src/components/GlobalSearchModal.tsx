import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Radio, Mic, Globe, X, Play, ArrowRight, Loader2 } from 'lucide-react';
import { RadioStation, PodcastShow, PodcastEpisode } from '../types';
import { ALL_COUNTRIES } from '../constants/categories';
import { getLocalSearchMatches, runUnifiedSearch } from '../services/searchService';
import { cleanStationMeta, formatVerifiedDate, getStationMonogram } from '../utils/formatters';
import { normalizeTurkishText } from '../utils/turkishSearch';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedCountry?: string;
  activeCountryStations?: RadioStation[];
  onPlayStation: (station: RadioStation, queue?: RadioStation[]) => void;
  onPlayPodcastEpisode: (episode: PodcastEpisode) => void;
  onSelectCountry: (countryCode: string) => void;
  onNavigateToSearch?: (query: string, type?: 'all' | 'radio' | 'podcast' | 'episode') => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  selectedCountry = 'TR',
  activeCountryStations = [],
  onPlayStation,
  onSelectCountry,
  onNavigateToSearch,
}) => {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [remoteStations, setRemoteStations] = useState<RadioStation[]>([]);
  const [remotePodcasts, setRemotePodcasts] = useState<PodcastShow[]>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const countryLabel = useMemo(() => {
    const found = ALL_COUNTRIES.find((c) => c.code === selectedCountry.toUpperCase());
    return found ? found.name : selectedCountry.toUpperCase();
  }, [selectedCountry]);

  useEffect(() => {
    if (isOpen) {
      const t = setTimeout(() => inputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    } else {
      abortRef.current?.abort();
      setQuery('');
      setDebouncedQuery('');
      setRemotePodcasts([]);
      setRemoteStations([]);
    }
  }, [isOpen]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 200);
    return () => clearTimeout(t);
  }, [query]);

  // Debounced live search strictly scoped to active country with AbortController
  useEffect(() => {
    const trimmed = debouncedQuery.trim();
    if (!isOpen || trimmed.length < 2) {
      setRemotePodcasts([]);
      setRemoteStations([]);
      setIsSearchingLive(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsSearchingLive(true);

    runUnifiedSearch({
      query: trimmed,
      countryCode: selectedCountry,
      activeCountryStations,
      scope: 'all',
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setRemoteStations(res.radios);
        setRemotePodcasts(res.podcasts);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRemoteStations([]);
          setRemotePodcasts([]);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsSearchingLive(false);
      });

    return () => controller.abort();
  }, [isOpen, debouncedQuery, selectedCountry, activeCountryStations]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const localMatches = useMemo(() => {
    if (!isOpen || !debouncedQuery.trim()) {
      return { radios: [] as RadioStation[], podcasts: [] as PodcastShow[], preferRadiosFirst: true };
    }
    return getLocalSearchMatches({
      query: debouncedQuery,
      countryCode: selectedCountry,
      activeCountryStations,
      scope: 'all',
    });
  }, [isOpen, debouncedQuery, selectedCountry, activeCountryStations]);

  const matchingStations = useMemo(() => {
    if (!isOpen || !debouncedQuery.trim()) return [];
    const seen = new Set<string>();
    const out: RadioStation[] = [];
    for (const s of [...remoteStations, ...localMatches.radios]) {
      const id = s.stationuuid || s.id || s.name;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(s);
    }
    return out.slice(0, 8);
  }, [isOpen, debouncedQuery, remoteStations, localMatches.radios]);

  const matchingPodcasts = useMemo(() => {
    if (!isOpen || !debouncedQuery.trim()) return [];
    const seen = new Set<string>();
    const out: PodcastShow[] = [];
    for (const p of [...remotePodcasts, ...localMatches.podcasts]) {
      const key = p.feedUrl || p.id || p.title;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(p);
    }
    return out.slice(0, 6);
  }, [isOpen, debouncedQuery, remotePodcasts, localMatches.podcasts]);

  const matchingCountries = useMemo(() => {
    const q = normalizeTurkishText(debouncedQuery);
    if (!q) return [];
    return ALL_COUNTRIES.filter(
      (c) =>
        normalizeTurkishText(c.name).includes(q) ||
        c.code.toLowerCase() === q
    ).slice(0, 4);
  }, [debouncedQuery]);

  if (!isOpen) return null;

  const hasResults =
    matchingStations.length > 0 || matchingPodcasts.length > 0 || matchingCountries.length > 0;

  const handleSubmitFull = () => {
    const q = query.trim();
    if (!q) return;
    if (onNavigateToSearch) {
      onNavigateToSearch(q, 'all');
      onClose();
    }
  };

  const radiosBlock = matchingStations.length > 0 && (
    <div className="space-y-1.5">
      <h4 className="text-[12px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
        <Radio className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
        Radyolar ({countryLabel}) · {matchingStations.length}
      </h4>
      <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden bg-[var(--bg-app)]">
        {matchingStations.map((station) => {
          const meta = cleanStationMeta(station);
          return (
            <button
              key={station.stationuuid || station.id}
              type="button"
              onClick={() => {
                onPlayStation(station, matchingStations);
                onClose();
              }}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] text-left transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-xs font-semibold text-[var(--accent)] shrink-0 overflow-hidden">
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
                  <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent)]">
                    {station.name}
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)] truncate">
                    {meta.metaLine || countryLabel}
                  </div>
                </div>
              </div>
              <Play className="w-4 h-4 text-[var(--accent)] shrink-0 fill-current" strokeWidth={1.5} />
            </button>
          );
        })}
      </div>
    </div>
  );

  const podcastsBlock = matchingPodcasts.length > 0 && (
    <div className="space-y-1.5">
      <h4 className="text-[12px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
        <Mic className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
        Podcastler · {matchingPodcasts.length}
      </h4>
      <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg overflow-hidden bg-[var(--bg-app)]">
        {matchingPodcasts.map((pod) => {
          const verifiedDate = formatVerifiedDate(pod.releaseDateMillis);
          return (
            <button
              key={pod.id || pod.feedUrl}
              type="button"
              onClick={() => {
                window.dispatchEvent(new CustomEvent('openPodcastShow', { detail: { show: pod } }));
                onClose();
              }}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--bg-surface-hover)] text-left transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-xs font-semibold text-[var(--text-muted)] shrink-0 overflow-hidden">
                  {pod.coverUrl ? (
                    <img
                      src={pod.coverUrl}
                      alt=""
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    getStationMonogram(pod.title)
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate group-hover:text-[var(--accent)]">
                    {pod.title}
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)] truncate tnum">
                    {pod.publisher}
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

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/60"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Hızlı arama"
        className="w-full max-w-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-center px-4 py-3.5 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0 mr-3" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmitFull();
            }}
            placeholder={`${countryLabel} radyoları, podcast veya ülke ara…`}
            className="w-full bg-transparent text-[14px] font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
          />
          {isSearchingLive && (
            <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0 mr-2" strokeWidth={1.5} />
          )}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Aramayı temizle"
              className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-2 px-2 py-1 text-[11px] font-semibold rounded-md bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            Esc
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-5 flex-1">
          {!debouncedQuery.trim() ? (
            <div className="py-10 text-center space-y-2 text-[var(--text-secondary)]">
              <Search className="w-8 h-8 mx-auto text-[var(--text-muted)]" strokeWidth={1.5} />
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                {countryLabel} radyoları ve podcastlerde ara
              </p>
              <p className="text-[12px] text-[var(--text-muted)]">
                İstasyon adı, yayıncı veya ülke kodu yazabilirsiniz.
              </p>
            </div>
          ) : !hasResults && !isSearchingLive ? (
            <div className="py-8 text-center text-[13px] text-[var(--text-secondary)]">
              “{query.trim()}” için eşleşen sonuç bulunamadı.
            </div>
          ) : (
            <>
              {onNavigateToSearch && query.trim() && (
                <button
                  type="button"
                  onClick={handleSubmitFull}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent)] flex items-center justify-between text-[13px] font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  <span className="truncate">“{query.trim()}” için tüm sonuçları aç</span>
                  <ArrowRight className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
                </button>
              )}

              {localMatches.preferRadiosFirst ? (
                <>
                  {radiosBlock}
                  {podcastsBlock}
                </>
              ) : (
                <>
                  {podcastsBlock}
                  {radiosBlock}
                </>
              )}

              {matchingCountries.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-[12px] font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} />
                    Ülkeler
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {matchingCountries.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          onSelectCountry(c.code);
                          onClose();
                        }}
                        className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                          {c.name}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] tnum ml-2">{c.code}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

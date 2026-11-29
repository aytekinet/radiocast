import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Radio, Mic, Globe, X, Play, Volume2, ArrowRight, Loader2 } from 'lucide-react';
import { RadioStation, PodcastShow, PodcastEpisode } from '../types';
import { ALL_TURKISH_STATIONS } from '../data/fallbackStations';
import { CURATED_TURKISH_PODCASTS } from '../data/curatedTurkishPodcasts';
import { POPULAR_TURKISH_PODCASTS } from '../data/podcastsData';
import GENERATED_PODCAST_CATALOG from '../data/generatedPodcastCatalog.json';
import { ALL_COUNTRIES, COUNTRY_NAMES_TR } from '../constants/categories';
import { searchPodcasts } from '../services/podcastApi';
import { searchStations } from '../services/radioApi';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlayStation: (station: RadioStation) => void;
  onPlayPodcastEpisode: (episode: PodcastEpisode) => void;
  onSelectCountry: (countryCode: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  onPlayStation,
  onPlayPodcastEpisode,
  onSelectCountry
}) => {
  const [query, setQuery] = useState('');
  const [livePodcasts, setLivePodcasts] = useState<PodcastShow[]>([]);
  const [liveStations, setLiveStations] = useState<RadioStation[]>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } else {
      setQuery('');
      setLivePodcasts([]);
      setLiveStations([]);
    }
  }, [isOpen]);

  // Debounced live station and podcast search for queries >= 2 chars
  useEffect(() => {
    const trimmed = query.trim().toLowerCase();
    if (trimmed.length < 2) {
      setLivePodcasts([]);
      setLiveStations([]);
      setIsSearchingLive(false);
      return;
    }

    setIsSearchingLive(true);
    const timer = setTimeout(async () => {
      try {
        const [stationsRes, podcastsRes] = await Promise.allSettled([
          searchStations({ q: trimmed }),
          searchPodcasts(trimmed)
        ]);

        if (stationsRes.status === 'fulfilled') {
          setLiveStations(stationsRes.value || []);
        }
        if (podcastsRes.status === 'fulfilled') {
          setLivePodcasts(podcastsRes.value || []);
        }
      } catch (err) {
        console.warn('GlobalSearch live search error:', err);
      } finally {
        setIsSearchingLive(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [query]);

  // Global ESC key listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  // Search Stations (Local Turkish + Live Global World Stations)
  const matchingStations = useMemo(() => {
    if (!isOpen || !normalizedQuery) return [];
    const seenNames = new Set<string>();
    const list: RadioStation[] = [];

    // 1. Local Turkish verified stations
    for (const s of ALL_TURKISH_STATIONS) {
      if (
        s.name.toLowerCase().includes(normalizedQuery) ||
        (s.tags && s.tags.toLowerCase().includes(normalizedQuery))
      ) {
        const key = s.name.toLowerCase().trim();
        if (!seenNames.has(key)) {
          seenNames.add(key);
          list.push(s);
        }
      }
    }

    // 2. Live World & Global Stations (e.g. BBC, Kiss, Virgin, Jazz, Rock)
    for (const s of liveStations) {
      const key = s.name.toLowerCase().trim();
      if (!seenNames.has(key)) {
        seenNames.add(key);
        list.push(s);
      }
    }

    return list.slice(0, 10);
  }, [isOpen, normalizedQuery, liveStations]);

  if (!isOpen) return null;

  // Search Local + Catalog + Curated Podcasts
  const localPodcastMatches: PodcastShow[] = [];
  if (normalizedQuery) {
    const seenTitles = new Set<string>();

    // 1. Live API Podcasts (iTunes Direct Search) - Prioritized first
    for (const p of livePodcasts) {
      const key = (p.feedUrl || p.title).toLowerCase().trim();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        localPodcastMatches.push(p);
      }
    }

    // 2. Curated Podcasts
    for (const p of CURATED_TURKISH_PODCASTS) {
      if (
        p.title.toLowerCase().includes(normalizedQuery) ||
        p.publisher.toLowerCase().includes(normalizedQuery) ||
        p.category.toLowerCase().includes(normalizedQuery) ||
        p.description.toLowerCase().includes(normalizedQuery)
      ) {
        const key = (p.feedUrl || p.title).toLowerCase().trim();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          localPodcastMatches.push({
            id: p.id,
            title: p.title,
            publisher: p.publisher,
            feedUrl: p.feedUrl,
            coverUrl: p.coverUrl,
            category: p.category,
            description: p.description,
            episodes: []
          });
        }
      }
    }

    // 3. Generated Catalog JSON
    for (const item of GENERATED_PODCAST_CATALOG as any[]) {
      const title = item.title || '';
      const author = item.author || '';
      const desc = item.description || '';
      if (
        title.toLowerCase().includes(normalizedQuery) ||
        author.toLowerCase().includes(normalizedQuery) ||
        desc.toLowerCase().includes(normalizedQuery)
      ) {
        const key = (item.feedUrl || title).toLowerCase().trim();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          localPodcastMatches.push({
            id: item.id || `gen-${title}`,
            title: title,
            publisher: author || 'Podcast',
            feedUrl: item.feedUrl,
            coverUrl: item.image || item.coverUrl,
            category: (item.categories && item.categories[0]) || 'Podcast',
            description: desc,
            episodes: []
          });
        }
      }
    }

    // 4. Popular Podcasts Data
    for (const p of POPULAR_TURKISH_PODCASTS) {
      if (
        p.title.toLowerCase().includes(normalizedQuery) ||
        p.publisher.toLowerCase().includes(normalizedQuery) ||
        p.category.toLowerCase().includes(normalizedQuery)
      ) {
        const key = (p.feedUrl || p.title).toLowerCase().trim();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          localPodcastMatches.push(p);
        }
      }
    }
  }

  const matchingPodcasts = localPodcastMatches.slice(0, 12);

  // Search Countries
  const matchingCountries = normalizedQuery
    ? ALL_COUNTRIES.filter(
        c =>
          c.name.toLowerCase().includes(normalizedQuery) ||
          c.code.toLowerCase().includes(normalizedQuery) ||
          (COUNTRY_NAMES_TR[c.code] && COUNTRY_NAMES_TR[c.code].toLowerCase().includes(normalizedQuery))
      ).slice(0, 4)
    : [];

  const hasResults = matchingStations.length > 0 || matchingPodcasts.length > 0 || matchingCountries.length > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="relative flex items-center px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <Search className="w-5 h-5 text-emerald-500 shrink-0 mr-3" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Radyo, podcast, konu veya ülke ara... (Örn: Power FM, Evrim Ağacı)"
            className="w-full bg-transparent text-sm md:text-base font-medium text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none"
          />
          {isSearchingLive && (
            <Loader2 className="w-4 h-4 text-emerald-500 animate-spin shrink-0 mr-2" strokeWidth={1.5} />
          )}
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-[#222226] text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
          <button
            onClick={onClose}
            className="ml-2 px-2.5 py-1 text-xs font-mono font-semibold rounded-lg bg-zinc-100 dark:bg-[#222226] text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            ESC
          </button>
        </div>

        {/* Results Body */}
        <div className="p-5 overflow-y-auto space-y-6 flex-1">
          {!normalizedQuery ? (
            <div className="py-10 text-center space-y-3 text-zinc-400 dark:text-zinc-500">
              <Search className="w-10 h-10 mx-auto opacity-50 text-emerald-500" strokeWidth={1.5} />
              <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">Tüm platformda anında arama yapın</p>
              <div className="flex flex-wrap justify-center gap-2 pt-1 text-[11px]">
                <span className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 inline-flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.5} /> Canlı Radyolar
                </span>
                <span className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 inline-flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.5} /> Podcast Bölümleri
                </span>
                <span className="px-3 py-1 rounded-lg bg-zinc-100 dark:bg-[#121215] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.5} /> Dünya Ülkeleri
                </span>
              </div>
            </div>
          ) : !hasResults ? (
            <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              "{query}" aramanızla eşleşen sonuç bulunamadı.
            </div>
          ) : (
            <>
              {/* Radio Stations Results */}
              {matchingStations.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5" strokeWidth={1.5} /> Canlı Radyolar ({matchingStations.length})
                  </h4>
                  <div className="space-y-1.5">
                    {matchingStations.map(station => (
                      <div
                        key={station.id || station.stationuuid}
                        onClick={() => {
                          onPlayStation(station);
                          onClose();
                        }}
                        className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] hover:bg-zinc-100 dark:hover:bg-[#202024] border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 transition-colors cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {station.favicon ? (
                            <img
                              src={station.favicon}
                              alt={station.name}
                              className="w-10 h-10 rounded-lg object-cover shrink-0 border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#222226]"
                              onError={e => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-zinc-200 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-emerald-500 shrink-0">
                              <Radio className="w-4 h-4" strokeWidth={1.5} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h5 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                              {station.name}
                            </h5>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                              {station.tags || station.country || 'Radyo'}
                            </p>
                          </div>
                        </div>
                        <button className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.5} />
                          <span>Dinle</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Podcast Results */}
              {matchingPodcasts.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5" strokeWidth={1.5} /> Podcast Serileri ({matchingPodcasts.length})
                  </h4>
                  <div className="space-y-1.5">
                    {matchingPodcasts.map(pod => {
                      const targetShow: PodcastShow = {
                        id: pod.id,
                        title: pod.title,
                        publisher: pod.publisher,
                        feedUrl: pod.feedUrl,
                        coverUrl: pod.coverUrl,
                        category: pod.category,
                        description: pod.description,
                        episodes: []
                      };

                      return (
                        <div
                          key={pod.id}
                          onClick={() => {
                            window.dispatchEvent(new CustomEvent('openPodcastShow', { detail: { show: targetShow } }));
                            onClose();
                          }}
                          className="flex items-center justify-between p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] hover:bg-zinc-100 dark:hover:bg-[#202024] border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {pod.coverUrl ? (
                              <img
                                src={pod.coverUrl}
                                alt={pod.title}
                                className="w-10 h-10 rounded-lg object-cover shrink-0 border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-[#222226]"
                                onError={e => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-zinc-200 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-emerald-500 shrink-0">
                                <Mic className="w-4 h-4" strokeWidth={1.5} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <h5 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                                {pod.title}
                              </h5>
                              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                                {pod.publisher} • {pod.category}
                              </p>
                            </div>
                          </div>
                          <button className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 font-semibold text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 shrink-0 ml-2">
                            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                            <span>İncele</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Country Results */}
              {matchingCountries.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" strokeWidth={1.5} /> Ülkeler
                  </h4>
                  <div className="grid grid-cols-2 gap-2.5">
                    {matchingCountries.map(c => (
                      <div
                        key={c.code}
                        onClick={() => {
                          onSelectCountry(c.code);
                          onClose();
                        }}
                        className="flex items-center gap-2.5 p-3 rounded-xl bg-zinc-50 dark:bg-[#121215] hover:bg-zinc-100 dark:hover:bg-[#202024] border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/40 transition-colors cursor-pointer group"
                      >
                        <span className="text-lg">{c.flag}</span>
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 truncate">
                          {COUNTRY_NAMES_TR[c.code] || c.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer info */}
        <div className="px-5 py-3 bg-zinc-50 dark:bg-[#121215] border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 dark:text-zinc-400 flex justify-between items-center">
          <span>İpucu: İstediğiniz an <kbd className="px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-[#222226] text-zinc-700 dark:text-zinc-300 font-mono text-[10px]">Cmd + K</kbd> ile aramayı açabilirsiniz.</span>
        </div>
      </div>
    </div>,
    document.body
  );
};

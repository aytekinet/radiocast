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
  TrendingUp,
  Sparkles
} from 'lucide-react';
import { RadioStation, PodcastShow, PodcastEpisode } from '../types';
import { ALL_TURKISH_STATIONS } from '../data/fallbackStations';
import { CURATED_TURKISH_PODCASTS } from '../data/curatedTurkishPodcasts';
import { normalizeTurkishText, calculateRelevanceScore } from '../utils/turkishSearch';
import { searchStations } from '../services/radioApi';
import { searchPodcasts } from '../services/podcastApi';

interface MobileSearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onNavigateToSearch: (query: string, type?: 'all' | 'radio' | 'podcast') => void;
  onPlayStation: (station: RadioStation) => void;
  onOpenPodcastShow?: (show: PodcastShow) => void;
  onPlayPodcastEpisode?: (episode: PodcastEpisode) => void;
}

const POPULAR_SEARCH_CHIPS = [
  'Kral Pop',
  'TRT FM',
  'Evrim Ağacı',
  'Kafa Radyo',
  'Aposto Altı Otuz',
  'PowerTürk',
  'SlowTürk',
  'Yazılımcının Dünyası',
  'Haber',
  'Spor'
];

function getMonogram(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const MobileSearchOverlay: React.FC<MobileSearchOverlayProps> = ({
  isOpen,
  onClose,
  searchQuery,
  setSearchQuery,
  onNavigateToSearch,
  onPlayStation,
  onOpenPodcastShow,
  onPlayPodcastEpisode
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [remoteStations, setRemoteStations] = useState<RadioStation[]>([]);
  const [remotePodcasts, setRemotePodcasts] = useState<PodcastShow[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);
  const pushedHistoryRef = useRef(false);

  // Auto-focus input when opened & prevent iOS zoom with 16px font
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 60);

      // Push history state so Android gesture/hardware back button closes this overlay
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
    }
  }, [isOpen, onClose]);

  // Handle explicit close via Back Arrow button
  const handleBackClose = useCallback(() => {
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

  // Turkish-aware normalized query
  const normalizedQuery = useMemo(() => normalizeTurkishText(searchQuery), [searchQuery]);

  // Remote debounced search for queries >= 2 chars
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setRemoteStations([]);
      setRemotePodcasts([]);
      setIsSearchingRemote(false);
      return;
    }

    setIsSearchingRemote(true);
    const timer = setTimeout(async () => {
      try {
        const [stRes, podRes] = await Promise.allSettled([
          searchStations({ q: trimmed }),
          searchPodcasts(trimmed)
        ]);
        if (stRes.status === 'fulfilled') {
          setRemoteStations(stRes.value || []);
        }
        if (podRes.status === 'fulfilled') {
          // Strictly Turkish podcasts only
          const filteredPods = (podRes.value || []).filter(p => {
            const lang = ((p as any).language || '').toLowerCase();
            return !lang || lang.startsWith('tr') || lang.includes('turkish');
          });
          setRemotePodcasts(filteredPods);
        }
      } catch {
        // ignore network error
      } finally {
        setIsSearchingRemote(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Local scored stations + deduplicated remote
  const matchingStations = useMemo(() => {
    if (!normalizedQuery) return [];
    const seenUuids = new Set<string>();
    const seenNames = new Set<string>();
    const list: RadioStation[] = [];

    // 1. Scored local stations
    const scoredLocal = ALL_TURKISH_STATIONS
      .map(station => ({
        station,
        score: calculateRelevanceScore(station.name, '', station.tags || '', '', normalizedQuery)
      }))
      .filter(m => m.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(m => m.station);

    for (const s of scoredLocal) {
      const id = s.stationuuid || s.id;
      const cleanName = s.name.toLowerCase().trim();
      if (!seenUuids.has(id) && !seenNames.has(cleanName)) {
        seenUuids.add(id);
        seenNames.add(cleanName);
        list.push(s);
      }
    }

    // 2. Remote station search results
    for (const s of remoteStations) {
      const id = s.stationuuid || s.id;
      const cleanName = s.name.toLowerCase().trim();
      if (!seenUuids.has(id) && !seenNames.has(cleanName)) {
        seenUuids.add(id);
        seenNames.add(cleanName);
        list.push(s);
      }
    }

    return list.slice(0, 8);
  }, [normalizedQuery, remoteStations]);

  // Local scored Turkish podcasts + remote
  const matchingPodcasts = useMemo(() => {
    if (!normalizedQuery) return [];
    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const list: PodcastShow[] = [];

    // 1. Curated Turkish podcasts
    const scoredCurated = CURATED_TURKISH_PODCASTS
      .map(podcast => ({
        podcast: {
          id: podcast.id,
          title: podcast.title,
          publisher: podcast.publisher,
          feedUrl: podcast.feedUrl,
          coverUrl: podcast.coverUrl,
          category: podcast.category,
          description: podcast.description,
          lastEpisodeDate: (podcast as any).lastEpisodeDate || (podcast as any).dateLabel || '',
          episodes: []
        } as PodcastShow,
        score: calculateRelevanceScore(podcast.title, podcast.publisher, podcast.category, podcast.description, normalizedQuery)
      }))
      .filter(m => m.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(m => m.podcast);

    for (const p of scoredCurated) {
      const cleanTitle = p.title.toLowerCase().trim();
      if (!seenIds.has(p.id) && !seenTitles.has(cleanTitle)) {
        seenIds.add(p.id);
        seenTitles.add(cleanTitle);
        list.push(p);
      }
    }

    // 2. Remote Turkish podcasts
    for (const p of remotePodcasts) {
      const cleanTitle = p.title.toLowerCase().trim();
      if (!seenIds.has(p.id) && !seenTitles.has(cleanTitle)) {
        seenIds.add(p.id);
        seenTitles.add(cleanTitle);
        list.push(p);
      }
    }

    return list.slice(0, 6);
  }, [normalizedQuery, remotePodcasts]);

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

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#FAFAFA] dark:bg-[#0E0E10] text-zinc-900 dark:text-zinc-100 select-none overscroll-contain h-[100dvh]">
      {/* Search Header Bar */}
      <div className="flex items-center gap-2.5 px-3 py-3 bg-white dark:bg-[#121215] border-b border-zinc-200 dark:border-zinc-800 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {/* Back Button */}
        <button
          type="button"
          onClick={handleBackClose}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-[#202024] active:scale-95 transition-colors cursor-pointer"
          aria-label="Aramayı Kapat ve Geri Dön"
        >
          <ArrowLeft className="w-5 h-5" strokeWidth={1.5} />
        </button>

        {/* Search Input Box */}
        <div className="flex-1 relative flex items-center">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 pointer-events-none" strokeWidth={1.5} />
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Radyo veya podcast ara..."
            style={{ fontSize: '16px' }}
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-zinc-100 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-base focus:outline-none focus:border-emerald-500 transition-colors"
          />

          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                inputRef.current?.focus();
              }}
              className="absolute right-0 top-0 bottom-0 w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              aria-label="Aramayı Temizle"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {/* Submit "Ara" Button */}
        {searchQuery.trim() && (
          <button
            type="button"
            onClick={handleSubmitSearch}
            className="h-11 px-4 min-h-[44px] rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-xs hover:bg-emerald-400 active:scale-95 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span>Ara</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Scrollable Results & Suggestions Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 overscroll-contain pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {/* Loading Spinner Indicator */}
        {isSearchingRemote && (
          <div className="flex items-center justify-center gap-2 py-1 text-xs text-emerald-600 dark:text-emerald-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
            <span>Arama sonuçları güncelleniyor...</span>
          </div>
        )}

        {/* When Query is Empty: Show Popular Searches */}
        {!normalizedQuery ? (
          <div className="space-y-5 pt-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
              <span>Popüler Aramalar</span>
            </div>

            <div className="flex flex-wrap gap-2">
              {POPULAR_SEARCH_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setSearchQuery(chip);
                    inputRef.current?.focus();
                  }}
                  className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-[#202024] border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer active:scale-95"
                >
                  {chip}
                </button>
              ))}
            </div>

            {/* Quick Hints */}
            <div className="p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
                Hızlı Arama İpuçları
              </p>
              <p className="text-[11px] leading-relaxed">
                İstasyon adı (örn. <em>Kral Pop</em>), müzik türü (örn. <em>Pop, Haber</em>) veya podcast yayıncısı (örn. <em>Evrim Ağacı</em>) yazarak arayabilirsiniz.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* "Tüm Sonuçları Gör" Prominent Action Card */}
            <div
              onClick={handleSubmitSearch}
              className="p-3.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between cursor-pointer active:scale-[0.99] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Search className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.5} />
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  "{searchQuery}" için tüm sonuçları gör
                </span>
              </div>
              <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-semibold shrink-0">
                <span>Sonuçlar</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </div>
            </div>

            {/* Matching Radio Stations Section */}
            {matchingStations.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5" strokeWidth={1.5} /> Radyolar ({matchingStations.length})
                  </span>
                </div>

                <div className="space-y-2">
                  {matchingStations.map((station) => {
                    const stId = station.stationuuid || station.id;
                    return (
                      <div
                        key={stId}
                        onClick={() => {
                          onPlayStation(station);
                          handleBackClose();
                        }}
                        className="p-3 rounded-xl bg-white dark:bg-[#18181B] hover:bg-zinc-50 dark:hover:bg-[#202024] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 min-w-[40px] rounded-lg bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center font-bold text-xs text-emerald-600 dark:text-emerald-400 shrink-0">
                            {getMonogram(station.name)}
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                              {station.name}
                            </h4>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                              {station.tags || 'Canlı Radyo • Türkiye'}
                            </p>
                          </div>
                        </div>

                        {/* Play Button */}
                        <div className="w-8 h-8 rounded-full bg-emerald-500 text-zinc-950 flex items-center justify-center shrink-0">
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" strokeWidth={1.5} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Matching Turkish Podcasts Section */}
            {matchingPodcasts.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5" strokeWidth={1.5} /> Türkçe Podcastler ({matchingPodcasts.length})
                  </span>
                </div>

                <div className="space-y-2">
                  {matchingPodcasts.map((podcast) => (
                    <div
                      key={podcast.id}
                      onClick={() => {
                        if (onOpenPodcastShow) {
                          onOpenPodcastShow(podcast);
                        } else {
                          handleSubmitSearch();
                        }
                        handleBackClose();
                      }}
                      className="p-3 rounded-xl bg-white dark:bg-[#18181B] hover:bg-zinc-50 dark:hover:bg-[#202024] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Podcast Cover or Monogram */}
                        {podcast.coverUrl ? (
                          <img
                            src={podcast.coverUrl}
                            alt={podcast.title}
                            className="w-10 h-10 min-w-[40px] rounded-lg object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <div className="w-10 h-10 min-w-[40px] rounded-lg bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center font-bold text-xs text-emerald-600 dark:text-emerald-400 shrink-0">
                            {getMonogram(podcast.title)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 truncate">
                            {podcast.title}
                          </h4>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {podcast.publisher} {(podcast as any).lastEpisodeDate || (podcast as any).dateLabel ? `• Son bölüm: ${(podcast as any).lastEpisodeDate || (podcast as any).dateLabel}` : ''}
                          </p>
                        </div>
                      </div>

                      <ArrowRight className="w-4 h-4 text-zinc-400 dark:text-zinc-500 shrink-0 mr-1" strokeWidth={1.5} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State */}
            {matchingStations.length === 0 && matchingPodcasts.length === 0 && !isSearchingRemote && (
              <div className="py-12 px-4 text-center space-y-3">
                <Search className="w-10 h-10 text-zinc-400 dark:text-zinc-600 mx-auto" strokeWidth={1.5} />
                <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">Sonuç bulunamadı</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-xs mx-auto">
                  "{searchQuery}" aramanızla eşleşen radyo veya Türkçe podcast bulunamadı.
                </p>
                <button
                  type="button"
                  onClick={handleSubmitSearch}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-xs hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  Geniş Kapsamlı Arama Yap
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Heart,
  Search,
  ArrowUpDown,
  Trash2,
  Radio,
  Mic,
  Headphones,
  Play,
  Pause,
  ChevronRight,
  Calendar,
  Clock,
  RefreshCw,
  ListPlus,
  Check,
  X
} from 'lucide-react';
import { Playlist, RadioStation, PodcastShow, PodcastEpisode } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { isSyntheticPodcastStation } from '../services/storage';

interface FavoritesViewProps {
  favorites: RadioStation[];
  favoritePodcasts?: PodcastShow[];
  favoriteEpisodes?: PodcastEpisode[];
  currentStation: RadioStation | null;
  currentEpisodeId?: string | null;
  isPlaying: boolean;
  playbackStatus?: PlaybackStatus;
  onPlayStation: (station: RadioStation, queue?: RadioStation[]) => void;
  onPlayPodcastEpisode?: (episode: PodcastEpisode, episodes?: PodcastEpisode[]) => void;
  onToggleFavorite: (station: RadioStation) => void;
  onToggleFavoritePodcast?: (show: PodcastShow) => void;
  onToggleFavoriteEpisode?: (episode: PodcastEpisode) => void;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, stationUuid: string) => void;
  onClearAllFavorites: () => void;
  onOpenPodcastShow?: (show: PodcastShow) => void;
}

function getStationMonogram(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const StationCardBadge: React.FC<{ station: RadioStation; isActive: boolean; isPlaying: boolean }> = ({
  station,
  isActive,
  isPlaying
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="relative shrink-0">
      {isPlaying && (
        <div className="absolute -inset-1.5 rounded-xl bg-emerald-500/20 blur-md pointer-events-none" />
      )}
      {station.favicon && !imgError ? (
        <div
          className={`relative w-11 h-11 rounded-xl overflow-hidden bg-zinc-100 dark:bg-[#222226] border flex items-center justify-center ${
            isActive ? 'border-emerald-500/50' : 'border-zinc-200 dark:border-zinc-700/60'
          }`}
        >
          <img
            src={station.favicon}
            alt={station.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        </div>
      ) : (
        <div
          className={`relative w-11 h-11 rounded-xl flex items-center justify-center font-semibold text-[11px] tracking-tight text-center leading-tight px-1 ${
            isActive
              ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
              : 'bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-200'
          }`}
        >
          {getStationMonogram(station.name)}
        </div>
      )}
    </div>
  );
};

const ArtworkWithFallback: React.FC<{ src?: string; alt: string; isPlaying?: boolean }> = ({
  src,
  alt,
  isPlaying
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="relative shrink-0">
      {isPlaying && (
        <div className="absolute -inset-1.5 rounded-xl bg-emerald-500/20 blur-md pointer-events-none" />
      )}
      {src && !imgError ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="relative w-11 h-11 rounded-xl object-cover border border-zinc-200 dark:border-zinc-700/60 bg-zinc-100 dark:bg-[#222226]"
        />
      ) : (
        <div className="relative w-11 h-11 rounded-xl border border-zinc-200 dark:border-zinc-700/60 bg-zinc-100 dark:bg-[#222226] flex items-center justify-center text-emerald-600 dark:text-emerald-400">
          <Mic className="w-5 h-5" strokeWidth={1.5} />
        </div>
      )}
    </div>
  );
};

export const FavoritesView: React.FC<FavoritesViewProps> = React.memo(({
  favorites,
  favoritePodcasts = [],
  favoriteEpisodes = [],
  currentStation,
  currentEpisodeId,
  isPlaying,
  playbackStatus,
  onPlayStation,
  onPlayPodcastEpisode,
  onToggleFavorite,
  onToggleFavoritePodcast,
  onToggleFavoriteEpisode,
  playlists,
  onAddToPlaylist,
  onClearAllFavorites,
  onOpenPodcastShow
}) => {
  const cleanRadios = useMemo(
    () => favorites.filter((s) => !isSyntheticPodcastStation(s)),
    [favorites]
  );

  const [activeFavTab, setActiveFavTab] = useState<'radios' | 'podcasts' | 'episodes'>(() => {
    if (cleanRadios.length > 0) return 'radios';
    if (favoritePodcasts.length > 0) return 'podcasts';
    if (favoriteEpisodes.length > 0) return 'episodes';
    return 'radios';
  });

  const [filterQuery, setFilterQuery] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'recent'>('recent');
  const [openPlaylistMenuId, setOpenPlaylistMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openPlaylistMenuId) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenPlaylistMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openPlaylistMenuId]);

  const normalizedQuery = filterQuery.trim().toLowerCase();

  const filteredRadios = cleanRadios.filter((s) => {
    if (!normalizedQuery) return true;
    return (
      s.name.toLowerCase().includes(normalizedQuery) ||
      (s.tags && s.tags.toLowerCase().includes(normalizedQuery)) ||
      (s.mainCategory && s.mainCategory.toLowerCase().includes(normalizedQuery)) ||
      (s.state && s.state.toLowerCase().includes(normalizedQuery))
    );
  });

  const sortedRadios = [...filteredRadios].sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name, 'tr');
    return 0;
  });

  const filteredPodcasts = favoritePodcasts.filter((p) => {
    if (!normalizedQuery) return true;
    return (
      p.title.toLowerCase().includes(normalizedQuery) ||
      (p.publisher && p.publisher.toLowerCase().includes(normalizedQuery)) ||
      (p.category && p.category.toLowerCase().includes(normalizedQuery))
    );
  });

  const filteredEpisodes = favoriteEpisodes.filter((e) => {
    if (!normalizedQuery) return true;
    return (
      e.title.toLowerCase().includes(normalizedQuery) ||
      e.showTitle.toLowerCase().includes(normalizedQuery)
    );
  });

  const totalFavoritesCount = cleanRadios.length + favoritePodcasts.length + favoriteEpisodes.length;

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-14">
      {/* Top Header & Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-50 tracking-tight flex items-center gap-3">
            <Heart className="w-5 h-5 text-emerald-500" strokeWidth={1.5} />
            <span>Favorilerim</span>
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              · {totalFavoritesCount}
            </span>
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
            Favorilere eklediğiniz canlı radyolar, podcast serileri ve bölümler
          </p>
        </div>

        <div className="grid grid-cols-3 sm:inline-flex sm:items-center gap-1 p-1 bg-zinc-100 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-xl text-[11px] sm:text-xs shrink-0 w-full sm:w-auto">
          <button
            onClick={() => setActiveFavTab('radios')}
            className={`px-2 sm:px-3.5 py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeFavTab === 'radios'
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Radio className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            <span className="truncate">Radyolar ({cleanRadios.length})</span>
          </button>

          <button
            onClick={() => setActiveFavTab('podcasts')}
            className={`px-2 sm:px-3.5 py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeFavTab === 'podcasts'
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Mic className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            <span className="truncate">Podcastler ({favoritePodcasts.length})</span>
          </button>

          <button
            onClick={() => setActiveFavTab('episodes')}
            className={`px-2 sm:px-3.5 py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              activeFavTab === 'episodes'
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Headphones className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
            <span className="truncate">Bölümler ({favoriteEpisodes.length})</span>
          </button>
        </div>
      </div>

      {/* Filter Search & Controls Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={
              activeFavTab === 'radios'
                ? 'Favori radyolar arasında ara...'
                : activeFavTab === 'podcasts'
                ? 'Favori podcastler arasında ara...'
                : 'Favori bölümler arasında ara...'
            }
            className="w-full pl-10 pr-8 py-2.5 text-xs rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              aria-label="Aramayı temizle"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        {activeFavTab === 'radios' && cleanRadios.length > 0 && (
          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 rounded-xl p-1 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 ml-1.5" strokeWidth={1.5} />
              <button
                onClick={() => setSortBy('recent')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  sortBy === 'recent'
                    ? 'bg-emerald-500 text-zinc-950 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                Son Eklenen
              </button>
              <button
                onClick={() => setSortBy('name')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  sortBy === 'name'
                    ? 'bg-emerald-500 text-zinc-950 font-semibold'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                İsim A-Z
              </button>
            </div>

            <button
              onClick={onClearAllFavorites}
              className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-500 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Favori radyoları temizle"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Radyoları Temizle</span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: RADIOS */}
      {activeFavTab === 'radios' && (
        <>
          {cleanRadios.length === 0 ? (
            <div className="py-16 text-center space-y-3 bg-white dark:bg-[#18181B] rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8">
              <Radio className="w-10 h-10 text-zinc-400 dark:text-zinc-600 mx-auto" strokeWidth={1.5} />
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Henüz favori radyonuz bulunmuyor
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto mt-1">
                  Beğendiğiniz radyoların yanındaki kalp ikonuna dokunarak favorilerinize ekleyebilirsiniz.
                </p>
              </div>
            </div>
          ) : sortedRadios.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-[#18181B] rounded-2xl border border-zinc-200 dark:border-zinc-800">
              Aramanızla eşleşen favori radyo bulunamadı.
            </div>
          ) : (
            <div ref={menuContainerRef} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sortedRadios.map((station) => {
                const stId = station.stationuuid || station.id;
                const isCurrent =
                  currentStation?.stationuuid === station.stationuuid ||
                  (!!currentStation?.id && currentStation.id === station.id);
                const isBuffering =
                  isCurrent && (playbackStatus === 'connecting' || playbackStatus === 'buffering');
                const isPlayingThis = isCurrent && isPlaying && !isBuffering;

                const subtitleParts: string[] = [];
                if (station.mainCategory) subtitleParts.push(station.mainCategory);
                else if (station.tags) subtitleParts.push(station.tags.split(',').slice(0, 2).join(' · '));
                const locationLabel =
                  station.state && station.state !== 'Turkey'
                    ? station.state
                    : station.country || '';
                if (locationLabel) subtitleParts.push(locationLabel);
                const subtitle = subtitleParts.join(' · ') || 'Canlı Radyo';

                const isMenuOpen = openPlaylistMenuId === stId;

                return (
                  <div
                    key={stId}
                    onClick={() => onPlayStation(station, sortedRadios)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 group relative ${
                      isCurrent
                        ? 'bg-emerald-500/[0.08] border-emerald-500/40'
                        : 'bg-white dark:bg-[#18181B] border-zinc-200 dark:border-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <StationCardBadge station={station} isActive={isCurrent} isPlaying={isPlayingThis} />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <h3
                            className={`font-semibold text-sm truncate transition-colors ${
                              isCurrent
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                            }`}
                          >
                            {station.name}
                          </h3>
                          {isPlayingThis && (
                            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                              Canlı
                            </span>
                          )}
                          {isBuffering && (
                            <span className="shrink-0 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              Bağlanıyor...
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {playlists.length > 0 && (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenPlaylistMenuId(isMenuOpen ? null : stId);
                            }}
                            title="Çalma Listesine Ekle"
                            aria-label="Çalma Listesine Ekle"
                            className="p-2 rounded-full text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-white transition-colors cursor-pointer"
                          >
                            <ListPlus className="w-4 h-4" strokeWidth={1.5} />
                          </button>

                          {isMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-9 z-30 w-48 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 shadow-2xl py-1.5 text-xs"
                            >
                              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                                Listeye Ekle
                              </div>
                              {playlists.map((pl) => {
                                const alreadyIn = pl.stationUuids.includes(station.stationuuid);
                                return (
                                  <button
                                    key={pl.id}
                                    type="button"
                                    onClick={() => {
                                      onAddToPlaylist(pl.id, station.stationuuid);
                                      setOpenPlaylistMenuId(null);
                                    }}
                                    className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#202024] transition-colors cursor-pointer"
                                  >
                                    <span className="truncate">{pl.name}</span>
                                    {alreadyIn && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" strokeWidth={1.5} />}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(station);
                        }}
                        title="Favorilerden Çıkar"
                        aria-label="Favorilerden Çıkar"
                        className="p-2 rounded-full text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Heart className="w-4 h-4 fill-current" strokeWidth={1.5} />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayStation(station, sortedRadios);
                        }}
                        title={isPlayingThis ? 'Durdur' : 'Oynat'}
                        aria-label={isPlayingThis ? 'Durdur' : 'Oynat'}
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                          isPlayingThis || isBuffering
                            ? 'bg-emerald-500 text-zinc-950'
                            : 'bg-zinc-100 dark:bg-[#242429] text-zinc-700 dark:text-zinc-200 group-hover:bg-emerald-500 group-hover:text-zinc-950'
                        }`}
                      >
                        {isBuffering ? (
                          <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                        ) : isPlayingThis ? (
                          <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TAB 2: PODCAST SHOWS */}
      {activeFavTab === 'podcasts' && (
        <>
          {favoritePodcasts.length === 0 ? (
            <div className="py-16 text-center space-y-3 bg-white dark:bg-[#18181B] rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8">
              <Mic className="w-10 h-10 text-zinc-400 dark:text-zinc-600 mx-auto" strokeWidth={1.5} />
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Henüz favori podcast seriniz bulunmuyor
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto mt-1">
                  Podcast sayfasındaki serilerin üzerindeki kalp ikonuna dokunarak favori listenize ekleyebilirsiniz.
                </p>
              </div>
            </div>
          ) : filteredPodcasts.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-[#18181B] rounded-2xl border border-zinc-200 dark:border-zinc-800">
              Aramanızla eşleşen favori podcast bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredPodcasts.map((show) => (
                <div
                  key={show.id || show.feedUrl}
                  onClick={() => onOpenPodcastShow && onOpenPodcastShow(show)}
                  className="p-4 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700 transition-all cursor-pointer flex items-center justify-between gap-4 group"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <ArtworkWithFallback src={show.coverUrl} alt={show.title} />

                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                        {show.title}
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {[show.publisher, show.category].filter(Boolean).join(' · ') || 'Podcast Serisi'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onToggleFavoritePodcast && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoritePodcast(show);
                        }}
                        title="Favorilerden Çıkar"
                        aria-label="Favorilerden Çıkar"
                        className="p-2 rounded-full text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Heart className="w-4 h-4 fill-current" strokeWidth={1.5} />
                      </button>
                    )}

                    <div className="w-9 h-9 rounded-full bg-zinc-100 dark:bg-[#242429] text-zinc-700 dark:text-zinc-200 group-hover:bg-emerald-500 group-hover:text-zinc-950 flex items-center justify-center transition-all">
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 3: PODCAST EPISODES */}
      {activeFavTab === 'episodes' && (
        <>
          {favoriteEpisodes.length === 0 ? (
            <div className="py-16 text-center space-y-3 bg-white dark:bg-[#18181B] rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8">
              <Headphones className="w-10 h-10 text-zinc-400 dark:text-zinc-600 mx-auto" strokeWidth={1.5} />
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Henüz favori podcast bölümünüz bulunmuyor
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto mt-1">
                  Podcast detay sayfasındaki veya oynatıcıdaki kalp ikonuna basarak bölümleri listenize kaydedebilirsiniz.
                </p>
              </div>
            </div>
          ) : filteredEpisodes.length === 0 ? (
            <div className="py-12 text-center text-xs text-zinc-500 dark:text-zinc-400 bg-white dark:bg-[#18181B] rounded-2xl border border-zinc-200 dark:border-zinc-800">
              Aramanızla eşleşen favori bölüm bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredEpisodes.map((ep) => {
                const isThisCurrent = currentEpisodeId === ep.id;
                const isThisPlaying = isThisCurrent && isPlaying;

                return (
                  <div
                    key={ep.id}
                    onClick={() => onPlayPodcastEpisode && onPlayPodcastEpisode(ep, filteredEpisodes)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 group ${
                      isThisCurrent
                        ? 'bg-emerald-500/[0.08] border-emerald-500/40'
                        : 'bg-white dark:bg-[#18181B] border-zinc-200 dark:border-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <ArtworkWithFallback src={ep.coverUrl} alt={ep.title} isPlaying={isThisPlaying} />

                      <div className="min-w-0 flex-1">
                        <h3
                          className={`text-sm font-semibold truncate transition-colors ${
                            isThisCurrent
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                          }`}
                        >
                          {ep.title}
                        </h3>

                        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 min-w-0">
                          <span className="font-medium text-emerald-600 dark:text-emerald-400 truncate">
                            {ep.showTitle}
                          </span>
                          {ep.publishedDate && (
                            <span className="hidden sm:inline-flex items-center gap-1 shrink-0">
                              <span>·</span>
                              <Calendar className="w-3 h-3" strokeWidth={1.5} />
                              {ep.publishedDate}
                            </span>
                          )}
                          {ep.durationSeconds > 0 && (
                            <span className="inline-flex items-center gap-1 shrink-0 font-mono tabular-nums">
                              <span>·</span>
                              <Clock className="w-3 h-3" strokeWidth={1.5} />
                              {Math.floor(ep.durationSeconds / 60)} dk
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onToggleFavoriteEpisode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavoriteEpisode(ep);
                          }}
                          title="Favorilerden Çıkar"
                          aria-label="Favorilerden Çıkar"
                          className="p-2 rounded-full text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Heart className="w-4 h-4 fill-current" strokeWidth={1.5} />
                        </button>
                      )}

                      {onPlayPodcastEpisode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayPodcastEpisode(ep, filteredEpisodes);
                          }}
                          title={isThisPlaying ? 'Duraklat' : 'Dinle'}
                          aria-label={isThisPlaying ? 'Duraklat' : 'Dinle'}
                          className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                            isThisPlaying
                              ? 'bg-emerald-500 text-zinc-950'
                              : 'bg-zinc-100 dark:bg-[#242429] text-zinc-700 dark:text-zinc-200 group-hover:bg-emerald-500 group-hover:text-zinc-950'
                          }`}
                        >
                          {isThisPlaying ? (
                            <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
});

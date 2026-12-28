import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  Mic,
  Play,
  Pause,
  ChevronRight,
  Globe,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { RadioStation, PodcastShow, PodcastEpisode, Playlist, ThemePalette } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { runUnifiedSearch, SearchScope, EpisodeSearchHit } from '../services/searchService';
import { ALL_COUNTRIES } from '../constants/categories';
import { PODCAST_CATEGORY_DEFS } from '../utils/podcastCategories';
import {
  formatVerifiedDate,
  formatDurationLabel,
  isGenericPlaceholderDescription,
} from '../utils/formatters';
import { StationCard } from './StationCard';

interface SearchResultsViewProps {
  initialQuery: string;
  initialType?: SearchScope;
  selectedCountry?: string;
  activeCountryStations?: RadioStation[];
  onPlayStation: (station: RadioStation, queue?: RadioStation[]) => void;
  onPlayPodcastEpisode: (episode: PodcastEpisode, episodes?: PodcastEpisode[]) => void;
  onOpenPodcastShow: (show: PodcastShow) => void;
  onToggleFavoriteStation: (station: RadioStation) => void;
  onToggleFavoritePodcast: (show: PodcastShow) => void;
  favorites: RadioStation[];
  favoritePodcasts: PodcastShow[];
  currentStation: RadioStation | null;
  currentEpisodeId: string | null;
  isPlaying: boolean;
  playbackStatus?: PlaybackStatus;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, stationUuid: string) => void;
  themePalette?: ThemePalette;
  onUpdateQuery?: (q: string) => void;
  onUpdateType?: (type: SearchScope) => void;
}

export const SearchResultsView: React.FC<SearchResultsViewProps> = ({
  initialQuery,
  initialType = 'all',
  selectedCountry = 'TR',
  activeCountryStations = [],
  onPlayStation,
  onPlayPodcastEpisode,
  onOpenPodcastShow,
  onToggleFavoriteStation,
  favorites,
  currentStation,
  currentEpisodeId,
  isPlaying,
  playbackStatus = 'idle',
  playlists,
  onAddToPlaylist,
  onUpdateQuery,
  onUpdateType,
}) => {
  const [activeTab, setActiveTab] = useState<SearchScope>(initialType);
  const [mobileInput, setMobileInput] = useState(initialQuery);
  const [globalMode, setGlobalMode] = useState(false);

  // Episode search sort & filter controls
  const [episodeSort, setEpisodeSort] = useState<'relevant' | 'newest'>('relevant');
  const [episodeDuration, setEpisodeDuration] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [episodeDate, setEpisodeDate] = useState<'all' | '7d' | '30d' | '1y'>('all');
  const [episodeCategory, setEpisodeCategory] = useState<string>('all');

  const [radios, setRadios] = useState<RadioStation[]>([]);
  const [podcasts, setPodcasts] = useState<PodcastShow[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeSearchHit[]>([]);
  const [episodeTotal, setEpisodeTotal] = useState(0);
  const [episodeError, setEpisodeError] = useState<string | null>(null);
  const [loadingRadios, setLoadingRadios] = useState(false);
  const [loadingPodcasts, setLoadingPodcasts] = useState(false);
  const [loadingEpisodes, setLoadingEpisodes] = useState(false);
  const [radioError, setRadioError] = useState(false);
  const [podcastError, setPodcastError] = useState(false);
  const [preferRadiosFirst, setPreferRadiosFirst] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    setActiveTab(initialType);
  }, [initialType]);

  useEffect(() => {
    setMobileInput(initialQuery);
    setGlobalMode(false);
  }, [initialQuery, selectedCountry]);

  const effectiveCountry = globalMode ? 'GLOBAL' : (selectedCountry || 'TR').toUpperCase();

  const countryLabel = useMemo(() => {
    if (globalMode) return 'Tüm ülkeler';
    const c = ALL_COUNTRIES.find((x) => x.code === effectiveCountry);
    return c?.name || effectiveCountry;
  }, [globalMode, effectiveCountry]);

  useEffect(() => {
    const q = initialQuery.trim();
    abortRef.current?.abort();

    if (!q) {
      setRadios([]);
      setPodcasts([]);
      setEpisodes([]);
      setEpisodeTotal(0);
      setEpisodeError(null);
      setLoadingRadios(false);
      setLoadingPodcasts(false);
      setLoadingEpisodes(false);
      setRadioError(false);
      setPodcastError(false);
      return;
    }

    const reqId = ++reqIdRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    const wantRadios = activeTab === 'all' || activeTab === 'radio';
    const wantPodcasts = activeTab === 'all' || activeTab === 'podcast';
    const wantEpisodes = activeTab === 'all' || activeTab === 'episode';

    setRadios([]);
    setPodcasts([]);
    setEpisodes([]);
    setEpisodeTotal(0);
    setEpisodeError(null);
    setRadioError(false);
    setPodcastError(false);
    setLoadingRadios(wantRadios);
    setLoadingPodcasts(wantPodcasts);
    setLoadingEpisodes(wantEpisodes);

    runUnifiedSearch({
      query: q,
      countryCode: effectiveCountry,
      scope: activeTab,
      activeCountryStations: globalMode ? undefined : activeCountryStations,
      episodeSort,
      episodeDuration,
      episodeDate,
      episodeCategory,
      signal: controller.signal,
      onPartial: (partial) => {
        if (reqId !== reqIdRef.current || controller.signal.aborted) return;
        if (partial.radios && wantRadios) setRadios(partial.radios);
        if (partial.podcasts && wantPodcasts) setPodcasts(partial.podcasts);
      },
    })
      .then((res) => {
        if (reqId !== reqIdRef.current || controller.signal.aborted) return;
        if (wantRadios) setRadios(res.radios);
        if (wantPodcasts) setPodcasts(res.podcasts);
        if (wantEpisodes) {
          setEpisodes(res.episodes);
          setEpisodeTotal(res.episodeTotal);
          setEpisodeError(res.episodeError);
        }
        setRadioError(res.radioError);
        setPodcastError(res.podcastError);
        setPreferRadiosFirst(res.preferRadiosFirst);
      })
      .finally(() => {
        if (reqId === reqIdRef.current) {
          setLoadingRadios(false);
          setLoadingPodcasts(false);
          setLoadingEpisodes(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [
    initialQuery,
    effectiveCountry,
    activeTab,
    globalMode,
    activeCountryStations,
    episodeSort,
    episodeDuration,
    episodeDate,
    episodeCategory,
  ]);

  const handleTabChange = (next: SearchScope) => {
    setActiveTab(next);
    if (onUpdateType) onUpdateType(next);
  };

  const handleClear = () => {
    setMobileInput('');
    setGlobalMode(false);
    setEpisodeSort('relevant');
    setEpisodeDuration('all');
    setEpisodeDate('all');
    setEpisodeCategory('all');
    if (onUpdateQuery) onUpdateQuery('');
    if (onUpdateType) onUpdateType('all');
  };

  const toPodcastEpisode = (hit: EpisodeSearchHit): PodcastEpisode => ({
    id: hit.id,
    showId: hit.showId,
    showTitle: hit.showTitle,
    title: hit.title,
    description: hit.description,
    audioUrl: hit.audioUrl,
    durationSeconds: hit.durationSeconds,
    publishedDate: hit.publishedDate,
    pubDateMillis: hit.pubDateMillis,
    coverUrl: hit.coverUrl,
    category: hit.category,
  });

  const handleGoToShowFromEpisode = (hit: EpisodeSearchHit) => {
    onOpenPodcastShow({
      id: hit.showId,
      title: hit.showTitle,
      publisher: hit.publisher || hit.showTitle,
      coverUrl: hit.coverUrl,
      feedUrl: hit.feedUrl,
      category: hit.category || 'Podcast',
      description: '',
      episodes: [],
    });
  };

  const q = initialQuery.trim();
  const isAnyLoading = loadingRadios || loadingPodcasts || loadingEpisodes;

  const renderRadiosSection = () => {
    if (activeTab !== 'all' && activeTab !== 'radio') return null;
    return (
      <section className="space-y-2.5" aria-label="Radyo sonuçları">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[17px] font-bold text-[var(--text-primary)]">Radyolar</h2>
            {!loadingRadios && (
              <span className="text-[13px] text-[var(--text-muted)] tnum">
                {radios.length} · {countryLabel}
              </span>
            )}
          </div>
          {loadingRadios && (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
              Aranıyor…
            </span>
          )}
        </div>

        {radioError && !loadingRadios && radios.length === 0 ? (
          <div className="py-8 text-center space-y-2 border-b border-[var(--border-subtle)]">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mx-auto" strokeWidth={1.5} />
            <p className="text-[14px] text-[var(--text-secondary)]">
              Radyo araması şu anda tamamlanamadı.
            </p>
          </div>
        ) : !loadingRadios && radios.length === 0 ? (
          <div className="py-8 px-4 text-center space-y-3 border-b border-[var(--border-subtle)]">
            <p className="text-[14px] text-[var(--text-secondary)]">
              {countryLabel} içinde “{q}” ile eşleşen radyo bulunamadı.
            </p>
            {!globalMode && (
              <button
                type="button"
                onClick={() => setGlobalMode(true)}
                className="h-10 px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[14px] font-semibold text-[var(--accent)] inline-flex items-center gap-2 cursor-pointer"
              >
                <Globe className="w-4 h-4" strokeWidth={1.5} />
                <span>Tüm ülkelerde ara</span>
              </button>
            )}
          </div>
        ) : (
          <div>
            {radios.map((station, idx) => {
              const sid = station.id || station.stationuuid;
              const curId = currentStation?.id || currentStation?.stationuuid;
              return (
                <StationCard
                  key={`${sid || station.name}-${idx}`}
                  station={station}
                  showCountryCode={globalMode}
                  isCurrentStation={Boolean(curId && curId === sid)}
                  isPlaying={isPlaying}
                  playbackStatus={playbackStatus}
                  isFavorite={favorites.some((f) => (f.id || f.stationuuid) === sid)}
                  onPlay={(st) => onPlayStation(st, radios)}
                  onToggleFavorite={onToggleFavoriteStation}
                  playlists={playlists}
                  onAddToPlaylist={onAddToPlaylist}
                />
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderPodcastsSection = () => {
    if (activeTab !== 'all' && activeTab !== 'podcast') return null;
    return (
      <section className="space-y-2.5" aria-label="Podcast serileri sonuçları">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[17px] font-bold text-[var(--text-primary)]">Podcast serileri</h2>
            {!loadingPodcasts && (
              <span className="text-[13px] text-[var(--text-muted)] tnum">
                {podcasts.length}
              </span>
            )}
          </div>
          {loadingPodcasts && (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
              Aranıyor…
            </span>
          )}
        </div>

        {podcastError && !loadingPodcasts && podcasts.length === 0 ? (
          <div className="py-8 text-center space-y-2 border-b border-[var(--border-subtle)]">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mx-auto" strokeWidth={1.5} />
            <p className="text-[14px] text-[var(--text-secondary)]">
              Podcast araması şu anda tamamlanamadı.
            </p>
          </div>
        ) : !loadingPodcasts && podcasts.length === 0 ? (
          <div className="py-8 text-center border-b border-[var(--border-subtle)]">
            <p className="text-[14px] text-[var(--text-secondary)]">
              “{q}” ile eşleşen podcast serisi bulunamadı.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {podcasts.map((show) => {
              const verifiedDate = formatVerifiedDate(show.releaseDateMillis);
              const desc = !isGenericPlaceholderDescription(show.description)
                ? show.description
                : '';
              return (
                <button
                  key={show.id}
                  type="button"
                  onClick={() => onOpenPodcastShow(show)}
                  className="w-full py-3 px-2 -mx-2 rounded-lg hover:bg-[var(--bg-surface-elevated)]/60 flex items-start gap-3.5 text-left cursor-pointer transition-colors"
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
                    {desc && (
                      <p className="text-[13px] text-[var(--text-muted)] line-clamp-1">
                        {desc}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-3" strokeWidth={1.5} />
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  const renderEpisodesSection = () => {
    if (activeTab !== 'all' && activeTab !== 'episode') return null;
    const episodeQueue = episodes.map(toPodcastEpisode);

    return (
      <section className="space-y-3" aria-label="Podcast bölüm sonuçları">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[17px] font-bold text-[var(--text-primary)]">Bölümler</h2>
            {!loadingEpisodes && !episodeError && (
              <span className="text-[13px] text-[var(--text-muted)] tnum">
                {episodeTotal}
              </span>
            )}
          </div>
          {loadingEpisodes && (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.5} />
              Aranıyor…
            </span>
          )}
        </div>

        {/* Sort & filter bar shown on dedicated Bölümler tab */}
        {activeTab === 'episode' && (
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <select
              value={episodeSort}
              onChange={(e) => setEpisodeSort(e.target.value === 'newest' ? 'newest' : 'relevant')}
              aria-label="Sıralama"
              className="h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="relevant">En ilgili</option>
              <option value="newest">En yeni</option>
            </select>

            <select
              value={episodeDuration}
              onChange={(e) => setEpisodeDuration(e.target.value as any)}
              aria-label="Süre filtresi"
              className="h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="all">Tüm süreler</option>
              <option value="short">Kısa (&lt; 20 dk)</option>
              <option value="medium">Orta (20–60 dk)</option>
              <option value="long">Uzun (60+ dk)</option>
            </select>

            <select
              value={episodeDate}
              onChange={(e) => setEpisodeDate(e.target.value as any)}
              aria-label="Tarih filtresi"
              className="h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="all">Tüm tarihler</option>
              <option value="7d">Son 7 gün</option>
              <option value="30d">Son 30 gün</option>
              <option value="1y">Son 1 yıl</option>
            </select>

            <select
              value={episodeCategory}
              onChange={(e) => setEpisodeCategory(e.target.value)}
              aria-label="Kategori filtresi"
              className="h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="all">Tüm kategoriler</option>
              {PODCAST_CATEGORY_DEFS.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {episodeError && !loadingEpisodes ? (
          <div className="py-8 text-center space-y-2 border-b border-[var(--border-subtle)]">
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 mx-auto" strokeWidth={1.5} />
            <p className="text-[14px] text-[var(--text-secondary)]">
              {episodeError}
            </p>
          </div>
        ) : !loadingEpisodes && episodes.length === 0 ? (
          <div className="py-8 text-center border-b border-[var(--border-subtle)]">
            <p className="text-[14px] text-[var(--text-secondary)]">
              “{q}” ile eşleşen podcast bölümü bulunamadı.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {episodes.map((hit) => {
              const ep = toPodcastEpisode(hit);
              const isCurrent = currentEpisodeId === ep.id;
              const isEpPlaying = isCurrent && isPlaying;
              const verifiedDate = formatVerifiedDate(ep.pubDateMillis) || ep.publishedDate;
              const durLabel = ep.durationSeconds > 0 ? formatDurationLabel(ep.durationSeconds) : '';

              return (
                <div
                  key={hit.id}
                  className={`py-3 px-2 -mx-2 rounded-lg flex items-start gap-3 transition-colors ${
                    isCurrent ? 'bg-[var(--bg-surface-elevated)]' : 'hover:bg-[var(--bg-surface-elevated)]/60'
                  }`}
                >
                  {hit.coverUrl ? (
                    <img
                      src={hit.coverUrl}
                      alt=""
                      loading="lazy"
                      className="w-12 h-12 rounded-md object-cover border border-[var(--border-subtle)] bg-[var(--bg-app)] shrink-0 mt-0.5"
                    />
                  ) : (
                    <span className="w-12 h-12 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] flex items-center justify-center shrink-0 mt-0.5">
                      <Mic className="w-5 h-5 text-[var(--text-muted)]" strokeWidth={1.5} />
                    </span>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-[15px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
                      {ep.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--text-secondary)]">
                      <span className="truncate font-medium">{ep.showTitle}</span>
                      {verifiedDate && (
                        <>
                          <span className="text-[var(--text-muted)]">·</span>
                          <span className="tnum">{verifiedDate}</span>
                        </>
                      )}
                      {durLabel && (
                        <>
                          <span className="text-[var(--text-muted)]">·</span>
                          <span className="tnum">{durLabel}</span>
                        </>
                      )}
                    </div>
                    {(hit.snippet || hit.description) && (
                      <p className="text-[13px] text-[var(--text-muted)] line-clamp-2">
                        {hit.snippet || hit.description}
                      </p>
                    )}

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onPlayPodcastEpisode(ep, episodeQueue)}
                        aria-label={isEpPlaying ? `${ep.title} bölümünü duraklat` : `${ep.title} bölümünü oynat`}
                        className={`h-8 px-3 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                          isEpPlaying
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)]'
                        }`}
                      >
                        {isEpPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5 fill-current" strokeWidth={1.5} />
                            <span>Duraklat</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" strokeWidth={1.5} />
                            <span>Oynat</span>
                          </>
                        )}
                      </button>

                      {/* Separate action: navigates to the show without interrupting current playback */}
                      <button
                        type="button"
                        onClick={() => handleGoToShowFromEpisode(hit)}
                        className="h-8 px-2.5 rounded-lg text-[13px] font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Seriye git</span>
                        <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Mobile-only search input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (onUpdateQuery) onUpdateQuery(mobileInput.trim());
        }}
        className="md:hidden relative"
        role="search"
      >
        <Search
          className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.5}
        />
        <input
          type="search"
          value={mobileInput}
          onChange={(e) => setMobileInput(e.target.value)}
          placeholder={`Radyo, podcast veya bölüm ara…`}
          className="w-full h-11 pl-10 pr-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[15px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        {mobileInput && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Aramayı temizle"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-muted)]"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        )}
      </form>

      {/* Heading + 4 URL-synced scope tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
              {q ? `“${q}” için sonuçlar` : 'Arama'}
            </h1>
            {q && (
              <button
                type="button"
                onClick={handleClear}
                className="text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Temizle
              </button>
            )}
          </div>
          <p className="text-[13px] text-[var(--text-secondary)]">
            Radyo kapsamı: {countryLabel}
            {globalMode && (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={() => setGlobalMode(false)}
                  className="text-[var(--accent)] font-medium hover:underline cursor-pointer"
                >
                  Ülkeye dön
                </button>
              </>
            )}
          </p>
        </div>

        <div
          className="flex items-center overflow-x-auto border-b border-[var(--border-subtle)] gap-5 self-start sm:self-auto"
          role="tablist"
          aria-label="Arama filtreleri"
        >
          {([
            { id: 'all', label: 'Tümü', count: null },
            { id: 'radio', label: 'Radyolar', count: q && !loadingRadios ? radios.length : null },
            { id: 'podcast', label: 'Podcast serileri', count: q && !loadingPodcasts ? podcasts.length : null },
            { id: 'episode', label: 'Bölümler', count: q && !loadingEpisodes && !episodeError ? episodeTotal : null },
          ] as { id: SearchScope; label: string; count: number | null }[]).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(t.id)}
                className={`pb-2.5 text-[14px] font-semibold transition-colors cursor-pointer border-b-2 -mb-px whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  active
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{t.label}</span>
                {t.count !== null && (
                  <span className="text-[12px] text-[var(--text-muted)] tnum">{t.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Screen reader status */}
      <span className="sr-only" aria-live="polite">
        {q && !isAnyLoading
          ? `${radios.length} radyo, ${podcasts.length} podcast serisi ve ${episodeTotal} bölüm sonucu bulundu.`
          : ''}
      </span>

      {!q ? (
        <div className="py-14 text-center space-y-2 border-t border-[var(--border-subtle)]">
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            Bir radyo istasyonu, podcast serisi veya bölüm arayın.
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Türkçe karakterler ve tireli terimler desteklenir (ör. PowerTurk, S-400, SWR3).
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {preferRadiosFirst ? (
            <>
              {renderRadiosSection()}
              {renderPodcastsSection()}
              {renderEpisodesSection()}
            </>
          ) : (
            <>
              {renderPodcastsSection()}
              {renderEpisodesSection()}
              {renderRadiosSection()}
            </>
          )}
        </div>
      )}
    </div>
  );
};

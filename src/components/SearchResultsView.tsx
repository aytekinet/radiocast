import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  Mic,
  ChevronRight,
  Globe,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { RadioStation, PodcastShow, PodcastEpisode, Playlist, ThemePalette } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { runUnifiedSearch, SearchScope } from '../services/searchService';
import { ALL_COUNTRIES } from '../constants/categories';
import { formatVerifiedDate, isGenericPlaceholderDescription } from '../utils/formatters';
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
  onOpenPodcastShow,
  onToggleFavoriteStation,
  favorites,
  currentStation,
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

  const [radios, setRadios] = useState<RadioStation[]>([]);
  const [podcasts, setPodcasts] = useState<PodcastShow[]>([]);
  const [loadingRadios, setLoadingRadios] = useState(false);
  const [loadingPodcasts, setLoadingPodcasts] = useState(false);
  const [radioError, setRadioError] = useState(false);
  const [podcastError, setPodcastError] = useState(false);
  const [preferRadiosFirst, setPreferRadiosFirst] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);

  // Sync tab when URL changes externally (e.g., browser back/forward)
  useEffect(() => {
    setActiveTab(initialType);
  }, [initialType]);

  // Reset mobile draft & global widening when query/country changes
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
      setLoadingRadios(false);
      setLoadingPodcasts(false);
      setRadioError(false);
      setPodcastError(false);
      return;
    }

    const reqId = ++reqIdRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    // Clear stale results immediately when switching country or query
    setRadios([]);
    setPodcasts([]);
    setRadioError(false);
    setPodcastError(false);
    setLoadingRadios(activeTab !== 'podcast');
    setLoadingPodcasts(activeTab !== 'radio');

    runUnifiedSearch({
      query: q,
      countryCode: effectiveCountry,
      scope: activeTab,
      activeCountryStations: globalMode ? undefined : activeCountryStations,
      signal: controller.signal,
      onPartial: (partial) => {
        if (reqId !== reqIdRef.current || controller.signal.aborted) return;
        if (partial.radios && activeTab !== 'podcast') setRadios(partial.radios);
        if (partial.podcasts && activeTab !== 'radio') setPodcasts(partial.podcasts);
      },
    })
      .then((res) => {
        if (reqId !== reqIdRef.current || controller.signal.aborted) return;
        if (activeTab !== 'podcast') setRadios(res.radios);
        if (activeTab !== 'radio') setPodcasts(res.podcasts);
        setRadioError(res.radioError);
        setPodcastError(res.podcastError);
        setPreferRadiosFirst(res.preferRadiosFirst);
      })
      .finally(() => {
        if (reqId === reqIdRef.current) {
          setLoadingRadios(false);
          setLoadingPodcasts(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [initialQuery, effectiveCountry, activeTab, globalMode, activeCountryStations]);

  const handleTabChange = (next: SearchScope) => {
    setActiveTab(next);
    if (onUpdateType) onUpdateType(next);
  };

  const handleClear = () => {
    setMobileInput('');
    setGlobalMode(false);
    if (onUpdateQuery) onUpdateQuery('');
  };

  const q = initialQuery.trim();
  const isAnyLoading = loadingRadios || loadingPodcasts;

  const renderRadiosSection = () => {
    if (activeTab === 'podcast') return null;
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
    if (activeTab === 'radio') return null;
    return (
      <section className="space-y-2.5" aria-label="Podcast sonuçları">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
          <div className="flex items-baseline gap-2">
            {/* Neutral heading — never mislabel foreign/unverified podcasts as "Türkçe Podcastler" */}
            <h2 className="text-[17px] font-bold text-[var(--text-primary)]">Podcastler</h2>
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
              “{q}” ile eşleşen podcast bulunamadı.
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

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Mobile-only search input (on desktop, single unified search bar lives in DesktopHeader!) */}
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
          placeholder={`Radyo veya podcast ara (${countryLabel})…`}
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

      {/* Heading + URL-synced scope tabs */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">
            {q ? `“${q}” için sonuçlar` : 'Arama'}
          </h1>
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

        <div className="inline-flex border-b border-[var(--border-subtle)] gap-5 self-start sm:self-auto" role="tablist" aria-label="Arama filtreleri">
          {([
            { id: 'all', label: 'Tümü' },
            { id: 'radio', label: 'Radyolar' },
            { id: 'podcast', label: 'Podcastler' },
          ] as { id: SearchScope; label: string }[]).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(t.id)}
                className={`pb-2.5 text-[14px] font-semibold transition-colors cursor-pointer border-b-2 -mb-px ${
                  active
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Screen reader status */}
      <span className="sr-only" aria-live="polite">
        {q && !isAnyLoading
          ? `${radios.length} radyo ve ${podcasts.length} podcast sonucu bulundu.`
          : ''}
      </span>

      {!q ? (
        <div className="py-14 text-center space-y-2 border-t border-[var(--border-subtle)]">
          <p className="text-[15px] font-medium text-[var(--text-primary)]">
            Bir radyo istasyonu veya podcast arayın.
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Türkçe karakterler ve bitişik yazım desteklenir (ör. PowerTurk, evrim agaci, SWR3).
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {preferRadiosFirst ? (
            <>
              {renderRadiosSection()}
              {renderPodcastsSection()}
            </>
          ) : (
            <>
              {renderPodcastsSection()}
              {renderRadiosSection()}
            </>
          )}
        </div>
      )}
    </div>
  );
};

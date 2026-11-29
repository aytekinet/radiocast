import React, { useState, useMemo, memo } from 'react';
import {
  Radio,
  Mic,
  Heart,
  Play,
  Pause,
  Layers,
  Clock,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Globe2,
  Sparkles,
  Music,
  Globe,
  HeartHandshake,
  Flame,
  Disc,
  Newspaper,
  Sun,
  Guitar,
  Wifi
} from 'lucide-react';
import { RadioStation, Playlist } from '../types';
import { PlaybackStatus } from '../services/audioEngine';
import { getRecentlyPlayed } from '../services/storage';
import { CURATED_TURKISH_PODCASTS } from '../data/curatedTurkishPodcasts';
import { EDITORIAL_PRIORITY_STATIONS, getEditorialPriorityStations } from '../constants/priorityStations';
import { ALL_COUNTRIES, GENRE_CATEGORIES, getParentGroupId, getSubcategoriesForGroup, matchesCategory } from '../constants/categories';
import { ALL_TURKISH_STATIONS } from '../data/fallbackStations';

interface DiscoverViewProps {
  stations: RadioStation[];
  allStations?: RadioStation[];
  isLoading: boolean;
  isLoadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  selectedCategory: string;
  setSelectedCategory: (catId: string) => void;
  selectedGroup?: string;
  setSelectedGroup?: (groupId: string) => void;
  selectedCountry: string;
  setSelectedCountry: (country: string) => void;
  currentStation: RadioStation | null;
  isPlaying: boolean;
  playbackStatus?: PlaybackStatus;
  favorites: RadioStation[];
  onPlayStation: (station: RadioStation, queue?: RadioStation[]) => void;
  onToggleFavorite: (station: RadioStation) => void;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, stationUuid: string) => void;
  onRefresh: () => void;
  searchQuery: string;
  onNavigateToPodcasts?: () => void;
  onNavigateToRadios?: () => void;
  onOpenPodcastShow?: (show: any) => void;
}

const CURATED_PODCAST_CARDS = [
  { id: 'apple-1582236894', title: 'Evrim Ağacı', dateLabel: '4 Kas 2026', badgeText: 'EA' },
  { id: 'apple-1488399831', title: 'Aposto Altı Otuz', dateLabel: '4 Kas 2026', badgeText: 'A6' },
  { id: 'apple-1214693100', title: 'Kendine İyi Davran', dateLabel: '1 Kas 2026', badgeText: 'KB' },
  { id: 'apple-1090333454', title: 'Socrates', dateLabel: '3 Kas 2026', badgeText: 'S' },
  { id: 'apple-1502441989', title: 'Yazılımcının Dünyası', dateLabel: '30 Eki 2026', badgeText: 'YD' },
  { id: 'apple-1463131362', title: 'Felsefe Açıklarından', dateLabel: '4 Kas 2026', badgeText: 'FA' }
];

const COUNTRY_POPULAR_TITLES: Record<string, string> = {
  TR: "Türkiye'de Popüler İlk 20 Radyo",
  DE: "Almanya'da Popüler Radyolar",
  RU: "Rusya'da Popüler Radyolar",
  US: "ABD'de Popüler Radyolar",
  GB: "İngiltere'de Popüler Radyolar",
  FR: "Fransa'da Popüler Radyolar",
  IT: "İtalya'da Popüler Radyolar",
  ES: "İspanya'da Popüler Radyolar",
  NL: "Hollanda'da Popüler Radyolar",
  AZ: "Azerbaycan'da Popüler Radyolar",
  GR: "Yunanistan'da Popüler Radyolar",
  UA: "Ukrayna'da Popüler Radyolar",
  BR: "Brezilya'da Popüler Radyolar",
  JP: "Japonya'da Popüler Radyolar",
  CA: "Kanada'da Popüler Radyolar",
  AU: "Avustralya'da Popüler Radyolar",
  CH: "İsviçre'de Popüler Radyolar",
  AT: "Avusturya'da Popüler Radyolar",
  BE: "Belçika'da Popüler Radyolar",
  SE: "İsveç'te Popüler Radyolar",
  NO: "Norveç'te Popüler Radyolar",
  PL: "Polonya'da Popüler Radyolar",
  RO: "Romanya'da Popüler Radyolar",
  BG: "Bulgaristan'da Popüler Radyolar"
};

function getCategoryIcon(iconName: string) {
  switch (iconName) {
    case 'Sparkles': return Sparkles;
    case 'Music': return Music;
    case 'Globe': return Globe;
    case 'HeartHandshake': return HeartHandshake;
    case 'Flame': return Flame;
    case 'Disc': return Disc;
    case 'Newspaper': return Newspaper;
    case 'Sun': return Sun;
    case 'Guitar': return Guitar;
    case 'Wifi': return Wifi;
    default: return Radio;
  }
}

function getStationMonogram(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const DiscoverView: React.FC<DiscoverViewProps> = memo(({
  stations,
  allStations,
  isLoading,
  selectedCategory,
  setSelectedCategory,
  selectedCountry,
  setSelectedCountry,
  currentStation,
  isPlaying,
  favorites,
  onPlayStation,
  onToggleFavorite,
  onNavigateToPodcasts,
  onNavigateToRadios,
  onOpenPodcastShow
}) => {
  const [showAllPriority, setShowAllPriority] = useState(false);
  const favoriteSet = useMemo(() => new Set(favorites.map((f) => f.stationuuid || f.id)), [favorites]);

  const isTurkey = !selectedCountry || selectedCountry === 'TR';

  const sectionTitle = useMemo(() => {
    if (isTurkey) return "Türkiye'de Popüler İlk 20 Radyo";
    return COUNTRY_POPULAR_TITLES[selectedCountry.toUpperCase()] || 'Popüler Dünya Radyoları';
  }, [isTurkey, selectedCountry]);

  const turkeyRadios = useMemo(() => {
    const resolved = getEditorialPriorityStations();
    return resolved.map((radio, idx) => {
      const def = EDITORIAL_PRIORITY_STATIONS[idx];
      const cityLabel = radio.state && radio.state !== 'Turkey' ? radio.state : def.city;
      const categoryLabel = radio.mainCategory || def.mainCategory;
      return {
        radio,
        rank: def.popularRank,
        badgeText: def.badgeText,
        tags: cityLabel && cityLabel !== 'Türkiye' ? `${categoryLabel} · ${cityLabel}` : `${categoryLabel} · Türkiye`
      };
    });
  }, []);

  const foreignRadios = useMemo(() => {
    if (isTurkey) return [];
    const limit = showAllPriority ? 24 : 10;
    return stations.slice(0, limit).map((s, idx) => ({
      radio: s,
      rank: idx + 1,
      badgeText: getStationMonogram(s.name),
      tags: s.tags ? s.tags.replace(/,/g, ' · ').slice(0, 36) : (s.country || 'Dünya Radyosu')
    }));
  }, [isTurkey, stations, showAllPriority]);

  const activeDisplayList = useMemo(() => {
    if (isTurkey) {
      return showAllPriority ? turkeyRadios : turkeyRadios.slice(0, 10);
    }
    return foreignRadios;
  }, [isTurkey, turkeyRadios, foreignRadios, showAllPriority]);

  const categoryStats = useMemo(() => {
    const sourceList = isTurkey
      ? (allStations && allStations.length > 0 ? allStations : ALL_TURKISH_STATIONS)
      : (allStations && allStations.length > 0 ? allStations : stations);

    return GENRE_CATEGORIES.map((cat) => {
      const count = cat.id === 'all'
        ? sourceList.length
        : sourceList.filter((s) => matchesCategory(s, cat.id)).length;
      const subs =
        cat.id !== 'all' && cat.id !== 'populer'
          ? getSubcategoriesForGroup(cat.id)
              .map((sub) => ({
                ...sub,
                count: sourceList.filter((s) => matchesCategory(s, sub.id)).length
              }))
              .filter((sub) => isTurkey || sub.count > 0)
          : [];
      return {
        ...cat,
        count,
        subs
      };
    }).filter((c) => isTurkey || c.id === 'all' || c.count > 0);
  }, [isTurkey, allStations, stations]);

  const recentItems = useMemo(() => {
    const list = getRecentlyPlayed();
    const seen = new Set<string>();
    const deduplicated = [];
    for (const item of list) {
      const key = item.type === 'radio' && item.radioStation
        ? `radio-${item.radioStation.name.toLowerCase().trim()}`
        : item.id;
      if (!seen.has(key)) {
        seen.add(key);
        deduplicated.push(item);
      }
      if (deduplicated.length >= 6) break;
    }
    return deduplicated;
  }, [currentStation, isPlaying]);

  return (
    <div className="space-y-10 max-w-6xl mx-auto pb-14 select-none">
      {/* Page Title & Mobile Country Selector */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">
          Keşfet
        </h1>

        <div className="flex md:hidden relative items-center shrink-0" title="Radyo ülkesi">
          <Globe2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 absolute left-3 pointer-events-none" strokeWidth={1.5} />
          <select
            aria-label="Radyo ülkesi"
            value={selectedCountry}
            onChange={(e) => setSelectedCountry(e.target.value)}
            className="pl-8 pr-7 py-2 text-xs font-medium rounded-xl bg-zinc-100 dark:bg-[#18181B] text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:border-emerald-500 appearance-none cursor-pointer"
          >
            <option value="TR">🇹🇷 Türkiye</option>
            {ALL_COUNTRIES.filter(c => c.code !== 'TR').map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.name}
              </option>
            ))}
          </select>
          <span className="absolute right-2.5 pointer-events-none text-zinc-400 text-[9px]">▼</span>
        </div>
      </div>

      {/* 1. Popüler İlk 20 / Ülke Popüler Radyoları */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Radio className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.5} />
            <h2 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate">
              {sectionTitle}
            </h2>
            {!isTurkey && stations.length > 0 && (
              <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 shrink-0">
                · {stations.length}
              </span>
            )}
          </div>
          <button
            onClick={() => {
              if (onNavigateToRadios) {
                if (isTurkey) setSelectedCategory('all');
                onNavigateToRadios();
              } else {
                setShowAllPriority(!showAllPriority);
              }
            }}
            className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <span>{isTurkey ? 'Tüm Radyolar' : 'Tümünü Gör'}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>

        {isLoading && !isTurkey ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="p-4 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-3 animate-pulse"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-zinc-200 dark:bg-zinc-800" />
                  <div className="space-y-2">
                    <div className="w-32 h-3.5 rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="w-20 h-2.5 rounded bg-zinc-200/70 dark:bg-zinc-800/70" />
                  </div>
                </div>
                <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800" />
              </div>
            ))}
          </div>
        ) : !isLoading && !isTurkey && stations.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 text-center space-y-3">
            <Radio className="w-8 h-8 text-zinc-400 dark:text-zinc-500 mx-auto" strokeWidth={1.5} />
            <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">Bu ülkede radyo istasyonu bulunamadı</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
              Seçilen ülke için istasyon bilgisi alınamadı. Farklı bir ülke seçebilir veya Türkiye radyolarına dönebilirsiniz.
            </p>
            <button
              onClick={() => setSelectedCountry('TR')}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-xs hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              Türkiye Radyolarına Dön
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeDisplayList.map(({ radio, rank, badgeText, tags }) => {
                const stId = radio.stationuuid || radio.id;
                const isFav = favoriteSet.has(stId);
                const isCurrent = currentStation?.stationuuid === radio.stationuuid || currentStation?.name === radio.name;
                const isPlayingThis = isCurrent && isPlaying;
                const queue = isTurkey ? turkeyRadios.map((t) => t.radio) : foreignRadios.map((f) => f.radio);

                return (
                  <div
                    key={`${rank}-${stId}`}
                    onClick={() => onPlayStation(radio, queue)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 group ${
                      isCurrent
                        ? 'bg-emerald-500/[0.08] border-emerald-500/40'
                        : 'bg-white dark:bg-[#18181B] border-zinc-200 dark:border-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    {/* Left: Artwork/Monogram + Info */}
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="relative shrink-0">
                        {isPlayingThis && (
                          <div className="absolute -inset-1.5 rounded-xl bg-emerald-500/20 blur-md pointer-events-none" />
                        )}
                        <div
                          className={`relative w-11 h-11 rounded-xl flex items-center justify-center font-semibold text-[11px] tracking-tight text-center leading-tight px-1 transition-colors ${
                            isCurrent
                              ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                              : 'bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-700/60 text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          {badgeText}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <h3 className={`font-semibold text-sm transition-colors truncate ${
                          isCurrent
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                        }`}>
                          {radio.name}
                        </h3>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {tags}
                        </p>
                      </div>
                    </div>

                    {/* Right: Heart & Play Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(radio);
                        }}
                        className="p-2 rounded-full text-zinc-400 dark:text-zinc-500 hover:text-rose-500 transition-colors cursor-pointer"
                        title={isFav ? 'Favorilerden Çıkar' : 'Favorilere Ekle'}
                      >
                        <Heart strokeWidth={1.5} className={`w-4 h-4 ${isFav ? 'text-rose-500 fill-rose-500' : ''}`} />
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayStation(radio, queue);
                        }}
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                          isPlayingThis
                            ? 'bg-emerald-500 text-zinc-950'
                            : 'bg-zinc-100 dark:bg-[#242429] text-zinc-700 dark:text-zinc-200 group-hover:bg-emerald-500 group-hover:text-zinc-950'
                        }`}
                        title={isPlayingThis ? 'Durdur' : 'Oynat'}
                      >
                        {isPlayingThis ? (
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

            {((isTurkey && turkeyRadios.length > 10) || (!isTurkey && stations.length > 10)) && (
              <div className="flex justify-center pt-1">
                <button
                  onClick={() => setShowAllPriority(!showAllPriority)}
                  className="px-5 py-2.5 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-[#202024] text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {showAllPriority ? (
                    <>
                      <span>Daha Az Göster</span>
                      <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </>
                  ) : (
                    <>
                      <span>{isTurkey ? "Popüler İlk 20'nin Tamamını Göster (20)" : 'Daha Fazla Göster'}</span>
                      <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Güncel Türkçe Podcastler */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Mic className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
            <h2 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Güncel Türkçe Podcastler
            </h2>
          </div>
          {onNavigateToPodcasts && (
            <button
              onClick={onNavigateToPodcasts}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Tümünü Gör</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 overflow-x-auto pb-2 no-scrollbar">
          {CURATED_PODCAST_CARDS.map((pod) => {
            const rawPod = CURATED_TURKISH_PODCASTS.find(p => p.id === pod.id || p.title.toLowerCase().includes(pod.title.toLowerCase()));

            return (
              <div
                key={pod.id}
                onClick={() => {
                  if (rawPod && onOpenPodcastShow) {
                    onOpenPodcastShow(rawPod);
                  } else if (onNavigateToPodcasts) {
                    onNavigateToPodcasts();
                  }
                }}
                className="min-w-[220px] sm:min-w-[240px] p-4 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700 transition-all cursor-pointer flex items-center gap-3.5 shrink-0 group"
              >
                <div className="w-11 h-11 rounded-xl shrink-0 flex items-center justify-center font-semibold text-xs bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-700/60 text-emerald-600 dark:text-emerald-400 overflow-hidden">
                  {rawPod?.coverUrl ? (
                    <img src={rawPod.coverUrl} alt={pod.title} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    pod.badgeText
                  )}
                </div>

                <div className="min-w-0">
                  <h4 className="font-semibold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                    {pod.title}
                  </h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                    Son bölüm · {pod.dateLabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Radyo Kategorileri */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
            <h2 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Kategorilere Göz At
            </h2>
          </div>
          {onNavigateToRadios && (
            <button
              onClick={() => {
                setSelectedCategory('all');
                onNavigateToRadios();
              }}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Tüm Kategoriler</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categoryStats.map((cat) => {
            const activeParent = selectedCategory ? getParentGroupId(selectedCategory) : 'all';
            const isSelected = (!selectedCategory && cat.id === 'all') || activeParent === cat.id;
            const IconComp = getCategoryIcon(cat.iconName);
            return (
              <div
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id === 'all' ? '' : cat.id);
                  if (onNavigateToRadios) onNavigateToRadios();
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCategory(cat.id === 'all' ? '' : cat.id);
                    if (onNavigateToRadios) onNavigateToRadios();
                  }
                }}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 group ${
                  isSelected
                    ? 'bg-emerald-500/[0.08] border-emerald-500/40'
                    : 'bg-white dark:bg-[#18181B] border-zinc-200 dark:border-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500/15'
                      }`}
                    >
                      <IconComp className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-xs sm:text-sm font-semibold truncate ${
                          isSelected
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'
                        }`}
                      >
                        {cat.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                        {cat.count} radyo
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" strokeWidth={1.5} />
                </div>

                {cat.subs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
                    {cat.subs.map((sub) => {
                      const isSubSelected = selectedCategory === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCategory(sub.id);
                            if (onNavigateToRadios) onNavigateToRadios();
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                            isSubSelected
                              ? 'bg-emerald-500 text-zinc-950 font-semibold'
                              : 'bg-zinc-100 dark:bg-[#222226] hover:bg-emerald-500/15 text-zinc-600 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400'
                          }`}
                        >
                          <span>{sub.name}</span>
                          <span className="opacity-65 font-mono tabular-nums text-[10px]">{sub.count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Son Dinlenenler */}
      {recentItems.length > 0 && (
        <section className="space-y-4 pt-2">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
            <h2 className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Son Dinlenenler
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {recentItems.map((item, idx) => {
              const isRadio = item.type === 'radio';
              const name = isRadio ? item.radioStation?.name : item.podcastEpisode?.title;
              const sub = isRadio ? (item.radioStation?.mainCategory || 'Canlı Radyo') : item.podcastEpisode?.showTitle;

              return (
                <div
                  key={`${item.id}-${idx}`}
                  onClick={() => {
                    if (isRadio && item.radioStation) onPlayStation(item.radioStation);
                  }}
                  className="p-4 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800/80 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700 transition-all cursor-pointer flex flex-col justify-between group"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-3 font-semibold text-xs">
                    {name?.slice(0, 2).toUpperCase() || 'RC'}
                  </div>
                  <div>
                    <h5 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                      {name}
                    </h5>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {sub}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
});

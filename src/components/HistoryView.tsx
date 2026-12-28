import React, { useState, useEffect, memo } from 'react';
import { Clock, Play, Trash2, Radio, Mic } from 'lucide-react';
import { RadioStation, PodcastEpisode } from '../types';
import { getRecentlyPlayed, clearRecentlyPlayed } from '../services/storage';
import { cleanStationMeta } from '../utils/formatters';

interface HistoryViewProps {
  onPlayStation: (station: RadioStation) => void;
  onPlayPodcastEpisode: (episode: PodcastEpisode) => void;
  currentStation: RadioStation | null;
  isPlaying: boolean;
}

export const HistoryView: React.FC<HistoryViewProps> = memo(({
  onPlayStation,
  onPlayPodcastEpisode,
  currentStation,
  isPlaying
}) => {
  const [historyItems, setHistoryItems] = useState<any[]>([]);

  useEffect(() => {
    setHistoryItems(getRecentlyPlayed());
  }, [currentStation, isPlaying]);

  const handleClear = () => {
    clearRecentlyPlayed();
    setHistoryItems([]);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12 select-none">
      <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3">
          <Clock className="w-6 h-6 text-[var(--accent)]" strokeWidth={1.5} />
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">Dinleme Geçmişi</h1>
        </div>

        {historyItems.length > 0 && (
          <button
            onClick={handleClear}
            className="px-4 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Geçmişi Temizle</span>
          </button>
        )}
      </div>

      {historyItems.length === 0 ? (
        <div className="text-center py-20 p-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          <Clock className="w-12 h-12 text-[var(--text-muted)] mx-auto mb-3" strokeWidth={1.5} />
          <h3 className="text-base font-bold text-[var(--text-primary)]">Henüz dinleme geçmişiniz yok</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1.5">
            Dinlediğiniz radyo istasyonları ve podcast bölümleri burada listelenecektir.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {historyItems.map((item, idx) => {
            const isRadio = item.type === 'radio';
            const station = item.radioStation || item.radio;
            const title = isRadio ? station?.name : item.podcastEpisode?.title;
            const subtitle = isRadio
              ? (station ? (cleanStationMeta(station).metaLine || station.countrycode || station.country || 'Canlı Radyo') : 'Canlı Radyo')
              : item.podcastEpisode?.showTitle;

            return (
              <div
                key={`${item.id}-${idx}`}
                onClick={() => {
                  if (isRadio && item.radioStation) {
                    onPlayStation(item.radioStation);
                  } else if (!isRadio && item.podcastEpisode) {
                    onPlayPodcastEpisode(item.podcastEpisode);
                  }
                }}
                className="p-4 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-[#202024] hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-11 h-11 rounded-lg bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                    {isRadio ? (
                      <Radio className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Mic className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h4 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                      {title}
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {subtitle}
                    </p>
                  </div>
                </div>

                <button
                  className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-[#222226] group-hover:bg-emerald-500 text-zinc-700 dark:text-zinc-200 group-hover:text-zinc-950 flex items-center justify-center transition-colors shrink-0 ml-4"
                  title="Tekrar Dinle"
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

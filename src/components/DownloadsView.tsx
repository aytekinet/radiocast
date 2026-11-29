import React, { useState, useEffect } from 'react';
import { 
  DownloadCloud, 
  Trash2, 
  Play, 
  Pause, 
  HardDrive, 
  CheckCircle2, 
  Search, 
  Clock, 
  AlertCircle, 
  WifiOff, 
  Mic, 
  Sparkles,
  Loader2,
  FolderDown
} from 'lucide-react';
import { PodcastEpisode, PlayableItem } from '../types';
import { 
  getAllDownloadedEpisodes, 
  getTotalOfflineStorageUsed, 
  deleteDownloadedEpisode, 
  clearAllDownloadedEpisodes, 
  formatBytes,
  getActiveDownloadsMap,
  ActiveDownloadState,
  cancelDownloadEpisode
} from '../services/offlineStorage';
import { audioEngine, PlaybackStatus } from '../services/audioEngine';

interface DownloadsViewProps {
  onSelectPodcastShow?: (showId: string) => void;
  onNavigateToPodcasts?: () => void;
  onPlayEpisode?: (episode: PodcastEpisode, episodes?: PodcastEpisode[]) => void;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  onSelectPodcastShow,
  onNavigateToPodcasts,
  onPlayEpisode
}) => {
  const [downloadedItems, setDownloadedItems] = useState<{ episode: PodcastEpisode; sizeBytes: number; downloadedAt: number }[]>([]);
  const [totalSizeStr, setTotalSizeStr] = useState<string>('0 B');
  const [totalBytes, setTotalBytes] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeDownloads, setActiveDownloads] = useState<ActiveDownloadState[]>([]);
  
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>(audioEngine.getStatus());
  const [currentItem, setCurrentItem] = useState<PlayableItem | null>(audioEngine.getCurrentItem());

  const loadData = async () => {
    try {
      const items = await getAllDownloadedEpisodes();
      const storage = await getTotalOfflineStorageUsed();
      setDownloadedItems(items);
      setTotalSizeStr(storage.formattedSize);
      setTotalBytes(storage.totalBytes);
    } catch (err) {
      console.warn('Failed to load downloaded episodes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    // Listen to offline storage & download events
    const handleStorageChange = () => {
      loadData();
    };

    const handleProgressChange = () => {
      const map = getActiveDownloadsMap();
      setActiveDownloads(Array.from(map.values()));
    };

    window.addEventListener('offlineEpisodesChanged', handleStorageChange);
    window.addEventListener('downloadProgressChanged', handleProgressChange);

    // Initial check of active downloads
    handleProgressChange();

    // Audio Engine state listeners via subscribers (without overriding global callbacks)
    const unsubStatus = audioEngine.subscribeStatus((status) => setPlaybackStatus(status));
    const unsubItem = audioEngine.subscribeItem((item) => setCurrentItem(item));

    return () => {
      window.removeEventListener('offlineEpisodesChanged', handleStorageChange);
      window.removeEventListener('downloadProgressChanged', handleProgressChange);
      unsubStatus();
      unsubItem();
    };
  }, []);

  const handleDeleteItem = async (episodeId: string) => {
    if (confirm('Bu bölüm cihaz yerel hafızasından silinsin mi?')) {
      await deleteDownloadedEpisode(episodeId);
      await loadData();
    }
  };

  const handleClearAll = async () => {
    if (confirm('İndirilen TÜM podcast bölümleri cihazınızdan silinecek. Emin misiniz?')) {
      await clearAllDownloadedEpisodes();
      await loadData();
    }
  };

  const handlePlayEpisode = (episode: PodcastEpisode) => {
    if (onPlayEpisode) {
      const allEps = downloadedItems.map(item => item.episode);
      onPlayEpisode(episode, allEps);
    } else {
      audioEngine.playPodcastEpisode(episode);
    }
  };

  const filteredItems = downloadedItems.filter(item => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return true;
    return (
      item.episode.title.toLowerCase().includes(query) ||
      item.episode.showTitle.toLowerCase().includes(query) ||
      (item.episode.category && item.episode.category.toLowerCase().includes(query))
    );
  });

  const formatDuration = (seconds?: number) => {
    if (!seconds || seconds <= 0) return 'Bilinmiyor';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const remM = m % 60;
      return `${h} sa ${remM} dk`;
    }
    return `${m} dk ${s > 0 ? `${s} sn` : ''}`;
  };

  return (
    <div className="p-4 md:p-6 space-y-8 max-w-7xl mx-auto pb-56 sm:pb-48 md:pb-40">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs uppercase tracking-widest mb-1.5">
            <FolderDown className="w-4 h-4" strokeWidth={1.5} />
            <span>Çevrimdışı İndirme Yöneticisi</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
            İndirilen Podcast'ler
          </h1>
          <p className="text-xs md:text-sm text-zinc-500 dark:text-zinc-400 mt-1.5">
            İnternetiniz olmasa bile uçak modunda kesintisiz dinleyebileceğiniz ses arşiviniz.
          </p>
        </div>

        {downloadedItems.length > 0 && (
          <button
            onClick={handleClearAll}
            className="self-start md:self-auto px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
            <span>Tüm İndirilenleri Sil</span>
          </button>
        )}
      </div>

      {/* Device Storage Status Card */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 shrink-0">
              <HardDrive className="w-7 h-7" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                Cihaz Yerel Hafızası
              </div>
              <div className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mt-0.5 font-mono tabular-nums">
                {totalSizeStr} <span className="text-sm font-sans font-normal text-zinc-500 dark:text-zinc-400">kullanılıyor</span>
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 flex flex-wrap items-center gap-2">
                <span>{downloadedItems.length} İndirilmiş Bölüm</span>
                <span>•</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Çevrimdışı Hazır
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-zinc-50 dark:bg-[#121215] px-4 py-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs">
            <WifiOff className="w-4 h-4 text-emerald-500 shrink-0" strokeWidth={1.5} />
            <div className="text-zinc-600 dark:text-zinc-300">
              <span className="font-semibold block text-zinc-900 dark:text-zinc-100">Uçak Modu Desteği</span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">İnternet kopsa da çalınır</span>
            </div>
          </div>
        </div>
      </div>

      {/* Active Background Downloads Section (if downloading) */}
      {activeDownloads.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Loader2 className="w-4 h-4 text-emerald-500 animate-spin" strokeWidth={1.5} />
            <span>Devam Eden İndirmeler ({activeDownloads.length})</span>
          </h3>

          <div className="space-y-2.5">
            {activeDownloads.map((dl) => (
              <div
                key={dl.episodeId}
                className="p-4 rounded-2xl bg-white dark:bg-[#18181B] border border-emerald-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {dl.episode.coverUrl ? (
                    <img
                      src={dl.episode.coverUrl}
                      alt={dl.episode.title}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-zinc-200 dark:border-zinc-800"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-emerald-500 shrink-0">
                      <Mic className="w-5 h-5" strokeWidth={1.5} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {dl.episode.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                      {dl.episode.showTitle}
                    </p>
                    {dl.error && (
                      <p className="text-[11px] text-rose-500 font-semibold mt-0.5">
                        {dl.error}
                      </p>
                    )}
                  </div>
                </div>

                <div className="w-full sm:w-56 shrink-0 space-y-1.5">
                  <div className="flex justify-between items-center text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <span className="font-mono tabular-nums">İndiriliyor %{dl.progressPct}</span>
                    <button
                      onClick={() => cancelDownloadEpisode(dl.episodeId)}
                      className="px-2 py-0.5 rounded-md bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[10px] font-semibold transition-colors cursor-pointer"
                    >
                      İptal
                    </button>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                      style={{ width: `${dl.progressPct}%` }}
                    />
                  </div>
                  {dl.totalBytes > 0 && (
                    <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 text-right tabular-nums">
                      {formatBytes(dl.downloadedBytes)} / {formatBytes(dl.totalBytes)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Downloaded Episodes Search & List */}
      <div className="space-y-4">
        {/* Search Input */}
        {downloadedItems.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
            <input
              type="text"
              placeholder="İndirilen bölümlerde ara (başlık, podcast adı...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 focus:outline-none focus:border-emerald-500 transition-colors"
            />
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-zinc-500 dark:text-zinc-400 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" strokeWidth={1.5} />
            <p className="text-xs">Çevrimdışı dosyalar taranıyor...</p>
          </div>
        ) : downloadedItems.length === 0 ? (
          <div className="p-8 md:p-12 rounded-2xl bg-white dark:bg-[#18181B] border border-dashed border-zinc-300 dark:border-zinc-800 text-center flex flex-col items-center justify-center space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <DownloadCloud className="w-9 h-9" strokeWidth={1.5} />
            </div>
            <div className="max-w-md">
              <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Henüz Çevrimdışı Bölüm İndirilmedi
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Podcast bölümlerinin yanındaki indirme simgesine basarak istediğiniz yayını cihazınıza kaydedebilir, internetiniz yokken kesintisiz dinleyebilirsiniz.
              </p>
            </div>
            {onNavigateToPodcasts && (
              <button
                onClick={onNavigateToPodcasts}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4" strokeWidth={1.5} />
                <span>Podcast'leri Keşfet</span>
              </button>
            )}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-zinc-500 text-xs">
            Aramanızla eşleşen indirilen bölüm bulunamadı.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map(({ episode, sizeBytes }) => {
              const isPlaying = currentItem?.type === 'podcast' && currentItem.podcastEpisode?.id === episode.id && playbackStatus === 'playing';
              const isCurrent = currentItem?.type === 'podcast' && currentItem.podcastEpisode?.id === episode.id;

              return (
                <div
                  key={episode.id}
                  className={`p-4 rounded-2xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 group ${
                    isCurrent
                      ? 'bg-emerald-500/10 dark:bg-emerald-500/[0.08] border-emerald-500/40'
                      : 'bg-white dark:bg-[#18181B] border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-[#202024]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative shrink-0">
                      {/* Ambient glow strictly behind active playing cover */}
                      {isPlaying && episode.coverUrl && (
                        <img
                          src={episode.coverUrl}
                          alt=""
                          aria-hidden="true"
                          className="absolute inset-0 w-14 h-14 rounded-xl object-cover blur-xl opacity-35 scale-125 pointer-events-none"
                        />
                      )}
                      {episode.coverUrl ? (
                        <img
                          src={episode.coverUrl}
                          alt={episode.title}
                          className="relative z-10 w-14 h-14 rounded-xl object-cover border border-zinc-200 dark:border-zinc-800"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="relative z-10 w-14 h-14 rounded-xl bg-zinc-100 dark:bg-[#222226] border border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-emerald-500">
                          <Mic className="w-6 h-6" strokeWidth={1.5} />
                        </div>
                      )}
                      <button
                        onClick={() => handlePlayEpisode(episode)}
                        className={`relative z-20 absolute inset-0 m-auto w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                          isPlaying
                            ? 'bg-emerald-500 text-zinc-950 scale-100'
                            : 'bg-zinc-950/70 text-white opacity-0 group-hover:opacity-100 backdrop-blur-sm'
                        }`}
                      >
                        {isPlaying ? <Pause className="w-4 h-4 fill-current" strokeWidth={1.5} /> : <Play className="w-4 h-4 fill-current ml-0.5" strokeWidth={1.5} />}
                      </button>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.5} /> Çevrimdışı İndirildi
                        </span>
                        <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                          • {formatBytes(sizeBytes)}
                        </span>
                      </div>

                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        {episode.title}
                      </h4>

                      <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        <span className="font-medium text-zinc-700 dark:text-zinc-300 truncate">
                          {episode.showTitle}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
                          {formatDuration(episode.durationSeconds)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-200 dark:border-zinc-800 shrink-0">
                    <button
                      onClick={() => handlePlayEpisode(episode)}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isPlaying
                          ? 'bg-emerald-500 text-zinc-950'
                          : 'bg-zinc-100 dark:bg-[#222226] hover:bg-emerald-500 hover:text-zinc-950 text-zinc-800 dark:text-zinc-200'
                      }`}
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" strokeWidth={1.5} /> : <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.5} />}
                      <span>{isPlaying ? 'Duraklat' : 'Çevrimdışı Dinle'}</span>
                    </button>

                    <button
                      onClick={() => handleDeleteItem(episode.id)}
                      title="Cihazdan Sil"
                      className="p-2 rounded-xl text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

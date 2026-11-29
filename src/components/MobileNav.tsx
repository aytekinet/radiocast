import React, { useState } from 'react';
import {
  Compass,
  Search,
  Heart,
  Mic,
  Globe2,
  Menu,
  ListMusic,
  Settings,
  X,
  Radio,
  Wifi,
  WifiOff,
  FolderDown
} from 'lucide-react';

interface MobileNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  favoritesCount: number;
  playlistsCount: number;
  lowDataMode: boolean;
  setLowDataMode: (val: boolean) => void;
  currentlyPlayingName?: string;
  onOpenSearch?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = React.memo(({
  activeTab,
  setActiveTab,
  favoritesCount,
  playlistsCount,
  lowDataMode,
  setLowDataMode,
  currentlyPlayingName,
  onOpenSearch
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const mainTabs = [
    { id: 'discover', label: 'Keşfet', icon: Compass },
    { id: 'search', label: 'Ara', icon: Search },
    { id: 'podcasts', label: 'Podcast', icon: Mic },
    { id: 'favorites', label: 'Favoriler', icon: Heart, count: favoritesCount },
  ];

  const drawerItems = [
    { id: 'countries', label: 'Dünya Radyoları', icon: Globe2, desc: 'Ülkelere göre canlı radyo keşfet' },
    { id: 'downloads', label: 'İndirilen Podcast’ler', icon: FolderDown, desc: 'Çevrimdışı internetsiz dinle' },
    { id: 'playlists', label: 'Çalma Listelerim', icon: ListMusic, count: playlistsCount, desc: 'Özel radyo listelerin' },
    { id: 'settings', label: 'Ayarlar & İletişim', icon: Settings, desc: 'Tema, ses & iletişim' },
  ];

  return (
    <>
      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#121215] border-t border-zinc-200 dark:border-zinc-800 px-2 py-1.5 flex items-center justify-around pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] transition-colors">
        {mainTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                if (tab.id === 'search' && onOpenSearch) {
                  onOpenSearch();
                } else {
                  setActiveTab(tab.id);
                }
                setIsMenuOpen(false);
              }}
              className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg min-w-[56px] min-h-[44px] transition-colors relative active:scale-95 cursor-pointer ${
                isActive ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              <div className="relative">
                <Icon
                  strokeWidth={1.5}
                  className={`w-5 h-5 transition-transform ${isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-500'}`}
                />
              </div>
              <span className="text-[10px] mt-1 tracking-tight leading-none">{tab.label}</span>
              {isActive && (
                <span className="absolute bottom-0 w-7 h-0.5 rounded-sm bg-emerald-600 dark:bg-emerald-400" />
              )}
            </button>
          );
        })}

        <button
          onClick={() => setIsMenuOpen(true)}
          className={`flex flex-col items-center justify-center py-1 px-3 rounded-lg min-w-[56px] min-h-[44px] transition-colors active:scale-95 cursor-pointer ${
            isMenuOpen || ['playlists', 'settings', 'countries', 'history'].includes(activeTab)
              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          <Menu className="w-5 h-5" strokeWidth={1.5} />
          <span className="text-[10px] mt-1 tracking-tight leading-none">Menü</span>
        </button>
      </nav>

      {/* Slide-Over Drawer Modal for Mobile Menu */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex justify-end">
          <div
            className="absolute inset-0 bg-zinc-950/75 dark:bg-black/80"
            onClick={() => setIsMenuOpen(false)}
          />

          <div className="relative w-4/5 max-w-sm bg-white dark:bg-[#121215] border-l border-zinc-200 dark:border-zinc-800 h-full p-6 flex flex-col justify-between z-10">
            <div>
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-5 border-b border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
                    <Radio className="w-5 h-5" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">RadioCast</h3>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Tüm Uygulama Menüsü</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="p-2 rounded-lg bg-zinc-100 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </div>

              {/* Drawer Menu Items */}
              <div className="mt-5 space-y-2">
                <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider px-1 block">
                  Ekstra Bölümler
                </span>
                {drawerItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setIsMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between p-3.5 rounded-lg text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-semibold'
                          : 'bg-zinc-50 dark:bg-[#18181B] hover:bg-zinc-100 dark:hover:bg-[#202024] text-zinc-800 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <Icon strokeWidth={1.5} className={`w-5 h-5 ${isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-500'}`} />
                        <div>
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{item.label}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 font-normal">{item.desc}</div>
                        </div>
                      </div>
                      {item.count !== undefined && item.count > 0 && (
                        <span className="text-xs font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick Preferences */}
              <div className="mt-6 pt-5 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider px-1 block">
                  Bağlantı Modu
                </span>
                <button
                  onClick={() => setLowDataMode(!lowDataMode)}
                  className="mt-2.5 w-full flex items-center justify-between p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181B] border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    {lowDataMode ? (
                      <WifiOff className="w-4 h-4 text-emerald-500" strokeWidth={1.5} />
                    ) : (
                      <Wifi className="w-4 h-4 text-emerald-500" strokeWidth={1.5} />
                    )}
                    <div className="text-left">
                      <div className="font-semibold text-xs">Düşük Veri Modu</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {lowDataMode ? 'Açık (Mobil internet tasarrufu)' : 'Kapalı (Maksimum kalite)'}
                      </div>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${lowDataMode ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-200 dark:bg-[#222226] text-zinc-600 dark:text-zinc-400'}`}>
                    {lowDataMode ? 'Açık' : 'Kapalı'}
                  </span>
                </button>
              </div>
            </div>

            {/* Currently Playing Status */}
            {currentlyPlayingName && (
              <div className="p-3.5 rounded-lg bg-zinc-50 dark:bg-[#18181B] border border-emerald-500/30 text-zinc-900 dark:text-zinc-100 mt-4">
                <div className="flex items-center gap-2 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 mb-1 uppercase tracking-wider">
                  <Radio className="w-3 h-3" strokeWidth={1.5} />
                  <span>Şu An Çalıyor</span>
                </div>
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{currentlyPlayingName}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
});

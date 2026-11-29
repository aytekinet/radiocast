import React, { memo } from 'react';
import {
  Compass,
  Radio,
  Mic,
  Heart,
  Clock,
  Settings,
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  favoritesCount: number;
  playlistsCount?: number;
  currentlyPlayingName?: string;
  onSelectQuickFilter?: (filter: 'popular' | 'aac') => void;
  onOpenBigScreen?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = memo(({
  activeTab,
  setActiveTab,
  favoritesCount
}) => {
  const navItems = [
    {
      id: 'discover',
      label: 'Keşfet',
      icon: Compass
    },
    {
      id: 'radios',
      label: 'Radyolar',
      icon: Radio
    },
    {
      id: 'podcasts',
      label: 'Podcastler',
      icon: Mic
    },
    {
      id: 'favorites',
      label: 'Favoriler',
      icon: Heart,
      count: favoritesCount
    },
    {
      id: 'history',
      label: 'Geçmiş',
      icon: Clock
    },
    {
      id: 'settings',
      label: 'Ayarlar',
      icon: Settings
    }
  ];

  return (
    <aside className="hidden md:flex w-60 lg:w-64 bg-white dark:bg-[#121215] border-r border-zinc-200 dark:border-zinc-800/80 flex-col justify-between shrink-0 p-5 select-none transition-colors">
      <div>
        {/* Brand Header */}
        <div
          onClick={() => setActiveTab('discover')}
          className="flex items-center gap-3 px-3 py-2 cursor-pointer group mb-7"
        >
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500/15 transition-colors">
            <Radio className="w-[18px] h-[18px]" strokeWidth={1.5} />
          </div>
          <span className="font-bold text-lg text-zinc-900 dark:text-zinc-50 tracking-tight group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
            RadioCast
          </span>
        </div>

        {/* Navigation Menu */}
        <nav className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] transition-colors cursor-pointer group ${
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold border border-emerald-500/20'
                    : 'text-zinc-600 dark:text-zinc-400 font-medium hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-[#18181B] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Icon
                    strokeWidth={1.5}
                    className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                      isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-700 dark:group-hover:text-zinc-200'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                {item.count !== undefined && item.count > 0 && (
                  <span className={`text-xs font-mono tabular-nums ${
                    isActive ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-zinc-400 dark:text-zinc-500'
                  }`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Branding */}
      <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800/80 px-3">
        <h4 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100 tracking-tight">RadioCast</h4>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-500 mt-0.5">Canlı Radyo & Podcast</p>
      </div>
    </aside>
  );
});

import React from 'react';
import {
  Compass,
  Radio,
  Mic,
  Heart,
  Clock,
  ListMusic,
  DownloadCloud,
  Settings,
  Scale,
  BarChart2,
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  favoritesCount: number;
  playlistsCount: number;
  currentlyPlayingName?: string;
  onSelectQuickFilter?: (filter: 'all' | 'popular' | 'aac') => void;
  onOpenBigScreen?: () => void;
  onOpenWrapped?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  favoritesCount,
  playlistsCount,
  onOpenWrapped,
}) => {
  const mainNav = [
    { id: 'discover', label: 'Keşfet', icon: Compass },
    { id: 'radios', label: 'Radyolar', icon: Radio },
    { id: 'podcasts', label: 'Podcastler', icon: Mic },
  ];

  const libraryNav = [
    { id: 'favorites', label: 'Favoriler', icon: Heart, count: favoritesCount },
    { id: 'history', label: 'Geçmiş', icon: Clock },
    { id: 'playlists', label: 'Listeler', icon: ListMusic, count: playlistsCount },
    { id: 'downloads', label: 'İndirilenler', icon: DownloadCloud },
  ];

  const renderItem = (item: {
    id: string;
    label: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    count?: number;
  }) => {
    const Icon = item.icon;
    const isActive =
      activeTab === item.id ||
      (item.id === 'radios' && activeTab === 'countries');

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveTab(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[14px] transition-colors cursor-pointer text-left min-h-[40px] ${
          isActive
            ? 'bg-[var(--bg-surface-elevated)] text-[var(--accent)] font-semibold'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]/70 font-medium'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
            }`}
            strokeWidth={1.5}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {typeof item.count === 'number' && item.count > 0 && (
          <span className="text-[12px] text-[var(--text-muted)] tnum shrink-0">
            {item.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      aria-label="Ana menü"
      className="hidden md:flex flex-col w-[212px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-5 select-none overflow-y-auto"
    >
      {/* Brand mark aligned on the exact same left axis as nav items */}
      <button
        type="button"
        onClick={() => setActiveTab('discover')}
        className="flex items-center gap-2.5 px-3 mb-6 text-left cursor-pointer"
        aria-label="RadioCast ana sayfa"
      >
        <span className="w-7 h-7 rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] flex items-center justify-center shrink-0">
          <Radio className="w-4 h-4" strokeWidth={1.5} />
        </span>
        <span className="text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
          RadioCast
        </span>
      </button>

      <nav className="flex-1 flex flex-col gap-6">
        <div className="space-y-0.5">
          {mainNav.map(renderItem)}
        </div>

        <div className="space-y-0.5">
          <div className="px-3 pb-1.5 text-[12px] font-medium text-[var(--text-muted)]">
            Kitaplık
          </div>
          {libraryNav.map(renderItem)}
          {onOpenWrapped && (
            <button
              type="button"
              onClick={onOpenWrapped}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]/70 transition-colors cursor-pointer text-left min-h-[40px]"
            >
              <BarChart2 className="w-4 h-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.5} />
              <span className="truncate">Dinleme özeti</span>
            </button>
          )}
        </div>
      </nav>

      <div className="pt-4 mt-4 border-t border-[var(--border-subtle)] space-y-0.5">
        {renderItem({ id: 'settings', label: 'Ayarlar', icon: Settings })}
        {renderItem({ id: 'copyright', label: 'Yasal ve telif', icon: Scale })}
      </div>
    </aside>
  );
};

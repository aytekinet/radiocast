import React from 'react';
import { Compass, Search, Bookmark } from 'lucide-react';

interface MobileNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  favoritesCount: number;
  onOpenSearch?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const isDiscover =
    activeTab === 'discover' ||
    activeTab === 'radios' ||
    activeTab === 'countries' ||
    activeTab === 'podcasts';
  const isSearch = activeTab === 'search';
  const isLibrary =
    activeTab === 'favorites' ||
    activeTab === 'history' ||
    activeTab === 'playlists' ||
    activeTab === 'downloads' ||
    activeTab === 'settings' ||
    activeTab === 'copyright' ||
    activeTab === 'dmca' ||
    activeTab === 'takedown' ||
    activeTab === 'privacy' ||
    activeTab === 'terms' ||
    activeTab === 'content-policy' ||
    activeTab === 'counter-notice';

  const items = [
    { id: 'discover', label: 'Keşfet', icon: Compass, active: isDiscover },
    { id: 'search', label: 'Ara', icon: Search, active: isSearch },
    { id: 'favorites', label: 'Kitaplık', icon: Bookmark, active: isLibrary },
  ];

  return (
    <nav
      aria-label="Mobil gezinme"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] safe-pb"
    >
      <div className="grid grid-cols-3 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={item.active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors cursor-pointer ${
                item.active
                  ? 'text-[var(--accent)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] font-medium'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={1.5} />
              <span className="text-[12px] leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

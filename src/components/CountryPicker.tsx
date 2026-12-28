import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Globe, Search, Check, ChevronDown, X } from 'lucide-react';
import { ALL_COUNTRIES } from '../constants/categories';
import { getRecentCountries } from '../services/storage';
import { turkishIncludes } from '../utils/turkishSearch';

export interface DesktopPopoverRect {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

/**
 * Computes a viewport-clamped position for the desktop CountryPicker popover
 * against all 4 viewport edges (left, right, top, bottom) so it never clips.
 */
export function computeDesktopPopoverPosition(params: {
  triggerRect: { top: number; bottom: number; left: number; right: number; width: number };
  popoverWidth?: number;
  popoverPreferredHeight?: number;
  viewportWidth: number;
  viewportHeight: number;
  margin?: number;
  gap?: number;
}): DesktopPopoverRect {
  const margin = params.margin ?? 12;
  const gap = params.gap ?? 8;
  const width = Math.min(params.popoverWidth ?? 304, Math.max(220, params.viewportWidth - margin * 2));
  const preferredH = params.popoverPreferredHeight ?? 380;

  // Horizontal: right-align to trigger by default, then clamp to [margin, viewportWidth - margin - width]
  let left = params.triggerRect.right - width;
  if (left + width > params.viewportWidth - margin) {
    left = params.viewportWidth - margin - width;
  }
  if (left < margin) {
    left = margin;
  }

  // Vertical: prefer below trigger; flip above if insufficient space below and more space above
  const spaceBelow = params.viewportHeight - params.triggerRect.bottom - gap - margin;
  const spaceAbove = params.triggerRect.top - gap - margin;

  let top: number;
  let maxHeight: number;

  if (spaceBelow >= Math.min(260, preferredH) || spaceBelow >= spaceAbove) {
    top = Math.max(margin, params.triggerRect.bottom + gap);
    maxHeight = Math.max(160, Math.min(preferredH, spaceBelow));
  } else {
    maxHeight = Math.max(160, Math.min(preferredH, spaceAbove));
    top = Math.max(margin, params.triggerRect.top - gap - maxHeight);
  }

  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(width),
    maxHeight: Math.round(maxHeight),
  };
}

interface CountryPickerProps {
  selectedCountry: string;
  onSelectCountry: (code: string) => void;
  compact?: boolean;
  className?: string;
}

export const CountryPicker: React.FC<CountryPickerProps> = ({
  selectedCountry,
  onSelectCountry,
  compact = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [recents, setRecents] = useState<string[]>(() => getRecentCountries());
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [desktopPos, setDesktopPos] = useState<DesktopPopoverRect | null>(null);
  const [viewportMetrics, setViewportMetrics] = useState<{ height: number; offsetTop: number }>({
    height: typeof window !== 'undefined' ? window.innerHeight : 700,
    offsetTop: 0,
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const selectedObj = useMemo(
    () =>
      ALL_COUNTRIES.find((c) => c.code === selectedCountry.toUpperCase()) || {
        code: selectedCountry.toUpperCase() || 'TR',
        name: selectedCountry.toUpperCase() || 'TR',
      },
    [selectedCountry]
  );

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const mobile = window.innerWidth < 768;
    setIsMobile(mobile);

    const vv = window.visualViewport;
    if (vv) {
      setViewportMetrics({ height: Math.round(vv.height), offsetTop: Math.round(vv.offsetTop) });
    } else {
      setViewportMetrics({ height: window.innerHeight, offsetTop: 0 });
    }

    if (!mobile && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setDesktopPos(
        computeDesktopPopoverPosition({
          triggerRect: rect,
          viewportWidth: vv ? vv.width : window.innerWidth,
          viewportHeight: vv ? vv.height : window.innerHeight,
        })
      );
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setRecents(getRecentCountries());
    setFilter('');
    updatePosition();

    // Prevent background scroll when mobile sheet is open
    const prevOverflow = document.body.style.overflow;
    if (window.innerWidth < 768) {
      document.body.style.overflow = 'hidden';
    }

    const focusTimer = setTimeout(() => inputRef.current?.focus(), 25);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (dialogRef.current?.contains(target)) return;
      setOpen(false);
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', updatePosition);
      vv.addEventListener('scroll', updatePosition);
    }

    return () => {
      clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
      if (vv) {
        vv.removeEventListener('resize', updatePosition);
        vv.removeEventListener('scroll', updatePosition);
      }
    };
  }, [open, updatePosition]);

  const filteredCountries = useMemo(() => {
    const q = filter.trim();
    if (!q) return ALL_COUNTRIES;
    return ALL_COUNTRIES.filter(
      (c) => turkishIncludes(c.name, q) || turkishIncludes(c.code, q)
    );
  }, [filter]);

  const recentCountries = useMemo(() => {
    if (filter.trim()) return [];
    return recents
      .map((code) => ALL_COUNTRIES.find((c) => c.code === code))
      .filter((c): c is (typeof ALL_COUNTRIES)[number] => Boolean(c));
  }, [recents, filter]);

  const handleChoose = (code: string) => {
    onSelectCountry(code.toUpperCase());
    setOpen(false);
    setTimeout(() => buttonRef.current?.focus(), 0);
  };

  const handleClose = () => {
    setOpen(false);
    setTimeout(() => buttonRef.current?.focus(), 0);
  };

  const renderCountryList = () => (
    <div
      role="listbox"
      aria-label="Ülkeler"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1"
    >
      {recentCountries.length > 0 && (
        <div className="pb-1 mb-1 border-b border-[var(--border-subtle)]">
          <div className="px-3.5 py-1.5 text-[12px] font-medium text-[var(--text-muted)]">
            Son kullanılanlar
          </div>
          {recentCountries.map((c) => {
            const active = c.code === selectedObj.code;
            return (
              <button
                key={`recent-${c.code}`}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleChoose(c.code)}
                className={`w-full flex items-center justify-between px-3.5 min-h-[44px] text-left text-[14px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-surface-elevated)] text-[var(--accent)] font-semibold'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
                }`}
              >
                <span className="truncate">{c.name}</span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-[12px] text-[var(--text-muted)] tnum">{c.code}</span>
                  {active && <Check className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {filteredCountries.length === 0 ? (
        <div className="px-4 py-8 text-center text-[13px] text-[var(--text-muted)]">
          Eşleşen ülke bulunamadı.
        </div>
      ) : (
        filteredCountries.map((c) => {
          const active = c.code === selectedObj.code;
          return (
            <button
              key={c.code}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => handleChoose(c.code)}
              className={`w-full flex items-center justify-between px-3.5 min-h-[44px] text-left text-[14px] transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--bg-surface-elevated)] text-[var(--accent)] font-semibold'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-elevated)]'
              }`}
            >
              <span className="truncate">{c.name}</span>
              <span className="flex items-center gap-2 shrink-0">
                <span className="text-[12px] text-[var(--text-muted)] tnum">{c.code}</span>
                {active && <Check className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />}
              </span>
            </button>
          );
        })
      )}
    </div>
  );

  const renderSearchHeader = (showCloseButton: boolean) => (
    <div className="shrink-0 p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
      {showCloseButton && (
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="space-y-0.5">
            <h2 className="text-[16px] font-bold text-[var(--text-primary)]">Radyo ülkesi seç</h2>
            <p className="text-[12px] text-[var(--text-muted)]">
              Yalnızca radyo kataloğunu değiştirir · <span className="tnum">{filteredCountries.length}</span> ülke
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Ülke seçiciyi kapat"
            className="w-10 h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      <div className="relative">
        <Search
          className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.5}
        />
        <input
          ref={inputRef}
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Ülke adı veya kodu (ör. DE, Almanya)"
          aria-label="Ülke ara"
          className="w-full h-10 pl-9 pr-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[14px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
        />
        {filter && (
          <button
            type="button"
            onClick={() => {
              setFilter('');
              inputRef.current?.focus();
            }}
            aria-label="Ülke aramasını temizle"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {!showCloseButton && (
        <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)] px-0.5">
          <span>Yalnızca radyo kataloğunu değiştirir.</span>
          <span className="tnum">{filteredCountries.length}</span>
        </div>
      )}
    </div>
  );

  const portalContent =
    open && typeof document !== 'undefined'
      ? isMobile
        ? createPortal(
            <div
              className="fixed inset-x-0 z-[10000] bg-black/60 flex flex-col justify-end"
              style={{
                top: `${viewportMetrics.offsetTop}px`,
                height: `${viewportMetrics.height}px`,
              }}
              onClick={handleClose}
            >
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label="Radyo ülkesi seç"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-h-full flex flex-col rounded-t-2xl border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
                style={{
                  maxHeight: `${Math.max(240, viewportMetrics.height - 20)}px`,
                  paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                }}
              >
                {renderSearchHeader(true)}
                {renderCountryList()}
              </div>
            </div>,
            document.body
          )
        : desktopPos
        ? createPortal(
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="false"
              aria-label="Radyo ülkesi seç"
              style={{
                position: 'fixed',
                left: `${desktopPos.left}px`,
                top: `${desktopPos.top}px`,
                width: `${desktopPos.width}px`,
                maxHeight: `${desktopPos.maxHeight}px`,
              }}
              className="z-[10000] flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
            >
              {renderSearchHeader(false)}
              {renderCountryList()}
            </div>,
            document.body
          )
        : null
      : null;

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Radyo ülkesi: ${selectedObj.name} (${selectedObj.code})`}
        className={`inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap min-h-[40px] ${
          compact ? 'px-2.5 py-1.5 text-[13px]' : 'px-3 py-2 text-[14px]'
        }`}
      >
        <Globe className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
        <span className="font-medium truncate max-w-[180px]">
          {compact ? selectedObj.code : `Radyo ülkesi · ${selectedObj.name}`}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={1.5}
        />
      </button>

      {portalContent}
    </div>
  );
};

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Globe, Search, Check, ChevronDown, X } from 'lucide-react';
import { ALL_COUNTRIES } from '../constants/categories';
import { getRecentCountries } from '../services/storage';
import { turkishIncludes } from '../utils/turkishSearch';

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
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const selectedObj = useMemo(
    () =>
      ALL_COUNTRIES.find((c) => c.code === selectedCountry.toUpperCase()) || {
        code: selectedCountry.toUpperCase() || 'TR',
        name: selectedCountry.toUpperCase() || 'TR',
      },
    [selectedCountry]
  );

  useEffect(() => {
    if (!open) return;
    setRecents(getRecentCountries());
    setFilter('');
    const t = setTimeout(() => inputRef.current?.focus(), 20);

    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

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
    buttonRef.current?.focus();
  };

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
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

      {open && (
        <div
          role="dialog"
          aria-label="Radyo ülkesi seç"
          className="absolute right-0 mt-2 w-72 max-w-[90vw] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] z-50 overflow-hidden"
        >
          <div className="p-2.5 border-b border-[var(--border-subtle)]">
            <div className="relative">
              <Search
                className="w-4 h-4 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                ref={inputRef}
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Ülke adı veya kodu (ör. DE, Almanya)"
                className="w-full pl-8 pr-7 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[14px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
              />
              {filter && (
                <button
                  type="button"
                  onClick={() => setFilter('')}
                  aria-label="Ülke aramasını temizle"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer p-0.5"
                >
                  <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                </button>
              )}
            </div>
            <p className="mt-1.5 text-[12px] text-[var(--text-muted)] px-0.5">
              Yalnızca radyo kataloğunu değiştirir.
            </p>
          </div>

          <div role="listbox" aria-label="Ülkeler" className="max-h-72 overflow-y-auto py-1">
            {recentCountries.length > 0 && (
              <div className="pb-1 mb-1 border-b border-[var(--border-subtle)]">
                <div className="px-3 py-1 text-[12px] font-medium text-[var(--text-muted)]">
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
                      className={`w-full flex items-center justify-between px-3 py-2 text-left text-[14px] transition-colors cursor-pointer ${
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
              <div className="px-3 py-6 text-center text-[13px] text-[var(--text-muted)]">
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
                    className={`w-full flex items-center justify-between px-3 py-2 text-left text-[14px] transition-colors cursor-pointer ${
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
        </div>
      )}
    </div>
  );
};

import type { RadioStation } from '../types';

/**
 * Normalizes podcast/media duration values to finite whole seconds.
 * Accepts: "HH:MM:SS", "MM:SS", numeric seconds, or explicit milliseconds flag.
 * Returns 0 when unknown/invalid (NEVER invents fake defaults like 1800).
 */
export function normalizeDurationSeconds(
  raw: string | number | null | undefined,
  options?: { isMilliseconds?: boolean }
): number {
  if (raw === null || raw === undefined || raw === '') return 0;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    const secs = options?.isMilliseconds ? raw / 1000 : raw;
    return Math.round(secs);
  }

  const trimmed = String(raw).trim();
  if (!trimmed) return 0;

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map((p) => Number(p.trim()));
    if (parts.some((p) => !Number.isFinite(p) || p < 0)) return 0;
    if (parts.length === 3) {
      return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
    if (parts.length === 2) {
      return Math.round(parts[0] * 60 + parts[1]);
    }
    return 0;
  }

  const numeric = Number(trimmed);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  const secs = options?.isMilliseconds ? numeric / 1000 : numeric;
  return Math.round(secs);
}

/**
 * Formats seconds as MM:SS or H:MM:SS for timeline, resume CTAs, and player readouts.
 */
export function formatTimeMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Formats duration for badges/metadata:
 * - Unknown / <= 0 -> '' (caller can hide or show 'Süre bilinmiyor')
 * - < 60s -> '45 sn'
 * - < 3600s -> '7:43' (compact exact) when compact=true, else '7 dk 43 sn' or '30 dk'
 * - >= 3600s -> '1 sa 12 dk'
 */
export function formatDurationLabel(seconds: number, compact = false): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  if (total < 60) {
    return `${total} sn`;
  }
  if (compact) {
    return formatTimeMMSS(total);
  }
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return m > 0 ? `${h} sa ${m} dk` : `${h} sa`;
  }
  if (s === 0) return `${m} dk`;
  return `${m} dk ${s} sn`;
}

export interface ComputedPodcastProgress {
  savedSeconds: number;
  durationSeconds: number;
  remainingSeconds: number;
  pct: number | null;
  isValidDuration: boolean;
  isCompleted: boolean;
  hasProgress: boolean;
  isUnplayed: boolean;
}

/**
 * Single source of truth for episode progress, percentage, and remaining time.
 * Always prefers verified finite media duration over stale catalog/RSS guesses.
 */
export function computePodcastProgress(params: {
  savedSeconds?: number;
  mediaDurationSeconds?: number;
  episodeDurationSeconds?: number;
  completed?: boolean;
}): ComputedPodcastProgress {
  const savedSeconds = Math.max(0, Math.floor(Number(params.savedSeconds || 0)));
  const mediaDur = Number(params.mediaDurationSeconds || 0);
  const epDur = Number(params.episodeDurationSeconds || 0);

  const durationSeconds =
    Number.isFinite(mediaDur) && mediaDur > 0
      ? Math.round(mediaDur)
      : Number.isFinite(epDur) && epDur > 0
      ? Math.round(epDur)
      : 0;

  const isValidDuration = durationSeconds > 0 && savedSeconds <= durationSeconds + 5;
  const clampedSaved = durationSeconds > 0 ? Math.min(savedSeconds, durationSeconds) : savedSeconds;
  const isCompleted = Boolean(
    params.completed || (isValidDuration && clampedSaved >= durationSeconds * 0.92)
  );
  const hasProgress = !isCompleted && savedSeconds > 0;
  const isUnplayed = !isCompleted && savedSeconds === 0;

  let pct: number | null = null;
  if (isCompleted) {
    pct = 100;
  } else if (isValidDuration && durationSeconds > 0) {
    pct = Math.min(99, Math.max(0, Math.round((clampedSaved / durationSeconds) * 100)));
  }

  const remainingSeconds =
    isValidDuration && !isCompleted ? Math.max(0, durationSeconds - clampedSaved) : 0;

  return {
    savedSeconds: clampedSaved,
    durationSeconds,
    remainingSeconds,
    pct,
    isValidDuration,
    isCompleted,
    hasProgress,
    isUnplayed,
  };
}

/**
 * Formats a verified timestamp in Turkish locale. Returns '' when missing/invalid (never 'Güncel').
 */
export function formatVerifiedDate(millis?: number | null): string {
  if (!millis || !Number.isFinite(millis) || millis <= 0) return '';
  try {
    const d = new Date(millis);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('tr-TR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

/**
 * Detects generic auto-generated placeholder descriptions like
 * "X tarafından hazırlanan Y podcast serisi." or "X - Music serisi."
 */
export function isGenericPlaceholderDescription(desc?: string | null): boolean {
  if (!desc) return true;
  const t = desc.trim();
  if (!t) return true;
  if (/tarafından hazırlanan .+ podcast serisi\.?$/i.test(t)) return true;
  if (/^.+ - .+ serisi\.?$/i.test(t)) return true;
  return false;
}

export function decodeHtmlText(str?: string | null): string {
  if (!str) return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const BOGUS_TOKENS = new Set(['unknown', 'unk', 'n/a', 'na', 'null', 'undefined', 'none', '-']);
const CODEC_QUALITY_TOKENS = new Set(['aac', 'aac+', 'mp3', 'ogg', 'flac', 'opus', 'wma', 'm3u8', 'hls']);

/**
 * Cleans station city & genre metadata, removing UNKNOWN or bogus codec labels.
 */
export function cleanStationMeta(station: Partial<RadioStation>): {
  city: string;
  genre: string;
  countryCode: string;
  metaLine: string;
} {
  const rawCity = (station.state || '').trim();
  const city =
    rawCity && !BOGUS_TOKENS.has(rawCity.toLowerCase()) ? rawCity : '';

  const rawGenre =
    station.mainCategory ||
    station.categoryGroup ||
    (station.tags || '').split(',')[0] ||
    '';
  const genreCandidate = rawGenre.trim();
  const lowerGenre = genreCandidate.toLowerCase();
  const genre =
    genreCandidate &&
    !BOGUS_TOKENS.has(lowerGenre) &&
    !CODEC_QUALITY_TOKENS.has(lowerGenre)
      ? genreCandidate
      : '';

  const countryCode = (station.countrycode || station.countryCode || '').toUpperCase();
  const parts = [city, genre].filter(Boolean);
  const metaLine = parts.join(' · ') || station.country || countryCode || '';

  return { city, genre, countryCode, metaLine };
}

export function getStationMonogram(name?: string | null): string {
  if (!name) return 'R';
  const cleaned = name.replace(/[^a-zA-Z0-9ÇĞİÖŞÜçğıöşü\s]/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toLocaleUpperCase('tr-TR');
  }
  return (words[0] || 'R').slice(0, 2).toLocaleUpperCase('tr-TR');
}

export function isPodcastOlderThanDays(millis?: number | null, days = 180): boolean {
  if (!millis || !Number.isFinite(millis) || millis <= 0) return false;
  const ageMs = Date.now() - millis;
  return ageMs > days * 24 * 60 * 60 * 1000;
}

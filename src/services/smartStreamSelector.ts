import { RadioStation, StreamCandidate, StreamTransport } from '../types';
import { VERIFIED_TURKISH_STATIONS, ALL_TURKISH_STATIONS } from '../data/fallbackStations';

export type { StreamCandidate, StreamTransport };

export interface BrowserAudioCapabilities {
  canPlayMp3: boolean;
  canPlayAac: boolean;
  canPlayHlsNative: boolean;
  canPlayHlsMse: boolean;
  isHttpsOrigin: boolean;
  isSafari: boolean;
  isIos: boolean;
}

interface WorkingStreamRecord {
  url: string;
  stationId: string;
  transport: StreamTransport;
  isHls: boolean;
  codec?: string;
  verifiedAt: number;
  expiresAt: number;
}

const CACHE_KEY_PREFIX = 'radiocast_working_stream_v2_';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const inMemoryCache = new Map<string, WorkingStreamRecord>();
const BLOCKED_STREAM_PATTERN = /chat_sound\.mp3|embed\.tawk\.to/i;

/**
 * Returns true if a URL is explicitly blocked (e.g., tawk.to notification chime).
 */
export function isBlockedStreamUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return BLOCKED_STREAM_PATTERN.test(unwrapProxyTargetUrl(url));
}

/**
 * Splits multi-URL fallback strings ONLY when ';' is immediately followed by http:// or https://.
 * Preserves Shoutcast paths like "/;stream.mp3" as a single URL.
 */
export function splitFallbackUrls(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/;(?=https?:\/\/)/i)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !isBlockedStreamUrl(part));
}

/**
 * Unwrap our own `/api/radio/proxy?url=...` endpoint so transport/codec detection
 * inspects the real inner stream URL instead of the encoded query string.
 */
export function unwrapProxyTargetUrl(url: string): string {
  const clean = (url || '').trim();
  if (!clean.includes('/api/radio/proxy')) return clean;
  try {
    const parsed = new URL(clean, 'https://radiocast.local');
    const inner = parsed.searchParams.get('url') || parsed.searchParams.get('streamUrl');
    return inner ? inner.trim() : clean;
  } catch {
    return clean;
  }
}

/**
 * Infers stream transport strictly from the URL (never blindly from station-level `hls` flag
 * so progressive AAC/MP3 fallback URLs are NEVER fed to hls.js!).
 */
export function detectStreamTransport(rawUrl: string, explicitTransport?: StreamTransport): StreamTransport {
  if (explicitTransport === 'hls' || explicitTransport === 'progressive') {
    return explicitTransport;
  }
  const inner = unwrapProxyTargetUrl(rawUrl).toLowerCase();
  const pathOnly = inner.split('?')[0].split('#')[0];

  if (pathOnly.endsWith('.m3u8') || inner.includes('.m3u8?') || inner.includes('format=hls')) {
    return 'hls';
  }
  // Explicit progressive audio extensions / Shoutcast / Icecast endpoints
  if (
    pathOnly.endsWith('.mp3') ||
    pathOnly.endsWith('.aac') ||
    pathOnly.endsWith('.aacp') ||
    pathOnly.endsWith('.m4a') ||
    pathOnly.endsWith('.ogg') ||
    pathOnly.endsWith('.opus') ||
    pathOnly.endsWith('.mp4') ||
    inner.includes('/stream') ||
    inner.includes('listen.pls') ||
    inner.includes(';stream') ||
    /:\d{4,5}(\/|$|\?)/.test(inner)
  ) {
    return 'progressive';
  }

  return 'progressive';
}

/**
 * Infers audio codec independently from transport.
 */
export function detectAudioCodec(rawUrl: string, stationCodec?: string): string | undefined {
  const inner = unwrapProxyTargetUrl(rawUrl).toLowerCase();
  if (inner.includes('.aacp') || inner.includes('aacp')) return 'AAC+';
  if (inner.includes('.aac') || inner.includes('aac')) return 'AAC';
  if (inner.includes('.ogg') || inner.includes('ogg')) return 'OGG';
  if (inner.includes('.opus') || inner.includes('opus')) return 'OPUS';
  if (inner.includes('.mp3') || inner.includes('mp3')) return 'MP3';
  const normalized = (stationCodec || '').trim().toUpperCase();
  if (normalized && normalized !== 'UNKNOWN' && normalized !== 'HLS') return normalized;
  return undefined;
}

export function detectBrowserCapabilities(audioElement?: HTMLAudioElement): BrowserAudioCapabilities {
  const isBrowser = typeof window !== 'undefined';
  const ua = isBrowser ? navigator.userAgent : '';
  const isIos = isBrowser && /iPad|iPhone|iPod/.test(ua);
  const isSafari = isBrowser && /^((?!chrome|android).)*safari/i.test(ua);
  const isHttpsOrigin = isBrowser && window.location.protocol === 'https:';

  let canPlayMp3 = true;
  let canPlayAac = true;
  let canPlayHlsNative = false;
  let canPlayHlsMse = false;

  if (isBrowser) {
    const probe = audioElement || (typeof Audio !== 'undefined' ? new Audio() : null);
    if (probe) {
      canPlayMp3 = probe.canPlayType('audio/mpeg') !== '';
      canPlayAac =
        probe.canPlayType('audio/aac') !== '' ||
        probe.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '';
      canPlayHlsNative = probe.canPlayType('application/vnd.apple.mpegurl') !== '';
    }
    canPlayHlsMse = typeof (window as any).MediaSource !== 'undefined';
  }

  return {
    canPlayMp3,
    canPlayAac,
    canPlayHlsNative,
    canPlayHlsMse,
    isHttpsOrigin,
    isSafari,
    isIos,
  };
}

export function getCachedWorkingStream(stationId?: string): WorkingStreamRecord | null {
  if (!stationId) return null;
  const key = `${CACHE_KEY_PREFIX}${stationId}`;

  const mem = inMemoryCache.get(key);
  if (mem) {
    if (Date.now() < mem.expiresAt && !isBlockedStreamUrl(mem.url)) return mem;
    inMemoryCache.delete(key);
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WorkingStreamRecord>;
        if (parsed && parsed.expiresAt && Date.now() < parsed.expiresAt && parsed.url && !isBlockedStreamUrl(parsed.url)) {
          const transport = detectStreamTransport(parsed.url, parsed.transport);
          const normalized: WorkingStreamRecord = {
            url: parsed.url,
            stationId,
            transport,
            isHls: transport === 'hls',
            codec: parsed.codec,
            verifiedAt: parsed.verifiedAt || Date.now(),
            expiresAt: parsed.expiresAt,
          };
          inMemoryCache.set(key, normalized);
          return normalized;
        }
        localStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
  }

  return null;
}

export function saveWorkingStream(
  stationId: string,
  url: string,
  transportOrIsHls: StreamTransport | boolean = 'progressive',
  codec?: string
): void {
  if (!stationId || !url || isBlockedStreamUrl(url)) return;
  const key = `${CACHE_KEY_PREFIX}${stationId}`;
  const explicitTransport: StreamTransport | undefined =
    typeof transportOrIsHls === 'boolean'
      ? (transportOrIsHls ? 'hls' : 'progressive')
      : transportOrIsHls;
  const transport = detectStreamTransport(url, explicitTransport);
  const record: WorkingStreamRecord = {
    url: url.trim(),
    stationId,
    transport,
    isHls: transport === 'hls',
    codec,
    verifiedAt: Date.now(),
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  inMemoryCache.set(key, record);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(key, JSON.stringify(record));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function invalidateWorkingStream(stationId?: string, failedUrl?: string): void {
  if (!stationId) return;
  const key = `${CACHE_KEY_PREFIX}${stationId}`;

  const current = getCachedWorkingStream(stationId);
  if (!failedUrl || (current && current.url === failedUrl.trim())) {
    inMemoryCache.delete(key);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
    }
  }
}

export function isRealAudioProgressing(audio: HTMLAudioElement): boolean {
  if (!audio) return false;
  try {
    const hasCurrentTime = audio.currentTime > 0.05;
    const hasBufferedProgress = audio.buffered.length > 0 && audio.buffered.end(0) > 0.1;
    const isReady = audio.readyState >= 2;
    return !audio.paused && (hasCurrentTime || hasBufferedProgress) && isReady;
  } catch {
    return false;
  }
}

function getStrictVerifiedAlternates(station: RadioStation): Array<{ url: string; codec?: string }> {
  const stationId = (station.id || station.stationuuid || '').trim().toLowerCase();
  const primaryUrl = (station.url_resolved || station.url || station.playUrl || '').trim();
  const alternates: Array<{ url: string; codec?: string }> = [];

  const addIfValid = (u?: string | null, codec?: string) => {
    if (u && typeof u === 'string') {
      const clean = u.trim();
      if (clean && !isBlockedStreamUrl(clean) && !alternates.some((a) => a.url === clean)) {
        alternates.push({ url: clean, codec });
      }
    }
  };

  const allCurated = [...VERIFIED_TURKISH_STATIONS, ...ALL_TURKISH_STATIONS];
  for (const s of allCurated) {
    const sId = (s.id || s.stationuuid || '').trim().toLowerCase();
    const sUrl = (s.url_resolved || s.url || s.playUrl || '').trim();
    if (stationId && sId && stationId === sId) {
      addIfValid(s.playUrl, s.codec);
      addIfValid(s.url_resolved, s.codec);
      addIfValid(s.url, s.codec);
      addIfValid(s.streamUrl, s.codec);
      if (Array.isArray(s.fallbackUrls)) {
        for (const fb of s.fallbackUrls.slice(0, 2)) addIfValid(fb, s.codec);
      }
      for (const fb of splitFallbackUrls(s.fallbackUrl)) addIfValid(fb, s.codec);
    } else if (primaryUrl && sUrl && primaryUrl === sUrl) {
      addIfValid(s.playUrl, s.codec);
      addIfValid(s.url_resolved, s.codec);
      if (Array.isArray(s.fallbackUrls)) {
        for (const fb of s.fallbackUrls.slice(0, 2)) addIfValid(fb, s.codec);
      }
      for (const fb of splitFallbackUrls(s.fallbackUrl)) addIfValid(fb, s.codec);
    }
  }

  return alternates;
}

/**
 * Generates typed, deduplicated, transport-aware stream candidates for a station.
 * - Never inherits station-level `hls: true` onto progressive AAC/MP3 fallback URLs.
 * - Never routes through unauthorized public third-party CORS proxies.
 * - Preserves existing station stream URLs unchanged.
 */
export function getSmartCandidatesForStation(
  station: RadioStation,
  browserCaps?: BrowserAudioCapabilities
): StreamCandidate[] {
  const caps = browserCaps || detectBrowserCapabilities();
  const stationId = station.id || station.stationuuid;
  const isHttpsPage = caps.isHttpsOrigin;

  const rawPool: Array<{
    url: string;
    source: StreamCandidate['source'];
    transport: StreamTransport;
    audioCodec?: string;
    backupIndex?: number;
  }> = [];

  const addRaw = (
    u?: string | null,
    source: StreamCandidate['source'] = 'direct',
    explicitTransport?: StreamTransport,
    explicitCodec?: string,
    backupIndex?: number
  ) => {
    if (!u || typeof u !== 'string') return;
    const clean = u.trim();
    if (!clean || isBlockedStreamUrl(clean)) return;
    if (rawPool.some((item) => item.url === clean)) return;

    const transport = detectStreamTransport(clean, explicitTransport);
    const audioCodec = detectAudioCodec(clean, explicitCodec || station.codec);
    rawPool.push({ url: clean, source, transport, audioCodec, backupIndex });
  };

  // 1. Cached verified working stream on this device
  const cached = getCachedWorkingStream(stationId);
  if (cached && cached.url) {
    addRaw(cached.url, 'cache', cached.transport, cached.codec);
  }

  // 2. Station declared primary streams — determine transport PER URL (never blindly copy station.hls!)
  addRaw(station.url_resolved, 'resolved');
  addRaw(station.playUrl, 'direct');
  addRaw(station.streamUrl, 'direct');
  addRaw(station.url, 'direct');

  // 3. Explicit multi-backup failover list (up to 2 distinct backups)
  const declaredBackups: string[] = [];
  if (Array.isArray(station.fallbackUrls)) {
    for (const u of station.fallbackUrls) {
      const clean = (u || '').trim();
      if (clean && !isBlockedStreamUrl(clean) && !declaredBackups.includes(clean)) {
        declaredBackups.push(clean);
      }
    }
  }
  for (const u of splitFallbackUrls(station.fallbackUrl)) {
    if (!declaredBackups.includes(u)) declaredBackups.push(u);
  }
  declaredBackups.slice(0, 2).forEach((fbUrl, idx) => {
    addRaw(fbUrl, 'fallback', undefined, undefined, idx);
  });

  // 4. Strictly verified alternates for the exact station ID/URL
  const strictAlternates = getStrictVerifiedAlternates(station);
  strictAlternates.forEach((alt, idx) => {
    addRaw(alt.url, 'fallback', undefined, alt.codec, Math.min(idx + declaredBackups.length, 3));
  });

  const candidateList: StreamCandidate[] = [];

  const pushCandidate = (cand: Omit<StreamCandidate, 'isHls'>) => {
    candidateList.push({
      ...cand,
      isHls: cand.transport === 'hls',
    });
  };

  for (const item of rawPool) {
    const rawUrl = item.url;
    const isCached = item.source === 'cache';
    const isFallback = item.source === 'fallback';
    const fbOffset = isFallback ? Math.min((item.backupIndex ?? 0) + 1, 3) * 2 : 0;
    const transport = item.transport;
    const audioCodec = item.audioCodec;

    if (rawUrl.toLowerCase().startsWith('https://')) {
      pushCandidate({
        url: rawUrl,
        transport,
        audioCodec,
        source: isCached ? 'cache' : item.source,
        priority: isCached ? 1 : (10 + fbOffset),
      });

      // Local first-party relay fallback for geo/CORS edge cases
      pushCandidate({
        url: `/api/radio/proxy?url=${encodeURIComponent(rawUrl)}`,
        transport,
        audioCodec,
        source: 'proxy',
        priority: isCached ? 12 : (20 + fbOffset),
      });
    } else if (rawUrl.toLowerCase().startsWith('http://')) {
      const isIpHost = /^http:\/\/\d+\.\d+\.\d+\.\d+/i.test(rawUrl);

      if (isHttpsPage) {
        if (!isIpHost) {
          const upgradedHttps = rawUrl.replace(/^http:\/\//i, 'https://');
          pushCandidate({
            url: upgradedHttps,
            transport,
            audioCodec,
            source: isCached ? 'cache' : 'upgraded_https',
            priority: isCached ? 2 : (isFallback ? 17 : 16),
          });
        }

        // First-party relay proxy (no public third-party corsproxy.io!)
        pushCandidate({
          url: `/api/radio/proxy?url=${encodeURIComponent(rawUrl)}`,
          transport,
          audioCodec,
          source: 'proxy',
          priority: isCached ? 5 : (20 + fbOffset),
        });

        pushCandidate({
          url: rawUrl,
          transport,
          audioCodec,
          source: 'direct',
          priority: 40 + fbOffset,
        });
      } else {
        pushCandidate({
          url: rawUrl,
          transport,
          audioCodec,
          source: isCached ? 'cache' : item.source,
          priority: isCached ? 1 : (10 + fbOffset),
        });
        pushCandidate({
          url: `/api/radio/proxy?url=${encodeURIComponent(rawUrl)}`,
          transport,
          audioCodec,
          source: 'proxy',
          priority: isCached ? 3 : (20 + fbOffset),
        });
      }
    } else {
      pushCandidate({
        url: rawUrl,
        transport,
        audioCodec,
        source: isCached ? 'cache' : item.source,
        priority: isCached ? 1 : (15 + fbOffset),
      });
    }
  }

  // First-party station ID relay route (derives transport from primary URL, NOT blindly station.hls)
  const primaryForRelay = station.url_resolved || station.playUrl || station.url || '';
  if (stationId && primaryForRelay && !isBlockedStreamUrl(primaryForRelay)) {
    const relayTransport = detectStreamTransport(primaryForRelay);
    pushCandidate({
      url: `/api/radio/stream/${encodeURIComponent(stationId)}`,
      transport: relayTransport,
      audioCodec: detectAudioCodec(primaryForRelay, station.codec),
      source: 'proxy',
      priority: 25,
    });
  }

  // Deduplicate keeping lowest priority
  const urlMap = new Map<string, StreamCandidate>();
  for (const cand of candidateList) {
    const existing = urlMap.get(cand.url);
    if (!existing || cand.priority < existing.priority) {
      urlMap.set(cand.url, cand);
    }
  }

  return Array.from(urlMap.values()).sort((a, b) => a.priority - b.priority);
}

/**
 * Computes exponential reconnect delay with jitter (base: 1, 2, 4, 8, 15 seconds).
 */
export const RECONNECT_BASE_DELAYS_SEC = [1, 2, 4, 8, 15];

export function computeReconnectDelayMs(attemptIndex: number, randomValue = Math.random()): number {
  const baseSec = RECONNECT_BASE_DELAYS_SEC[Math.min(Math.max(0, attemptIndex), RECONNECT_BASE_DELAYS_SEC.length - 1)];
  const clampedRand = Math.max(0, Math.min(1, randomValue));
  const jitterFactor = 0.85 + clampedRand * 0.3; // ±15% jitter
  return Math.round(baseSec * 1000 * jitterFactor);
}

export async function fetchOnDemandRadioBrowserAlternatives(stationuuid: string): Promise<StreamCandidate[]> {
  if (!stationuuid || stationuuid.length < 10) return [];

  const alternatives: StreamCandidate[] = [];
  const add = (u?: string | null, codec?: string) => {
    if (!u || typeof u !== 'string') return;
    const trimmed = u.trim();
    if (!trimmed) return;
    if (alternatives.some((item) => item.url.toLowerCase() === trimmed.toLowerCase())) return;
    const transport = detectStreamTransport(trimmed);
    alternatives.push({
      url: trimmed,
      transport,
      audioCodec: detectAudioCodec(trimmed, codec),
      source: 'ondemand',
      priority: 30,
      isHls: transport === 'hls',
    });
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`/api/radio/resolve-station/${encodeURIComponent(stationuuid)}`, {
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.station) {
        add(data.station.url_resolved, data.station.codec);
        add(data.station.url, data.station.codec);
      }
    }
  } catch {
    // ignore network errors
  }

  return alternatives;
}

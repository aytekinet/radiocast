import fs from 'node:fs';
import path from 'node:path';

const V3_PATH = 'public/assets/aistudio/RadioCast-V3-Yayinlar_c5afe790.json';
const OUT_PATH = 'reports/v3-probe-results.json';
const CONCURRENCY = 3;
const TIMEOUT_MS = 5500;
const MAX_AUDIO_BYTES = 16 * 1024;
const MAX_M3U8_BYTES = 32 * 1024;

const BLOCKED_RE = /chat_sound\.mp3|embed\.tawk\.to/i;
const SESSION_PARAM_RE = /(listeningSessionID=|downloadSessionID=|listenerid=|rj-tok=|zt=)/i;

const phase = process.argv[2] || 'priority';

const v3 = JSON.parse(fs.readFileSync(V3_PATH, 'utf8'));
let cache = {};
if (fs.existsSync(OUT_PATH)) {
  try {
    cache = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
  } catch {
    cache = {};
  }
}

function isAudioContentType(ct) {
  const s = (ct || '').toLowerCase();
  return (
    s.includes('audio/') ||
    s.includes('mpegurl') ||
    s.includes('application/octet-stream') ||
    s.includes('ogg') ||
    s.includes('aac') ||
    s.includes('mpeg')
  );
}

function isHlsUrl(url, ct) {
  const u = (url || '').toLowerCase().split('?')[0];
  const c = (ct || '').toLowerCase();
  return u.endsWith('.m3u8') || c.includes('mpegurl');
}

function sniffAudioMagic(buf) {
  if (!buf || buf.length < 4) return '';
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return 'mp3-id3';
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    if ((buf[1] & 0x16) === 0x10) return 'aac-adts';
    return 'mp3-or-aac-sync';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') return 'ogg';
  if (buf.subarray(0, 4).toString('ascii') === 'fLaC') return 'flac';
  if (buf[0] === 0x47) return 'mpeg-ts';
  return '';
}

async function readUpTo(response, maxBytes) {
  if (!response.body) return Buffer.alloc(0);
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(Buffer.from(value));
      total += value.byteLength;
    }
  } finally {
    try { await reader.cancel(); } catch {}
  }
  return Buffer.concat(chunks, Math.min(total, maxBytes));
}

async function probeOnce(url, followHls = true) {
  if (!url || typeof url !== 'string') return { ok: false, reason: 'empty' };
  if (BLOCKED_RE.test(url)) return { ok: false, blocked: true, reason: 'blocked_chat_sound' };
  if (!/^https?:\/\//i.test(url)) return { ok: false, reason: 'non_http' };

  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'Icy-MetaData': '1',
        'User-Agent': 'RadioCast-Audit/1.0',
        Accept: '*/*',
      },
      signal: ctrl.signal,
    });
    const finalUrl = res.url || url;
    const ct = res.headers.get('content-type') || '';
    const icyName = res.headers.get('icy-name') || '';
    const icyBr = res.headers.get('icy-br') || '';
    const acao = res.headers.get('access-control-allow-origin') || '';
    const status = res.status;

    if (!res.ok) {
      try { await res.body?.cancel(); } catch {}
      return {
        ok: false,
        status,
        finalUrl,
        contentType: ct,
        icyName,
        icyBr,
        acao,
        ms: Date.now() - started,
        reason: `http_${status}`,
      };
    }

    const hls = isHlsUrl(finalUrl, ct);
    const buf = await readUpTo(res, hls ? MAX_M3U8_BYTES : MAX_AUDIO_BYTES);

    if (hls || buf.subarray(0, 7).toString('utf8').startsWith('#EXTM3U')) {
      const text = buf.toString('utf8');
      const isPlaylist = text.trimStart().startsWith('#EXTM3U');
      let hlsCheck = null;
      if (isPlaylist && followHls) {
        const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
        if (lines.length > 0) {
          let nextUrl = lines[0];
          try { nextUrl = new URL(lines[0], finalUrl).href; } catch {}
          if (nextUrl.toLowerCase().includes('.m3u8')) {
            const sub = await probeOnce(nextUrl, false);
            hlsCheck = { kind: 'variant', nextUrl, ok: sub.ok, status: sub.status, reason: sub.reason, bytes: sub.bytes, magic: sub.magic, contentType: sub.contentType };
          } else {
            const seg = await probeSegment(nextUrl);
            hlsCheck = { kind: 'segment', nextUrl, ok: seg.ok, status: seg.status, bytes: seg.bytes, contentType: seg.contentType, reason: seg.reason };
          }
        }
      }
      const isVideoMaster = /RESOLUTION=\d+x\d+/i.test(text);
      return {
        ok: isPlaylist && (!hlsCheck || hlsCheck.ok),
        kind: isVideoMaster ? 'hls-video-or-av' : 'hls',
        status,
        finalUrl,
        contentType: ct,
        icyName,
        icyBr,
        acao,
        bytes: buf.length,
        isPlaylist,
        hasAudioCodec: /mp4a|aac|mp3/i.test(text),
        hasVideoResolution: isVideoMaster,
        hlsCheck,
        ms: Date.now() - started,
        reason: isPlaylist ? (hlsCheck ? (hlsCheck.ok ? 'hls_ok' : `hls_child_${hlsCheck.reason}`) : 'hls_manifest') : 'not_m3u8',
      };
    }

    const headText = buf.subarray(0, 200).toString('utf8').toLowerCase();
    const looksHtml = headText.includes('<html') || headText.includes('<!doctype') || ct.toLowerCase().includes('text/html');
    const magic = sniffAudioMagic(buf);
    const audioOk = !looksHtml && (isAudioContentType(ct) || Boolean(magic)) && buf.length >= 256;

    return {
      ok: audioOk,
      kind: 'progressive',
      status,
      finalUrl,
      contentType: ct,
      icyName,
      icyBr,
      acao,
      bytes: buf.length,
      magic,
      looksHtml,
      ms: Date.now() - started,
      reason: audioOk ? 'audio_ok' : (looksHtml ? 'html_response' : 'no_audio_evidence'),
    };
  } catch (err) {
    return {
      ok: false,
      ms: Date.now() - started,
      reason: err?.name === 'AbortError' ? 'timeout' : (err?.cause?.code || err?.message || 'fetch_error'),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeSegment(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': 'RadioCast-Audit/1.0', Range: 'bytes=0-8191' },
      signal: ctrl.signal,
    });
    const ct = res.headers.get('content-type') || '';
    if (!res.ok) {
      try { await res.body?.cancel(); } catch {}
      return { ok: false, status: res.status, contentType: ct, bytes: 0, reason: `http_${res.status}` };
    }
    const buf = await readUpTo(res, 8192);
    return { ok: buf.length >= 256, status: res.status, contentType: ct, bytes: buf.length, reason: buf.length >= 256 ? 'seg_ok' : 'seg_small' };
  } catch (err) {
    return { ok: false, status: 0, bytes: 0, reason: err?.name === 'AbortError' ? 'timeout' : (err?.cause?.code || err?.message || 'seg_error') };
  } finally {
    clearTimeout(timer);
  }
}

function collectUrls() {
  const set = new Set();
  const add = (u) => {
    if (!u || typeof u !== 'string') return;
    const clean = u.trim();
    if (!clean || BLOCKED_RE.test(clean)) return;
    if (SESSION_PARAM_RE.test(clean)) return;
    if (!cache[clean]) set.add(clean);
  };

  if (phase === 'priority') {
    // 1. All 9 manual review stations & alternatives
    for (const s of v3.stations.filter(x => x.status === 'Kimlik veya URL kontrolü')) {
      add(s.original?.url);
      for (const a of s.alternatives || []) add(a.url);
    }
    // 2. All 79 Alternatifte ses: original + review.playUrl + review.fallbackUrls
    for (const s of v3.stations.filter(x => x.status === 'Alternatifte ses')) {
      add(s.original?.url);
      add(s.review?.playUrl);
      for (const f of s.review?.fallbackUrls || []) add(f);
    }
    // 3. All review.fallbackUrls across catalog
    for (const s of v3.stations) {
      for (const f of s.review?.fallbackUrls || []) add(f);
    }
    // 4. Mio Radio clean alternative
    const mio = v3.stations.find(x => x.stationuuid === '501a9eb4-023c-4fc2-befa-baa1e358b971');
    if (mio) for (const a of mio.alternatives || []) add(a.url);
  } else if (phase === 'unresolved') {
    // Low-load recheck of Ses doğrulanamadı stations: original + up to 1 clean HTTPS or untested alt
    for (const s of v3.stations.filter(x => x.status === 'Ses doğrulanamadı')) {
      add(s.original?.url);
      const fbRaw = s.originalFallback || '';
      for (const f of fbRaw.split(/;(?=https?:\/\/)/i).map(x => x.trim()).filter(Boolean)) {
        add(f);
      }
      const httpsAlts = (s.alternatives || []).filter(a =>
        a.url &&
        a.url.startsWith('https://') &&
        !SESSION_PARAM_RE.test(a.url) &&
        !BLOCKED_RE.test(a.url) &&
        (a.result === 'Ölçülmedi' || a.result === 'Test ağı engeli' || a.audioDetected)
      );
      if (httpsAlts.length > 0) add(httpsAlts[0].url);
    }
  } else if (phase === 'unresolved-alts') {
    // Second pass: for stations still failing after 'unresolved', try remaining untested/timeout HTTP/HTTPS alts (max 2 per station)
    for (const s of v3.stations.filter(x => x.status === 'Ses doğrulanamadı')) {
      const origRes = cache[s.original?.url?.trim()];
      if (origRes?.ok) continue;
      const alts = (s.alternatives || []).filter(a =>
        a.url &&
        !SESSION_PARAM_RE.test(a.url) &&
        !BLOCKED_RE.test(a.url) &&
        !a.url.includes('/;?') &&
        (a.result === 'Ölçülmedi' || a.result === 'Test ağı engeli' || a.result === 'Zaman aşımı' || a.audioDetected)
      );
      let added = 0;
      for (const a of alts) {
        if (!cache[a.url.trim()] && added < 2) {
          add(a.url);
          added++;
        }
      }
    }
  }

  return Array.from(set);
}

const queue = collectUrls();
console.log(`[v3-probe:${phase}] Queued ${queue.length} unique URLs (cached: ${Object.keys(cache).length})`);

let idx = 0;
let done = 0;
let okCount = 0;

async function worker() {
  while (true) {
    const i = idx++;
    if (i >= queue.length) break;
    const url = queue[i];
    const result = await probeOnce(url);
    result.probedAt = new Date().toISOString();
    cache[url] = result;
    done++;
    if (result.ok) okCount++;
    if (done % 25 === 0 || done === queue.length) {
      fs.writeFileSync(OUT_PATH, JSON.stringify(cache, null, 2));
      console.log(`[v3-probe:${phase}] ${done}/${queue.length} (ok: ${okCount})`);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
fs.writeFileSync(OUT_PATH, JSON.stringify(cache, null, 2));
console.log(`[v3-probe:${phase}] DONE. Total cached: ${Object.keys(cache).length}, OK this run: ${okCount}/${queue.length}`);

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  detectStreamTransport,
  unwrapProxyTargetUrl,
  getSmartCandidatesForStation,
  computeReconnectDelayMs,
  RECONNECT_BASE_DELAYS_SEC,
} from '../src/services/smartStreamSelector';
import { computeDesktopPopoverPosition } from '../src/components/CountryPicker';
import { matchesCategory } from '../src/constants/categories';
import {
  matchesPodcastCategory,
  sanitizeEpisodeTimestamp,
  mapRawCategoryToTurkishId,
} from '../src/utils/podcastCategories';
import {
  computeStableEpisodeKey,
  upsertEpisodesForShow,
  searchIndexedEpisodes,
} from '../src/server/podcasts/episodeIndexService';
import {
  parseHashState,
  normalizeSearchType,
  buildSearchHash,
} from '../src/utils/urlState';
import type { RadioStation } from '../src/types';

const makeStation = (overrides: Partial<RadioStation>): RadioStation => ({
  stationuuid: overrides.stationuuid || `v2-${Math.random().toString(36).slice(2)}`,
  name: overrides.name || 'Test Radio',
  url: overrides.url || 'https://stream.example.com/live.mp3',
  url_resolved: overrides.url_resolved || 'https://stream.example.com/live.mp3',
  homepage: '',
  favicon: '',
  tags: overrides.tags || '',
  country: overrides.country || 'Turkey',
  countrycode: overrides.countrycode || 'TR',
  state: overrides.state || '',
  votes: overrides.votes ?? 0,
  codec: overrides.codec || 'MP3',
  bitrate: overrides.bitrate ?? 128,
  ...overrides,
});

// 1. Typed stream transport & proxy unwrap
test('detectStreamTransport and unwrapProxyTargetUrl classify HLS vs progressive accurately', () => {
  assert.equal(detectStreamTransport('https://cdn.example.com/radio/playlist.m3u8'), 'hls');
  assert.equal(detectStreamTransport('https://cdn.example.com/radio/live.aac'), 'progressive');
  assert.equal(detectStreamTransport('https://cdn.example.com/radio/live.mp3?token=abc'), 'progressive');

  const proxiedHls = '/api/radio/proxy?url=' + encodeURIComponent('https://cdn.example.com/master.m3u8?auth=1');
  assert.equal(unwrapProxyTargetUrl(proxiedHls), 'https://cdn.example.com/master.m3u8?auth=1');
  assert.equal(detectStreamTransport(proxiedHls), 'hls');

  const proxiedMp3 = '/api/radio/proxy?url=' + encodeURIComponent('https://cdn.example.com/stream.mp3');
  assert.equal(unwrapProxyTargetUrl(proxiedMp3), 'https://cdn.example.com/stream.mp3');
  assert.equal(detectStreamTransport(proxiedMp3), 'progressive');
});

// 2. Progressive fallback must NEVER inherit station.hls=true & zero corsproxy.io
test('getSmartCandidatesForStation never leaks HLS flag to progressive fallbacks or uses corsproxy.io', () => {
  const station = makeStation({
    stationuuid: 'hls-mix-test',
    name: 'HLS Mix Test',
    hls: 1,
    url: 'https://cdn.example.com/live/playlist.m3u8',
    url_resolved: 'https://cdn.example.com/live/playlist.m3u8',
    fallbackUrl: 'https://backup.example.com/audio.aac',
    streamUrl: 'https://backup.example.com/stream.mp3',
  });

  const candidates = getSmartCandidatesForStation(station);
  assert.ok(candidates.length >= 3);

  for (const cand of candidates) {
    assert.equal(cand.url.includes('corsproxy.io'), false, `Unexpected corsproxy.io in ${cand.url}`);
  }

  const hlsCand = candidates.find((c) => c.url.includes('playlist.m3u8'));
  const aacCand = candidates.find((c) => c.url.includes('audio.aac'));
  const mp3Cand = candidates.find((c) => c.url.includes('stream.mp3'));

  assert.equal(hlsCand?.transport, 'hls');
  assert.equal(hlsCand?.isHls, true);

  assert.equal(aacCand?.transport, 'progressive');
  assert.equal(aacCand?.isHls, false);

  assert.equal(mp3Cand?.transport, 'progressive');
  assert.equal(mp3Cand?.isHls, false);
});

// 3. Reconnect backoff jitter bounds and cap
test('computeReconnectDelayMs applies ±15% jitter and caps at last stage', () => {
  RECONNECT_BASE_DELAYS_SEC.forEach((baseSec, idx) => {
    const low = computeReconnectDelayMs(idx, 0);
    const mid = computeReconnectDelayMs(idx, 0.5);
    const high = computeReconnectDelayMs(idx, 1);

    assert.equal(low, Math.round(baseSec * 1000 * 0.85));
    assert.equal(mid, Math.round(baseSec * 1000));
    assert.equal(high, Math.round(baseSec * 1000 * 1.15));
  });

  // Beyond last index caps at 15s base
  const capped = computeReconnectDelayMs(99, 0.5);
  assert.equal(capped, 15000);
});

// 4. Desktop CountryPicker popover 4-edge clamping & flip above trigger
test('computeDesktopPopoverPosition clamps to all 4 viewport edges and flips above trigger when needed', () => {
  // Near bottom-right corner on desktop -> clamps right and flips above
  const nearBottomRight = computeDesktopPopoverPosition({
    triggerRect: { top: 680, bottom: 716, left: 1180, right: 1276, width: 96 },
    viewportWidth: 1280,
    viewportHeight: 720,
    popoverWidth: 304,
    popoverPreferredHeight: 380,
    margin: 12,
    gap: 8,
  });
  assert.ok(nearBottomRight.left + nearBottomRight.width <= 1280 - 12);
  assert.ok(nearBottomRight.left >= 12);
  assert.ok(nearBottomRight.top >= 12);
  assert.ok(nearBottomRight.top + nearBottomRight.maxHeight <= 680 - 8 + 1); // flipped above trigger

  // Narrow viewport near left edge -> clamps left edge
  const nearLeft = computeDesktopPopoverPosition({
    triggerRect: { top: 20, bottom: 56, left: 4, right: 80, width: 76 },
    viewportWidth: 360,
    viewportHeight: 640,
    popoverWidth: 304,
    popoverPreferredHeight: 380,
    margin: 12,
    gap: 8,
  });
  assert.equal(nearLeft.left, 12);
  assert.ok(nearLeft.left + nearLeft.width <= 360 - 12);
  assert.ok(nearLeft.top >= 56 + 8);
  assert.ok(nearLeft.top + nearLeft.maxHeight <= 640 - 12);
});

// 5. Foreign pop stations must NOT match turkce_pop
test('matchesCategory blocks foreign pop stations from matching turkce_pop', () => {
  const swr3 = makeStation({
    name: 'SWR3',
    country: 'Germany',
    countrycode: 'DE',
    tags: 'pop,rock,news,charts',
  });
  const bbcRadio1 = makeStation({
    name: 'BBC Radio 1',
    country: 'United Kingdom',
    countrycode: 'GB',
    tags: 'pop,top 40,uk',
  });
  const explicitTurkishPop = makeStation({
    name: 'Radyo Berlin Türk',
    country: 'Germany',
    countrycode: 'DE',
    tags: 'turkce pop,music',
  });

  assert.equal(matchesCategory(swr3, 'turkce_pop'), false);
  assert.equal(matchesCategory(bbcRadio1, 'turkce_pop'), false);
  assert.equal(matchesCategory(explicitTurkishPop, 'turkce_pop'), true);
});

// 6. Podcast English -> Turkish category mapping & future timestamp sanitization
test('matchesPodcastCategory maps English/Apple tags to Turkish and sanitizeEpisodeTimestamp rejects invalid future dates', () => {
  assert.ok(mapRawCategoryToTurkishId(['Technology', 'Science']).includes('teknoloji'));
  assert.ok(mapRawCategoryToTurkishId(['Society & Culture']).includes('felsefe'));

  assert.equal(matchesPodcastCategory(['Technology'], 'teknoloji'), true);
  assert.equal(matchesPodcastCategory(['History'], 'tarih'), true);
  assert.equal(matchesPodcastCategory(['Comedy'], 'bilim'), false);

  const now = Date.now();
  assert.equal(sanitizeEpisodeTimestamp(now - 3600_000), now - 3600_000);
  assert.equal(sanitizeEpisodeTimestamp(now + 10 * 24 * 3600_000), 0); // 10 days future rejected
  assert.equal(sanitizeEpisodeTimestamp(0), 0);
  assert.equal(sanitizeEpisodeTimestamp(NaN), 0);
  assert.equal(sanitizeEpisodeTimestamp(null), 0);
});

// 7. Episode stable key strips signed query params & episode index search handles S-400 + Turkish + filters
test('computeStableEpisodeKey strips signed URL params and searchIndexedEpisodes handles S-400, Turkish chars, and filters', () => {
  const keyA = computeStableEpisodeKey(
    'show-1',
    undefined,
    'https://media.example.com/ep1.mp3?Expires=111&Signature=aaa&token=xyz'
  );
  const keyB = computeStableEpisodeKey(
    'show-1',
    undefined,
    'https://media.example.com/ep1.mp3?Expires=222&Signature=bbb&token=zzz'
  );
  assert.equal(keyA, keyB);

  const now = Date.now();
  upsertEpisodesForShow(
    {
      id: 'v2-test-show',
      title: 'Savunma ve Teknoloji',
      author: 'Test Yayıncı',
      image: 'https://example.com/cover.jpg',
      feedUrl: 'https://example.com/v2-feed.xml',
      language: 'tr',
      categories: ['Technology'],
    },
    [
      {
        guid: 'ep-s400',
        title: 'S-400 Hava Savunma Sistemleri İncelemesi',
        description: 'Yapay zekâ ve radar teknolojisi üzerine detaylı analiz.',
        audioUrl: 'https://cdn.example.com/s400.mp3',
        durationSeconds: 1800, // 30 min (medium)
        publishedDate: new Date(now - 2 * 24 * 3600_000).toISOString(),
        pubDateMillis: now - 2 * 24 * 3600_000,
      },
      {
        guid: 'ep-old-long',
        title: 'Uzun S-400 Arşiv Bölümü',
        description: 'Eski tarihli uzun bölüm.',
        audioUrl: 'https://cdn.example.com/s400-old.mp3',
        durationSeconds: 4200, // 70 min (long)
        publishedDate: new Date(now - 200 * 24 * 3600_000).toISOString(),
        pubDateMillis: now - 200 * 24 * 3600_000,
      },
    ]
  );

  // Hyphenated & unhyphenated S-400 query
  const hitHyphen = searchIndexedEpisodes({ query: 'S-400' });
  assert.ok(hitHyphen.total >= 2);
  const hitCompact = searchIndexedEpisodes({ query: 's400' });
  assert.ok(hitCompact.total >= 2);

  // Turkish character normalization ("yapay zekâ" vs "yapay zeka")
  const hitTr = searchIndexedEpisodes({ query: 'yapay zeka' });
  assert.ok(hitTr.items.some((i) => i.title.includes('S-400 Hava Savunma')));

  // Date + duration filter narrows to the single recent medium episode
  const filtered = searchIndexedEpisodes({
    query: 'S-400',
    date: '7d',
    duration: 'medium',
  });
  assert.equal(filtered.items.some((i) => i.title.includes('S-400 Hava Savunma')), true);
  assert.equal(filtered.items.some((i) => i.title.includes('Uzun S-400 Arşiv')), false);
});

// 8. URL state supports type=episode
test('urlState normalizes and parses type=episode cleanly', () => {
  assert.equal(normalizeSearchType('episode'), 'episode');
  assert.equal(normalizeSearchType('episodes'), 'episode');
  assert.equal(normalizeSearchType('bölüm'), 'episode');
  assert.equal(normalizeSearchType('bölümler'), 'episode');

  const hash = buildSearchHash('S-400', 'episode', 'TR');
  assert.equal(hash, '#search?q=S-400&type=episode&country=TR');

  const parsed = parseHashState(hash, 'TR');
  assert.equal(parsed.tab, 'search');
  assert.equal(parsed.query, 'S-400');
  assert.equal(parsed.type, 'episode');
  assert.equal(parsed.country, 'TR');
});

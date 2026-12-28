import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeTurkishText,
  compactTurkishText,
  turkishIncludes,
  turkishMatchScore,
  calculateRelevanceScore,
} from '../src/utils/turkishSearch';
import {
  parseHashState,
  buildSearchHash,
  buildHashUrl,
} from '../src/utils/urlState';
import {
  normalizeDurationSeconds,
  formatTimeMMSS,
  formatDurationLabel,
  computePodcastProgress,
  formatVerifiedDate,
  isGenericPlaceholderDescription,
  cleanStationMeta,
} from '../src/utils/formatters';
import {
  getLocalSearchMatches,
  deduplicateSearchRadios,
  scoreRadioStation,
} from '../src/services/searchService';
import type { RadioStation } from '../src/types';

const makeStation = (overrides: Partial<RadioStation>): RadioStation => ({
  stationuuid: overrides.stationuuid || `id-${Math.random().toString(36).slice(2)}`,
  name: overrides.name || 'Test Radio',
  url: overrides.url || 'https://example.com/stream.mp3',
  url_resolved: overrides.url_resolved || 'https://example.com/stream.mp3',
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

// 1. Turkish Normalization & Search Matrix
test('Turkish normalization handles İ/I/ı/i, ş/ğ/ü/ö/ç, punctuation and concatenated queries', () => {
  assert.equal(normalizeTurkishText('İSTANBUL'), 'istanbul');
  assert.equal(normalizeTurkishText('IŞIK'), 'isik');
  assert.equal(compactTurkishText('Power Türk'), 'powerturk');
  assert.equal(compactTurkishText('Joy Türk'), 'joyturk');

  assert.equal(turkishIncludes('Power Türk', 'PowerTurk'), true);
  assert.equal(turkishIncludes('Joy Türk', 'joyturk'), true);
  assert.equal(turkishIncludes('İstanbul FM', 'ISTANBUL'), true);
  assert.equal(turkishIncludes('Evrim Ağacı ile Bilime Dair Her Şey!', 'evrim agaci'), true);
  assert.equal(turkishIncludes('Kafa Radyo', 'zzqq998877'), false);
  assert.equal(turkishIncludes('Kafa Radyo', '   '), false);
});

// 2. Exact match strictly outranks popularity (votes)
test('Exact match outranks higher-vote substring match', () => {
  const kralExact = makeStation({ name: 'Kral FM', votes: 10 });
  const kralHigherVoteOther = makeStation({ name: 'Süper Kral FM Plus', votes: 50000 });
  assert.ok(
    scoreRadioStation(kralExact, 'Kral FM') > scoreRadioStation(kralHigherVoteOther, 'Kral FM')
  );
  assert.equal(turkishMatchScore('Kafa Radyo', 'kafa radyo'), 1000);
  assert.ok(calculateRelevanceScore('Kafa Radyo', '', '', '', 'kafa radyo') >
    calculateRelevanceScore('Kafa Radyo Özel Podcast', '', '', '', 'kafa radyo'));
});

// 3. Bug P0 #1 & #2: Strict country scoping — zero TR leak into DE, SWR3 visible in suggestions & matches
test('Country-scoped search never leaks TR stations into DE and surfaces SWR3 exactly', () => {
  const deStations: RadioStation[] = [
    makeStation({ stationuuid: 'de-swr3', name: 'SWR3', country: 'Germany', countrycode: 'DE', state: 'Baden-Baden', tags: 'pop,news' }),
    makeStation({ stationuuid: 'de-bayern', name: 'Bayern 3', country: 'Germany', countrycode: 'DE', state: 'Munich', tags: 'pop' }),
  ];

  // Searching "kral" under DE must return 0 radios (never TR Kral FM / Kral Pop!)
  const kralInDe = getLocalSearchMatches({
    query: 'kral',
    countryCode: 'DE',
    activeCountryStations: deStations,
    scope: 'radio',
  });
  assert.equal(kralInDe.radios.length, 0);

  // Searching "SWR3" under DE MUST find SWR3 instantly in suggestions
  const swr3InDe = getLocalSearchMatches({
    query: 'SWR3',
    countryCode: 'DE',
    activeCountryStations: deStations,
    scope: 'radio',
  });
  assert.equal(swr3InDe.radios.length, 1);
  assert.equal(swr3InDe.radios[0].name, 'SWR3');
  assert.equal(swr3InDe.preferRadiosFirst, true);
});

// 4. Bug P1 #7: Exact Kafa Radyo radio match outranks podcast match
test('Exact Kafa Radyo radio match sets preferRadiosFirst=true', () => {
  const res = getLocalSearchMatches({
    query: 'Kafa Radyo',
    countryCode: 'TR',
    scope: 'all',
  });
  assert.ok(res.radios.length > 0);
  assert.equal(res.radios[0].name.toLowerCase(), 'kafa radyo');
  assert.equal(res.preferRadiosFirst, true);
});

// 5. Deduplication preserves regional & brand variants
test('deduplicateSearchRadios keeps distinct brands and regional variants', () => {
  const list = [
    makeStation({ name: 'Kral FM', countrycode: 'TR', state: 'Istanbul' }),
    makeStation({ name: 'Kral FM', countrycode: 'TR', state: 'Istanbul' }),
    makeStation({ name: 'Kral Pop', countrycode: 'TR', state: 'Istanbul' }),
    makeStation({ name: 'NTV Radyo', countrycode: 'TR', state: 'Istanbul' }),
    makeStation({ name: 'NTV Radyo', countrycode: 'TR', state: 'Ankara' }),
  ];
  const deduped = deduplicateSearchRadios(list);
  assert.equal(deduped.length, 4);
});

// 6. Bug P0 #5: Episode duration & resume math (463s = 7:43, at 33s = 7%, 7:10 remaining)
test('Podcast duration normalization and progress match exact 463s / 33s scenario', () => {
  assert.equal(normalizeDurationSeconds('07:43'), 463);
  assert.equal(normalizeDurationSeconds('01:02:03'), 3723);
  assert.equal(normalizeDurationSeconds(463), 463);
  assert.equal(normalizeDurationSeconds(463000, { isMilliseconds: true }), 463);
  assert.equal(normalizeDurationSeconds(''), 0);
  assert.equal(normalizeDurationSeconds(undefined), 0);

  const prog = computePodcastProgress({
    savedSeconds: 33,
    mediaDurationSeconds: 463,
    episodeDurationSeconds: 1800, // stale wrong RSS/default value must NOT win!
  });
  assert.equal(prog.durationSeconds, 463);
  assert.equal(formatTimeMMSS(prog.savedSeconds), '0:33');
  assert.equal(formatTimeMMSS(prog.durationSeconds), '7:43');
  assert.equal(prog.pct, 7);
  assert.equal(formatTimeMMSS(prog.remainingSeconds), '7:10');
  assert.equal(prog.isCompleted, false);
  assert.equal(prog.hasProgress, true);

  // Short clips must show seconds, never "0 dk"
  assert.equal(formatDurationLabel(45), '45 sn');
  assert.equal(formatDurationLabel(0), '');

  // Invalid duration must skip percentage
  const invalid = computePodcastProgress({ savedSeconds: 33, mediaDurationSeconds: 0, episodeDurationSeconds: 0 });
  assert.equal(invalid.pct, null);
  assert.equal(invalid.isValidDuration, false);
});

// 7. Bug P0 #4: Date & placeholder description honesty
test('Date formatter returns empty string for invalid dates and flags generic descriptions', () => {
  assert.equal(formatVerifiedDate(0), '');
  assert.equal(formatVerifiedDate(null), '');
  assert.equal(formatVerifiedDate(undefined), '');
  assert.equal(isGenericPlaceholderDescription('Evrim Ağacı tarafından hazırlanan Astronomy podcast serisi.'), true);
  assert.equal(isGenericPlaceholderDescription('Podbee - Music serisi.'), true);
  assert.equal(isGenericPlaceholderDescription('Bilim, evrim ve uzay üzerine haftalık söyleşiler.'), false);
});

// 8. Metadata cleaning strips UNKNOWN and bogus codec tags
test('cleanStationMeta removes UNKNOWN and codec labels', () => {
  const cleaned = cleanStationMeta(makeStation({ name: 'Test', state: 'UNKNOWN', tags: 'AAC,pop', country: 'Turkey', countrycode: 'TR' }));
  assert.equal(cleaned.city, '');
  assert.equal(cleaned.genre, '');
  assert.equal(cleaned.metaLine, 'Turkey');

  const cleanedValid = cleanStationMeta(makeStation({ name: 'Kafa Radyo', state: 'İstanbul', mainCategory: 'Sohbet', countrycode: 'TR' }));
  assert.equal(cleanedValid.city, 'İstanbul');
  assert.equal(cleanedValid.genre, 'Sohbet');
  assert.equal(cleanedValid.metaLine, 'İstanbul · Sohbet');
});

// 9. Bug P1 #6: URL hash sync for q, type, country, and clearing query
test('URL hash parser and serializer keep tab, query, type, and country synced', () => {
  const hash = buildSearchHash('SWR3', 'radio', 'DE');
  assert.equal(hash, '#search?q=SWR3&type=radio&country=DE');

  const parsed = parseHashState(hash, 'TR');
  assert.equal(parsed.tab, 'search');
  assert.equal(parsed.query, 'SWR3');
  assert.equal(parsed.type, 'radio');
  assert.equal(parsed.country, 'DE');
  assert.equal(parsed.explicitCountry, true);

  // Clearing query MUST remove q= from URL
  const cleared = buildSearchHash('', 'radio', 'DE');
  assert.equal(cleared, '#search?type=radio&country=DE');
  const parsedCleared = parseHashState(cleared, 'TR');
  assert.equal(parsedCleared.query, '');
  assert.equal(parsedCleared.type, 'radio');
  assert.equal(parsedCleared.country, 'DE');

  // Podcast detail URL parsing
  const pod = parseHashState('#podcasts/1477467491', 'TR');
  assert.equal(pod.tab, 'podcasts');
  assert.equal(pod.podcastId, '1477467491');

  // Country path URL parsing
  const countryUrl = buildHashUrl({ tab: 'countries', country: 'DE' });
  assert.equal(countryUrl, '#countries/DE');
  const parsedCountry = parseHashState(countryUrl, 'TR');
  assert.equal(parsedCountry.tab, 'countries');
  assert.equal(parsedCountry.country, 'DE');
});

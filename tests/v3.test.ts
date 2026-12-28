import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  getSmartCandidatesForStation,
  isBlockedStreamUrl,
  splitFallbackUrls,
} from '../src/services/smartStreamSelector';
import type { RadioStation } from '../src/types';

const allStations = JSON.parse(
  fs.readFileSync('src/data/allTurkishStations.json', 'utf8')
) as RadioStation[];
const backupStations = JSON.parse(
  fs.readFileSync('backups/pre-v3-catalog/allTurkishStations.json', 'utf8')
) as RadioStation[];
const excelStations = JSON.parse(
  fs.readFileSync('src/data/excelVerifiedStations.json', 'utf8')
) as RadioStation[];
const diffReport = JSON.parse(
  fs.readFileSync('reports/v3-catalog-diff.json', 'utf8')
);

test('V3 catalog preserves exact 620 unique stationuuids with zero deletions', () => {
  assert.equal(allStations.length, 620);
  const currentIds = new Set(allStations.map((s) => s.stationuuid));
  const backupIds = new Set(backupStations.map((s) => s.stationuuid));
  assert.equal(currentIds.size, 620);
  assert.equal(backupIds.size, 620);
  for (const id of backupIds) {
    assert.ok(currentIds.has(id), `Missing stationuuid after V3 update: ${id}`);
  }
  assert.equal(diffReport.conflictsCount, 0);
});

test('V3 catalog and runtime guard block chat_sound.mp3 without deleting stations', () => {
  assert.equal(isBlockedStreamUrl('https://embed.tawk.to/_s/v4/assets/audio/chat_sound.mp3'), true);
  assert.equal(isBlockedStreamUrl('/api/radio/proxy?url=https%3A%2F%2Fembed.tawk.to%2F_s%2Fv4%2Fassets%2Faudio%2Fchat_sound.mp3'), true);
  assert.equal(isBlockedStreamUrl('https://stream.netradyom.com/radio/8010/radio.mp3'), false);

  for (const list of [allStations, excelStations]) {
    for (const s of list) {
      const urls = [s.playUrl, s.streamUrl, s.url, s.url_resolved, s.fallbackUrl, ...(s.fallbackUrls || [])];
      for (const u of urls) {
        if (u) {
          assert.equal(/chat_sound\.mp3|embed\.tawk\.to/i.test(u), false, `Blocked URL leaked in ${s.name}: ${u}`);
        }
      }
    }
  }

  const megaAsk = allStations.find((s) => s.stationuuid === 'dc8dcd60-8c02-49ab-b2bc-47a4599ae624');
  const ender = allStations.find((s) => s.stationuuid === '6399eac6-3a5c-4ce0-9f66-d50762f1543f');
  assert.ok(megaAsk, 'Mega Ask FM must remain in catalog');
  assert.ok(ender, 'Radyo Ender must remain in catalog');
  assert.equal(megaAsk.playUrl, '');
  assert.equal(ender.playUrl, '');
});

test('splitFallbackUrls preserves /;stream.mp3 and splits on ;http(s)://', () => {
  assert.deepEqual(
    splitFallbackUrls('http://example.com:8000/;stream.mp3'),
    ['http://example.com:8000/;stream.mp3']
  );
  assert.deepEqual(
    splitFallbackUrls('http://a.example.com/1?/;stream.mp3;https://b.example.com/2'),
    ['http://a.example.com/1?/;stream.mp3', 'https://b.example.com/2']
  );
});

test('getSmartCandidatesForStation orders primary -> backup1 -> backup2 failover deterministically', () => {
  const station: RadioStation = {
    stationuuid: 'test-failover-uuid',
    name: 'Failover Test',
    url: 'https://primary.example.com/live.m3u8',
    url_resolved: 'https://primary.example.com/live.m3u8',
    playUrl: 'https://primary.example.com/live.m3u8',
    streamUrl: 'https://primary.example.com/live.m3u8',
    fallbackUrl: 'https://backup1.example.com/live.mp3',
    fallbackUrls: ['https://backup1.example.com/live.mp3', 'https://backup2.example.com/live.aac'],
    homepage: '',
    favicon: '',
    tags: '',
    country: 'Turkey',
    countrycode: 'TR',
    votes: 100,
    codec: 'HLS',
    bitrate: 128,
  };

  const cands = getSmartCandidatesForStation(station, {
    canPlayMp3: true,
    canPlayAac: true,
    canPlayHlsNative: false,
    canPlayHlsMse: true,
    isHttpsOrigin: true,
    isSafari: false,
    isIos: false,
  });

  const directUrls = cands.filter((c) => c.source !== 'proxy').map((c) => c.url);
  assert.deepEqual(directUrls, [
    'https://primary.example.com/live.m3u8',
    'https://backup1.example.com/live.mp3',
    'https://backup2.example.com/live.aac',
  ]);
  assert.equal(cands[0].transport, 'hls');
  assert.equal(cands[1].transport, 'progressive');
  assert.equal(cands[2].transport, 'progressive');
});

test('newly promoted V3 URLs contain no temporary session tokens and fix hygiene cases', () => {
  const sessionRe = /(listeningSessionID=|downloadSessionID=|listenerid=|rj-tok=|zt=|nocache=)/i;
  for (const ch of diffReport.primaryChanges) {
    assert.equal(sessionRe.test(ch.newPrimary), false, `Session token in newPrimary for ${ch.name}: ${ch.newPrimary}`);
    for (const fb of ch.newFallbacks || []) {
      assert.equal(sessionRe.test(fb), false, `Session token in fallback for ${ch.name}: ${fb}`);
    }
  }
  const ostim = allStations.find((s) => s.stationuuid === '6555e142-e9f5-4f1e-be0a-fef1eb908478');
  assert.equal(ostim?.playUrl, 'https://stream.netradyom.com/radio/8010/radio.mp3');

  const mio = allStations.find((s) => s.stationuuid === '501a9eb4-023c-4fc2-befa-baa1e358b971');
  assert.equal(mio?.playUrl, 'https://s2.myradiostream.com:13662/;');
});

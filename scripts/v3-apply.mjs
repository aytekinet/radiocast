import fs from 'node:fs';

const BACKUP_ALL = 'backups/pre-v3-catalog/allTurkishStations.json';
const OUT_ALL = 'src/data/allTurkishStations.json';
const BACKUP_EXCEL = 'backups/pre-v3-catalog/excelVerifiedStations.json';
const OUT_EXCEL = 'src/data/excelVerifiedStations.json';
const V3_PATH = 'public/assets/aistudio/RadioCast-V3-Yayinlar_c5afe790.json';
const PROBE_PATH = 'reports/v3-probe-results.json';
const DIFF_JSON_PATH = 'reports/v3-catalog-diff.json';
const REPORT_MD_PATH = 'reports/v3-catalog-report.md';

const BLOCKED_RE = /chat_sound\.mp3|embed\.tawk\.to/i;
const SESSION_PARAM_RE = /(listeningSessionID=|downloadSessionID=|listenerid=|rj-tok=|zt=|nocache=)/i;
const PLAYLIST_FILE_RE = /\.(pls|asx|ram|xspf)(\?|$)/i;

// Known manual review / identity holds that MUST NOT be auto-replaced with unverified/wrong channels
const MANUAL_HOLD_UUIDS = new Set([
  '1bcee7d4-7c70-4f26-b56d-e2f9095d0e3e', // TRT Diyanet Çocuk (TV 720p stream)
  '800b985f-aed5-4ab6-adb9-854f774af2c3', // Cantürk Radyo (CNN Türk path + session params)
  'a2d61d9a-9ddd-4838-8d4a-ed950c48d861', // Göl Radyo (Süper FM path, 403)
  'ff876840-a4d3-49a6-ab6e-b879a22bd88c', // Vokal Tr (Doksanlar path, 501)
  '90e5e9cb-7670-41cd-866a-1a60790a6d16', // FULL FM (Power Dance path)
]);

const CHAT_SOUND_UUIDS = new Set([
  'dc8dcd60-8c02-49ab-b2bc-47a4599ae624', // Mega Ask FM
  '6399eac6-3a5c-4ce0-9f66-d50762f1543f', // Radyo Ender
]);

// Explicit hygiene upgrades verified with real HTTP + ICY/HLS evidence
const EXPLICIT_PRIMARY_FIXES = new Map([
  ['6555e142-e9f5-4f1e-be0a-fef1eb908478', {
    newUrl: 'https://stream.netradyom.com/radio/8010/radio.mp3',
    reason: 'URL sonundaki %22 temizlendi; ICY doğrulandı (Ostim Radyo, 128kbps AAC+)',
  }],
  ['86f7abc5-a65e-43ac-817f-e3b87f734fa1', {
    newUrl: 'https://stream.radyotvonline.net/hls/play/radyoland_tezene.m3u8',
    reason: '2021 süreli/bozuk HTTP token bağlantısı resmi Radyoland HTTPS HLS ile değiştirildi',
  }],
  ['501a9eb4-023c-4fc2-befa-baa1e358b971', {
    newUrl: 'https://s2.myradiostream.com:13662/;',
    reason: 'nocache oturum parametreli URL temizlendi; ICY doğrulandı (Mio Radio - It\'s Your Radio!, 192kbps MP3)',
  }],
]);

// Hold backs discovered by ICY-name mismatch check during our audit
const IDENTITY_MISMATCH_BLOCK = [
  {
    stationuuid: '6399eac6-3a5c-4ce0-9f66-d50762f1543f',
    name: 'Radyo Ender',
    candidate: 'https://sonicpanel.radiotvhosting.com:7022/stream',
    icyName: 'Dersim FM',
    note: 'Kaynak siteden gelen alternatif Dersim FM yayınlıyor; otomatik değiştirilmedi.',
  },
];

function splitFallback(raw) {
  if (!raw || typeof raw !== 'string') return [];
  return raw.split(/;(?=https?:\/\/)/i).map(s => s.trim()).filter(Boolean);
}

function decodeMojibake(s) {
  if (!s || typeof s !== 'string') return '';
  if (!/[ÃÄÅÐ]/.test(s)) return s;
  try {
    return Buffer.from(s, 'latin1').toString('utf8');
  } catch {
    return s;
  }
}

function normStr(s) {
  return decodeMojibake(s || '')
    .toLowerCase()
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/i̇/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]/g, '');
}

function isCleanCandidate(url) {
  if (!url || typeof url !== 'string') return false;
  const u = url.trim();
  if (!/^https?:\/\//i.test(u)) return false;
  if (BLOCKED_RE.test(u)) return false;
  if (SESSION_PARAM_RE.test(u)) return false;
  if (PLAYLIST_FILE_RE.test(u)) return false;
  if (u.endsWith('%22')) return false;
  return true;
}

function isSuspiciousIcyMismatch(stationName, icyName) {
  if (!icyName || typeof icyName !== 'string') return false;
  const decoded = decodeMojibake(icyName).trim();
  if (!decoded) return false;
  const nIcy = normStr(decoded);
  const nName = normStr(stationName);
  if (!nName || !nIcy) return false;
  // Direct substring match either way
  if (nIcy.includes(nName) || nName.includes(nIcy)) return false;
  // Explicit known mismatch catches BEFORE any generic label skip
  if (/avrupamuzik|dersimfm|cnnturk|superfm|powerdance/.test(nIcy) && !/avrupa|dersim|cnnturk|super|powerdance/.test(nName)) {
    return true;
  }
  if (nIcy === 'askfm' && !nName.includes('ask')) {
    return true;
  }
  // Only exact generic provider labels are skipped
  if (/^(autodjstream|autodj|stream|shoutcast|icecast|radio|radyo|music|muzik|server|mystream|livestream)$/.test(nIcy)) {
    return false;
  }
  // Shared significant token (len >= 4)
  const nameWords = decodeMojibake(stationName)
    .toLowerCase()
    .replace(/[çğışöü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ş: 's', ö: 'o', ü: 'u' }[c] || c))
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 4 && !['radyo', 'radio', 'turkiye', 'turkey', 'istanbul', 'ankara', 'izmir', 'fm'].includes(w));
  if (nameWords.some(w => nIcy.includes(w))) return false;
  // If ICY looks like a totally different station name (not a slogan/url/empty), flag it
  if (nIcy.length >= 6 && /(radyo|radio|fm|muzik|turk)/.test(nIcy)) {
    return true;
  }
  return false;
}

function updateCodecAndFlags(station, url, probeRes) {
  const lower = (url || '').toLowerCase().split('?')[0];
  if (lower.endsWith('.m3u8')) {
    station.codec = 'HLS';
    station.hls = true;
  } else if (probeRes?.contentType?.includes('aac') || lower.includes('.aac')) {
    station.codec = 'AAC';
    station.hls = false;
  } else if (probeRes?.contentType?.includes('mpeg') || lower.includes('.mp3')) {
    station.codec = 'MP3';
    station.hls = false;
  }
  station.isHttps = url.toLowerCase().startsWith('https://');
  station.requiresProxy = false;
}

const v3 = JSON.parse(fs.readFileSync(V3_PATH, 'utf8'));
const probe = JSON.parse(fs.readFileSync(PROBE_PATH, 'utf8'));
const all = JSON.parse(fs.readFileSync(BACKUP_ALL, 'utf8'));
const excel = JSON.parse(fs.readFileSync(BACKUP_EXCEL, 'utf8'));

const v3ByUuid = new Map(v3.stations.map(s => [s.stationuuid, s]));

const conflicts = [];
const primaryChanges = [];
const backupUpdates = [];
const chatSoundBlocked = [];
const identityHolds = [...IDENTITY_MISMATCH_BLOCK];
const manualReviewSummary = [];
const unresolvedStations = [];
const verifiedWorkingCount = { primaryHere: 0, primaryV3Only: 0, promotedAlt: 0, unresolved: 0 };

const updatedAll = all.map((station) => {
  const copy = { ...station };
  const uuid = copy.stationuuid;
  const v3s = v3ByUuid.get(uuid);
  if (!v3s) return copy;

  const oldPrimary = (copy.url_resolved || copy.playUrl || copy.streamUrl || copy.url || '').trim();
  const oldFallbacks = splitFallback(copy.fallbackUrl);

  // Conflict check strictly against V3 original
  const v3OrigUrl = (v3s.original?.url || '').trim();
  const v3OrigFbs = splitFallback(v3s.originalFallback);
  if ((v3OrigUrl && oldPrimary !== v3OrigUrl) || JSON.stringify(oldFallbacks) !== JSON.stringify(v3OrigFbs)) {
    conflicts.push({ stationuuid: uuid, name: copy.name, oldPrimary, v3OrigUrl, oldFallbacks, v3OrigFbs });
    return copy; // NEVER overwrite on conflict
  }

  // 1. chat_sound.mp3 safety neutralization (DO NOT DELETE station!)
  if (CHAT_SOUND_UUIDS.has(uuid) || BLOCKED_RE.test(oldPrimary)) {
    copy.playUrl = '';
    copy.streamUrl = '';
    copy.url = '';
    copy.url_resolved = '';
    copy.fallbackUrl = null;
    copy.fallbackUrls = [];
    copy.lastCheckOk = false;
    chatSoundBlocked.push({ stationuuid: uuid, name: copy.name, removedUrl: oldPrimary });
    unresolvedStations.push({ stationuuid: uuid, name: copy.name, status: v3s.status, reason: 'chat_sound_blocked_no_verified_official_stream', oldPrimary: '' });
    verifiedWorkingCount.unresolved++;
    return copy;
  }

  // 2. Manual hold stations (TV stream / path mismatch) — preserve station, record honestly
  if (MANUAL_HOLD_UUIDS.has(uuid)) {
    manualReviewSummary.push({
      stationuuid: uuid,
      name: copy.name,
      notes: v3s.notes,
      currentUrl: oldPrimary,
      probeResult: probe[oldPrimary]?.reason || (SESSION_PARAM_RE.test(oldPrimary) ? 'skipped_session_params' : 'not_probed'),
      action: 'held_for_manual_official_source_verification',
    });
    if (SESSION_PARAM_RE.test(oldPrimary)) {
      // Strip temporary session params from stored URL? Don't confirm as valid radio; leave clearly flagged in report
      unresolvedStations.push({ stationuuid: uuid, name: copy.name, status: v3s.status, reason: v3s.notes.join(', '), oldPrimary });
    } else {
      unresolvedStations.push({ stationuuid: uuid, name: copy.name, status: v3s.status, reason: v3s.notes.join(', '), oldPrimary });
    }
    verifiedWorkingCount.unresolved++;
    return copy;
  }

  // Helper: collect verified working clean alternatives for this station (excluding primary)
  const buildVerifiedBackups = (activePrimary) => {
    const candidates = [];
    const seen = new Set([activePrimary]);

    const tryAdd = (rawUrl, source, probeInfo, v3Audio) => {
      if (!isCleanCandidate(rawUrl)) return;
      const u = rawUrl.trim();
      if (seen.has(u)) return;
      if (probeInfo?.hasVideoResolution) return;
      const isOkHere = Boolean(probeInfo?.ok);
      if (!isOkHere && !v3Audio) return;
      if (isOkHere && isSuspiciousIcyMismatch(copy.name, probeInfo.icyName)) {
        identityHolds.push({
          stationuuid: uuid,
          name: copy.name,
          candidate: u,
          icyName: probeInfo.icyName,
          note: `Backup adayı ICY adı uyuşmazlığı nedeniyle atlandı (${probeInfo.icyName}).`,
        });
        return;
      }
      seen.add(u);
      candidates.push({
        url: u,
        isHttps: u.toLowerCase().startsWith('https://'),
        okHere: isOkHere,
        v3Audio: Boolean(v3Audio),
        source,
      });
    };

    // Review fallbackUrls first (only clean non-session)
    for (const u of v3s.review?.fallbackUrls || []) {
      const p = probe[u?.trim()];
      tryAdd(u, 'v3_review_fallback', p, true);
    }
    // Original fallbacks (if verified here or in V3)
    for (const u of v3OrigFbs) {
      const p = probe[u?.trim()];
      const altMatch = (v3s.alternatives || []).find(a => a.url?.trim() === u?.trim());
      tryAdd(u, 'original_fallback', p, Boolean(altMatch?.audioDetected));
    }
    // Review playUrl (if we kept the original primary!)
    if (v3s.review?.playUrl && v3s.review.playUrl.trim() !== activePrimary) {
      const u = v3s.review.playUrl.trim();
      tryAdd(u, 'v3_review_playUrl', probe[u], true);
    }
    // Other verified alternatives
    for (const a of v3s.alternatives || []) {
      const u = a.url?.trim();
      if (!u) continue;
      tryAdd(u, a.source || 'alternative', probe[u], Boolean(a.audioDetected));
    }

    // Sort: verified here first, HTTPS first, then V3 audio
    candidates.sort((a, b) => {
      if (a.okHere !== b.okHere) return a.okHere ? -1 : 1;
      if (a.isHttps !== b.isHttps) return a.isHttps ? -1 : 1;
      if (a.v3Audio !== b.v3Audio) return a.v3Audio ? -1 : 1;
      return 0;
    });

    return candidates.slice(0, 2);
  };

  // 3. Explicit hygiene upgrades (Ostim Radyo, Tezene, Mio Radio)
  const explicitFix = EXPLICIT_PRIMARY_FIXES.get(uuid);
  if (explicitFix) {
    const newUrl = explicitFix.newUrl;
    const p = probe[newUrl];
    copy.playUrl = newUrl;
    copy.streamUrl = newUrl;
    copy.url = newUrl;
    copy.url_resolved = newUrl;
    copy.lastCheckOk = true;
    updateCodecAndFlags(copy, newUrl, p);

    const backups = buildVerifiedBackups(newUrl);
    const newFbList = backups.map(b => b.url);
    copy.fallbackUrl = newFbList[0] || null;
    if (newFbList.length > 0) copy.fallbackUrls = newFbList;
    else delete copy.fallbackUrls;

    primaryChanges.push({
      stationuuid: uuid,
      name: copy.name,
      category: copy.categoryGroup || copy.mainCategory || '',
      oldPrimary,
      newPrimary: newUrl,
      oldFallbacks,
      newFallbacks: newFbList,
      evidence: explicitFix.reason,
      icyName: p?.icyName || '',
      probeKind: p?.kind || '',
    });
    manualReviewSummary.push({
      stationuuid: uuid,
      name: copy.name,
      notes: v3s.notes,
      currentUrl: newUrl,
      probeResult: p?.reason || 'ok',
      action: `updated: ${explicitFix.reason}`,
    });
    verifiedWorkingCount.promotedAlt++;
    return copy;
  }

  // 4. Evaluate primary health (our live probe takes priority when run; otherwise V3 evidence)
  const origProbe = probe[oldPrimary];
  const origWorksHere = Boolean(origProbe?.ok);
  const origWorksInV3 = v3s.status === 'Ana akışta ses' && Boolean(v3s.original?.audioDetected);

  let finalPrimary = oldPrimary;
  let promotedReason = null;

  if (origWorksHere) {
    verifiedWorkingCount.primaryHere++;
    copy.lastCheckOk = true;
  } else if (origWorksInV3 && !origProbe) {
    verifiedWorkingCount.primaryV3Only++;
  } else {
    // Primary failed in our probe (or failed in V3 and wasn't ok here)
    // Look for the best verified clean replacement (prefer HTTPS, verified here first)
    const replacementCandidates = [];
    const consider = (u, src, v3Audio) => {
      if (!isCleanCandidate(u)) return;
      const clean = u.trim();
      if (clean === oldPrimary) return;
      const p = probe[clean];
      if (p?.hasVideoResolution) return;
      const okHere = Boolean(p?.ok);
      if (!okHere) {
        // Only trust V3-verified alternative if we did NOT explicitly fail probing it ourselves
        if (p || !v3Audio) return;
      }
      if (okHere && isSuspiciousIcyMismatch(copy.name, p.icyName)) {
        identityHolds.push({
          stationuuid: uuid,
          name: copy.name,
          candidate: clean,
          icyName: p.icyName,
          note: `Ana yayın adayı ICY adı uyuşmazlığı nedeniyle atlandı (${p.icyName}).`,
        });
        return;
      }
      replacementCandidates.push({
        url: clean,
        isHttps: clean.toLowerCase().startsWith('https://'),
        okHere,
        v3Audio: Boolean(v3Audio),
        source: src,
        probe: p,
      });
    };

    if (v3s.review?.playUrl) consider(v3s.review.playUrl, 'v3_review_playUrl', true);
    for (const u of v3OrigFbs) {
      const a = (v3s.alternatives || []).find(x => x.url?.trim() === u?.trim());
      consider(u, 'original_fallback', Boolean(a?.audioDetected));
    }
    for (const a of v3s.alternatives || []) {
      consider(a.url, a.source || 'alternative', Boolean(a.audioDetected));
    }

    replacementCandidates.sort((a, b) => {
      if (a.okHere !== b.okHere) return a.okHere ? -1 : 1;
      if (a.isHttps !== b.isHttps) return a.isHttps ? -1 : 1;
      if (a.v3Audio !== b.v3Audio) return a.v3Audio ? -1 : 1;
      return 0;
    });

    if (replacementCandidates.length > 0) {
      const best = replacementCandidates[0];
      finalPrimary = best.url;
      copy.playUrl = best.url;
      copy.streamUrl = best.url;
      copy.url = best.url;
      copy.url_resolved = best.url;
      copy.lastCheckOk = true;
      updateCodecAndFlags(copy, best.url, best.probe);
      promotedReason = `Ana adres hatası (${origProbe?.reason || v3s.original?.result || 'erişilemedi'}) → doğrulanan alternatif (${best.source}${best.probe?.icyName ? `, ICY: ${best.probe.icyName}` : ''})`;
      verifiedWorkingCount.promotedAlt++;
    } else {
      verifiedWorkingCount.unresolved++;
      unresolvedStations.push({
        stationuuid: uuid,
        name: copy.name,
        status: v3s.status,
        reason: origProbe?.reason || v3s.original?.result || 'unverified',
        oldPrimary,
      });
    }
  }

  // 5. Update backups (up to 2 distinct clean verified backups)
  const verifiedBackups = buildVerifiedBackups(finalPrimary);
  let newFbList = verifiedBackups.map(b => b.url);

  // If no new verified backups were found and we didn't change primary, preserve existing clean non-token originalFallback
  if (newFbList.length === 0 && finalPrimary === oldPrimary && oldFallbacks.length > 0) {
    newFbList = oldFallbacks.filter(u => isCleanCandidate(u) && u !== finalPrimary).slice(0, 2);
  }

  const fbChanged = JSON.stringify(oldFallbacks) !== JSON.stringify(newFbList);
  copy.fallbackUrl = newFbList[0] || null;
  if (newFbList.length > 0) {
    copy.fallbackUrls = newFbList;
  } else {
    delete copy.fallbackUrls;
  }

  if (promotedReason) {
    primaryChanges.push({
      stationuuid: uuid,
      name: copy.name,
      category: copy.categoryGroup || copy.mainCategory || '',
      oldPrimary,
      newPrimary: finalPrimary,
      oldFallbacks,
      newFallbacks: newFbList,
      evidence: promotedReason,
      icyName: probe[finalPrimary]?.icyName || '',
      probeKind: probe[finalPrimary]?.kind || '',
    });
  } else if (fbChanged) {
    backupUpdates.push({
      stationuuid: uuid,
      name: copy.name,
      primaryKept: finalPrimary,
      oldFallbacks,
      newFallbacks: newFbList,
    });
  }

  return copy;
});

// Sync excelVerifiedStations.json for matching UUIDs (and known Top 20 name mismatches where excel used legacy UUID)
const updatedByUuid = new Map(updatedAll.map(s => [s.stationuuid, s]));
const updatedByNorm = new Map();
for (const s of updatedAll) {
  const k = normStr(s.name);
  if (!updatedByNorm.has(k)) updatedByNorm.set(k, s);
}

let excelSynced = 0;
const updatedExcel = excel.map((e) => {
  const match = updatedByUuid.get(e.stationuuid) || updatedByNorm.get(normStr(e.name));
  if (!match) return e;
  // Never replace with empty (blocked chat_sound) unless excel itself had chat_sound
  if (!match.playUrl && !BLOCKED_RE.test(e.url || '')) return e;
  if (match.playUrl !== e.playUrl || match.fallbackUrl !== e.fallbackUrl || JSON.stringify(match.fallbackUrls || []) !== JSON.stringify(e.fallbackUrls || [])) {
    excelSynced++;
    return {
      ...e,
      playUrl: match.playUrl,
      streamUrl: match.streamUrl,
      url: match.url,
      url_resolved: match.url_resolved,
      fallbackUrl: match.fallbackUrl,
      ...(match.fallbackUrls && match.fallbackUrls.length > 0 ? { fallbackUrls: match.fallbackUrls } : {}),
      codec: match.codec,
      hls: match.hls,
      isHttps: match.isHttps,
    };
  }
  return e;
});

// Verify strict invariants before writing
if (updatedAll.length !== 620) throw new Error(`Expected 620 stations, got ${updatedAll.length}`);
if (new Set(updatedAll.map(s => s.stationuuid)).size !== 620) throw new Error('UUID uniqueness violated!');
for (const s of updatedAll) {
  for (const field of [s.playUrl, s.streamUrl, s.url, s.url_resolved, s.fallbackUrl, ...(s.fallbackUrls || [])]) {
    if (field && BLOCKED_RE.test(field)) {
      throw new Error(`chat_sound leaked in ${s.name}: ${field}`);
    }
  }
}

fs.writeFileSync(OUT_ALL, JSON.stringify(updatedAll, null, 2) + '\n');
fs.writeFileSync(OUT_EXCEL, JSON.stringify(updatedExcel, null, 2) + '\n');

// Build structured diff JSON & concise Turkish report
const diffReport = {
  generatedAt: new Date().toISOString(),
  totalStations: updatedAll.length,
  uniqueUuids: new Set(updatedAll.map(s => s.stationuuid)).size,
  deletedStations: 0,
  conflictsCount: conflicts.length,
  conflicts,
  counts: {
    primaryChanged: primaryChanges.length,
    backupOnlyUpdated: backupUpdates.length,
    chatSoundBlocked: chatSoundBlocked.length,
    identityMismatchesHeld: identityHolds.length,
    manualReviewItems: manualReviewSummary.length,
    verifiedWorkingHere: verifiedWorkingCount.primaryHere,
    verifiedWorkingV3Only: verifiedWorkingCount.primaryV3Only,
    promotedAlternatives: verifiedWorkingCount.promotedAlt,
    stillUnresolved: unresolvedStations.length,
    excelSynced,
  },
  chatSoundBlocked,
  identityHolds,
  manualReviewSummary,
  primaryChanges,
  backupUpdates,
  unresolvedStations,
};

fs.writeFileSync(DIFF_JSON_PATH, JSON.stringify(diffReport, null, 2) + '\n');

const mdLines = [
  '# RadioCast V3 Katalog Güncelleme Raporu',
  '',
  `- Tarih: ${diffReport.generatedAt}`,
  `- Toplam istasyon / benzersiz UUID: **${diffReport.totalStations} / ${diffReport.uniqueUuids}** (silinen: **0**)`,
  `- Çakışma (conflict): **${diffReport.conflictsCount}**`,
  `- Ana yayın adresi güncellenen: **${diffReport.counts.primaryChanged}**`,
  `- Sadece yedek (fallback) listesi güncellenen: **${diffReport.counts.backupOnlyUpdated}**`,
  `- \`chat_sound.mp3\` engellenen (istasyon silinmedi): **${diffReport.counts.chatSoundBlocked}**`,
  `- ICY kimlik uyuşmazlığı nedeniyle geri tutulan: **${diffReport.counts.identityMismatchesHeld}**`,
  `- Bu ortamda ana akışı doğrulanan: **${diffReport.counts.verifiedWorkingHere}**`,
  `- V3 raporuyla doğrulanan (bu ortamda ayrıca taranmayan): **${diffReport.counts.verifiedWorkingV3Only}**`,
  `- Doğrulanmış alternatife yükseltilen: **${diffReport.counts.promotedAlternatives}**`,
  `- Hâlâ çözülemeyen / elle inceleme bekleyen: **${diffReport.counts.stillUnresolved}**`,
  `- Geri alma (rollback) yedeği: \`backups/pre-v3-catalog/\``,
  '',
  '## 9 "Kimlik veya URL kontrolü" İstasyonu',
  '',
  ...manualReviewSummary.map(m => `- **${m.name}** (\`${m.stationuuid}\`) — [${(m.notes || []).join(', ')}] → ${m.action} (\`${m.currentUrl || 'boş'}\`)`),
  ...chatSoundBlocked.map(c => `- **${c.name}** (\`${c.stationuuid}\`) — \`chat_sound.mp3\` kaldırıldı ve engellendi; resmi yayın adresi bekleniyor.`),
  '',
  '## ICY Kimlik Uyuşmazlığı Nedeniyle Atlanan Adaylar',
  '',
  ...identityHolds.map(h => `- **${h.name}** (\`${h.stationuuid}\`): \`${h.candidate}\` → ICY: "${h.icyName}" — ${h.note}`),
  '',
  '## Ana Yayın Adresi Güncellenen İstasyonlar',
  '',
  '| İstasyon | UUID | Eski Ana URL | Yeni Ana URL | Yedekler | Kanıt |',
  '|---|---|---|---|---|---|',
  ...primaryChanges.map(p => `| ${p.name} | \`${p.stationuuid}\` | \`${p.oldPrimary}\` | \`${p.newPrimary}\` | ${p.newFallbacks.map(u => `\`${u}\``).join(', ') || '-'} | ${p.evidence} |`),
  '',
  '## Hâlâ Çözülemeyen İstasyonlar',
  '',
  ...unresolvedStations.map(u => `- **${u.name}** (\`${u.stationuuid}\`) — ${u.reason} (\`${u.oldPrimary || 'boş'}\`)`),
  '',
  '## Test Edilmeyen Alanlar',
  '',
  '- Masaüstü Chrome, Android Chrome ve iOS Safari gerçek cihaz oynatıcı testleri (30+ sn ilerleme, canlı gecikme, ekran kilidi, Bluetooth / araç konsolu kontrolleri) **test edilmedi**.',
  '- İnsan kulağıyla kanal kimliği doğrulaması **yapılmadı**.',
  '- Üretim ortamına dağıtım (deploy) **yapılmadı**.',
];

fs.writeFileSync(REPORT_MD_PATH, mdLines.join('\n') + '\n');

console.log('V3 APPLY COMPLETE:', JSON.stringify(diffReport.counts, null, 2));

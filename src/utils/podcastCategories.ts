export interface PodcastCategoryDef {
  id: string;
  label: string;
  aliases: string[];
  searchKeywords: string[];
}

export const PODCAST_CATEGORY_DEFS: PodcastCategoryDef[] = [
  {
    id: 'all',
    label: 'Tümü',
    aliases: [],
    searchKeywords: [],
  },
  {
    id: 'haber',
    label: 'Haber & Gündem',
    aliases: ['haber', 'gündem', 'gundem', 'daily news', 'news', 'news commentary', 'politics', 'current affairs', 'siyaset', 'gazetecilik'],
    searchKeywords: ['haber', 'gündem', 'daily news'],
  },
  {
    id: 'teknoloji',
    label: 'Teknoloji & Bilim',
    aliases: ['teknoloji', 'bilim', 'bilişim', 'bilisim', 'yazılım', 'yazilim', 'technology', 'tech', 'tech news', 'science', 'natural sciences', 'astronomy', 'engineering', 'yapay zeka'],
    searchKeywords: ['teknoloji', 'bilim', 'yazılım'],
  },
  {
    id: 'ekonomi',
    label: 'İş & Ekonomi',
    aliases: ['ekonomi', 'finans', 'iş', 'is', 'girişimcilik', 'girisimcilik', 'business', 'business news', 'investing', 'entrepreneurship', 'management', 'marketing', 'careers', 'finance', 'crypto'],
    searchKeywords: ['ekonomi', 'finans', 'business'],
  },
  {
    id: 'felsefe',
    label: 'Felsefe & Kültür',
    aliases: ['felsefe', 'kültür', 'kultur', 'toplum', 'düşünce', 'dusunce', 'philosophy', 'society & culture', 'society', 'culture', 'personal journals', 'documentary', 'education', 'eğitim', 'egitim'],
    searchKeywords: ['felsefe', 'kültür', 'society'],
  },
  {
    id: 'tarih',
    label: 'Tarih & Hikâye',
    aliases: ['tarih', 'hikaye', 'hikâye', 'history', 'true crime', 'storytelling', 'narrative'],
    searchKeywords: ['tarih', 'history'],
  },
  {
    id: 'psikoloji',
    label: 'Psikoloji & Yaşam',
    aliases: ['psikoloji', 'yaşam', 'yasam', 'sağlık', 'saglik', 'kişisel gelişim', 'insan', 'mental health', 'psychology', 'health & fitness', 'health', 'self-improvement', 'relationships', 'mindfulness', 'medicine'],
    searchKeywords: ['psikoloji', 'sağlık', 'kişisel gelişim'],
  },
  {
    id: 'mizah',
    label: 'Mizah & Eğlence',
    aliases: ['mizah', 'komedi', 'eğlence', 'eglence', 'sohbet', 'comedy', 'comedy interviews', 'improv', 'stand-up', 'leisure', 'tv & film'],
    searchKeywords: ['mizah', 'komedi', 'sohbet'],
  },
  {
    id: 'spor',
    label: 'Spor',
    aliases: ['spor', 'futbol', 'basketbol', 'sports', 'soccer', 'football', 'basketball', 'sports news', 'formula'],
    searchKeywords: ['spor', 'futbol', 'sports'],
  },
  {
    id: 'sanat',
    label: 'Sanat & Edebiyat',
    aliases: ['sanat', 'edebiyat', 'sinema', 'kitap', 'müzik', 'muzik', 'arts', 'books', 'design', 'performing arts', 'visual arts', 'music', 'film', 'literature'],
    searchKeywords: ['sanat', 'edebiyat', 'books'],
  },
];

function norm(s?: string): string {
  return (s || '')
    .toLowerCase()
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Maps raw English or Turkish Apple/PodcastIndex/RSS category strings
 * into canonical Turkish category IDs so filtering and search agree everywhere.
 */
export function mapRawCategoryToTurkishId(raw?: string | string[]): string[] {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const matched = new Set<string>();

  for (const item of list) {
    const clean = norm(item);
    if (!clean) continue;
    for (const def of PODCAST_CATEGORY_DEFS) {
      if (def.id === 'all') continue;
      if (clean === def.id || def.aliases.some((alias) => clean === alias || clean.includes(alias))) {
        matched.add(def.id);
      }
    }
  }

  return Array.from(matched);
}

/**
 * Returns a clean Turkish display label for a raw Apple/RSS category string.
 */
export function getTurkishCategoryLabel(raw?: string | string[]): string {
  const ids = mapRawCategoryToTurkishId(raw);
  if (ids.length > 0) {
    const def = PODCAST_CATEGORY_DEFS.find((d) => d.id === ids[0]);
    if (def) return def.label;
  }
  const first = Array.isArray(raw) ? raw[0] : raw;
  return first && first.trim() ? first.trim() : 'Podcast';
}

/**
 * Strict full-catalog category matcher supporting English/Apple/RSS tags + Turkish codes.
 */
export function matchesPodcastCategory(
  rawCategories: string[] | string | undefined,
  categoryId: string,
  title?: string,
  description?: string
): boolean {
  const target = norm(categoryId);
  if (!target || target === 'all') return true;

  const mapped = mapRawCategoryToTurkishId(rawCategories);
  if (mapped.includes(target)) return true;

  const combined = norm(
    `${Array.isArray(rawCategories) ? rawCategories.join(' ') : rawCategories || ''}`
  );
  if (combined && combined.includes(target)) return true;

  // Fallback on title/description ONLY when show has generic "Podcast" category
  if (mapped.length === 0) {
    const def = PODCAST_CATEGORY_DEFS.find((d) => d.id === target);
    if (def) {
      const text = norm(`${title || ''} ${description || ''}`);
      return def.aliases.some((alias) => alias.length >= 4 && text.includes(alias));
    }
  }

  return false;
}

/**
 * Validates that an episode/show timestamp is positive and not absurdly in the future (>48h).
 */
export function sanitizeEpisodeTimestamp(millis?: number | null): number {
  if (typeof millis !== 'number' || !Number.isFinite(millis) || millis <= 0) return 0;
  const maxFuture = Date.now() + 48 * 60 * 60 * 1000;
  if (millis > maxFuture) return 0;
  return millis;
}

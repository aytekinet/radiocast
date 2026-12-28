/**
 * Turkish Character Normalization and Intelligent Search Utilities
 * Handles all Turkish letter variations:
 * ı <-> i, İ <-> i, ş <-> s, ğ <-> g, ö <-> o, ü <-> u, ç <-> c
 * Plus punctuation and concatenated/space-insensitive matching (e.g. PowerTurk <-> Power Türk).
 */

export function normalizeTurkishText(text: string): string {
  if (!text) return '';
  return text
    .toString()
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/û/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/ä/g, 'a')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips all whitespace as well for concatenated queries like "powerturk", "joyturk", "kafaradyo".
 */
export function compactTurkishText(text: string): string {
  return normalizeTurkishText(text).replace(/\s+/g, '');
}

/**
 * Checks if target string matches query under Turkish rules (including concatenated comparison).
 */
export function turkishIncludes(target: string, query: string): boolean {
  if (!target || !query) return false;
  const normTarget = normalizeTurkishText(target);
  const normQuery = normalizeTurkishText(query);
  if (!normQuery) return false;
  if (normTarget.includes(normQuery)) return true;

  const compactTarget = normTarget.replace(/\s+/g, '');
  const compactQuery = normQuery.replace(/\s+/g, '');
  if (compactQuery.length >= 2 && compactTarget.includes(compactQuery)) return true;

  return target.toLowerCase().includes(query.toLowerCase());
}

/**
 * Calculates strict relevance score for ranking:
 * 1000 = Exact match (normalized or concatenated)
 *  850 = Exact word match
 *  800 = Starts with (normalized or concatenated)
 *  650 = Word starts with query
 *  500 = Substring match
 *  450 = Concatenated substring match
 *    0 = No match
 */
export function turkishMatchScore(target: string, query: string): number {
  if (!target || !query) return 0;
  const normTarget = normalizeTurkishText(target);
  const normQuery = normalizeTurkishText(query);
  if (!normQuery) return 0;

  const compactTarget = normTarget.replace(/\s+/g, '');
  const compactQuery = normQuery.replace(/\s+/g, '');

  if (normTarget === normQuery) return 1000;
  if (compactQuery.length >= 2 && compactTarget === compactQuery) return 980;
  if (normTarget.startsWith(normQuery)) return 820;
  if (compactQuery.length >= 2 && compactTarget.startsWith(compactQuery)) return 790;

  const words = normTarget.split(' ').filter(Boolean);
  for (const w of words) {
    if (w === normQuery) return 720;
  }
  for (const w of words) {
    if (w.startsWith(normQuery)) return 620;
  }

  if (normTarget.includes(normQuery)) return 500;
  if (compactQuery.length >= 2 && compactTarget.includes(compactQuery)) return 440;
  return 0;
}

/**
 * Advanced Multi-Field Relevance Scorer for Radios and Podcasts
 * Priority strictly ordered so popularity can never beat an exact match:
 * Exact title > compact exact > title prefix > exact word > word prefix > title substring > publisher > category/tag > description
 */
export function calculateRelevanceScore(
  title: string,
  publisher: string,
  category: string,
  description: string,
  query: string
): number {
  if (!query) return 0;
  const normQ = normalizeTurkishText(query);
  if (!normQ) return 0;
  const compactQ = normQ.replace(/\s+/g, '');

  const normTitle = normalizeTurkishText(title);
  const compactTitle = normTitle.replace(/\s+/g, '');
  const normPub = normalizeTurkishText(publisher);
  const compactPub = normPub.replace(/\s+/g, '');
  const normCat = normalizeTurkishText(category);
  const normDesc = normalizeTurkishText(description);

  // 1. Exact title match
  if (normTitle === normQ) return 1000;
  if (compactQ.length >= 2 && compactTitle === compactQ) return 980;

  // 2. Title starts with query
  if (normTitle.startsWith(normQ)) return 820;
  if (compactQ.length >= 2 && compactTitle.startsWith(compactQ)) return 790;

  // 3. Exact word or word prefix in title
  const titleWords = normTitle.split(' ').filter(Boolean);
  for (const w of titleWords) {
    if (w === normQ) return 720;
  }
  for (const w of titleWords) {
    if (w.startsWith(normQ)) return 620;
  }

  // 4. Substring in title
  if (normTitle.includes(normQ)) return 500;
  if (compactQ.length >= 2 && compactTitle.includes(compactQ)) return 440;

  // 5. Publisher matches
  if (normPub === normQ || (compactQ.length >= 2 && compactPub === compactQ)) return 400;
  if (normPub.startsWith(normQ)) return 350;
  if (normPub.includes(normQ) || (compactQ.length >= 2 && compactPub.includes(compactQ))) return 300;

  // 6. Category / Tag matches
  if (normCat.includes(normQ)) return 200;

  // 7. Description matches (moderate so stray words never hijack rankings)
  const descWords = normDesc.split(' ').filter(Boolean);
  for (const w of descWords) {
    if (w === normQ) return 100;
  }
  if (normDesc.includes(normQ)) return 50;

  return 0;
}

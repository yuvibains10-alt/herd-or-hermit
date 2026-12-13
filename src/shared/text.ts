// Text normalisation and fuzzy matching used by both the content build and the Worker.

const LEADING_ARTICLE = /^(a|an|the|some)\s+/;

/** Lowercase, strip accents and punctuation, collapse spaces, drop a leading article. */
export function normalise(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(LEADING_ARTICLE, '')
    .replace(/\s+/g, ' ');
}

/** A simple singular form, applied to the last word only ("apple pies" -> "apple pie"). */
export function singular(s: string): string {
  const i = s.lastIndexOf(' ');
  const head = i >= 0 ? s.slice(0, i + 1) : '';
  const w = i >= 0 ? s.slice(i + 1) : s;
  if (w.length <= 3) return s;
  let out = w;
  if (w.endsWith('ies') && w.length > 4) out = w.slice(0, -3) + 'y';
  else if (/(ches|shes|sses|xes|zes|oes)$/.test(w)) out = w.slice(0, -2);
  else if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) out = w.slice(0, -1);
  return head + out;
}

/** The lookup keys for a piece of text: its normal form and its singular form. */
export function keysFor(text: string): string[] {
  const n = normalise(text);
  if (!n) return [];
  const s = singular(n);
  const spaced = n.replace(/ /g, '');
  const keys = new Set([n, s, spaced, s.replace(/ /g, '')]);
  return [...keys];
}

/**
 * Optimal string alignment distance (Damerau-Levenshtein where a swap of two
 * neighbouring letters counts as one edit). Stops early once `max` is exceeded.
 */
export function editDistance(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const m = a.length;
  const n = b.length;
  let prev2 = new Array<number>(n + 1).fill(0);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let cur = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[n];
}

/** How many edits a typo of this length may be corrected by. Short words are never corrected. */
export function correctionRadius(input: string): number {
  const len = input.replace(/ /g, '').length;
  if (len < 5) return 0;
  if (len <= 8) return 1;
  return 2;
}

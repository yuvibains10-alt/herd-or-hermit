// Game rules: answer matching (with strict autocorrect) and scoring.
import { correctionRadius, editDistance, keysFor, normalise, singular } from './text.ts';

export type Target = 'crowd' | 'niche' | 'choice';
export type Mode = 'crowd' | 'niche';

/** A prompt after the content build: answer ids, normalised seeds and lookup tables. */
export interface CompiledPrompt {
  slot: number;
  target: Target;
  hint: string;
  text: string;
  answers: { id: string; name: string; p0: number }[];
  /** lookup key -> answer id */
  index: Record<string, string>;
  /** real English words that sit close to an answer but aren't one: never autocorrected */
  blocked: string[];
}

export interface CompiledDay {
  day: number;
  prompts: CompiledPrompt[];
}

export type MatchResult =
  | { kind: 'exact'; id: string }
  | { kind: 'fixed'; id: string } // safe one-letter typo, applied automatically
  | { kind: 'confirm'; id: string } // less certain, ask "Did you mean ...?"
  | { kind: 'invalid' };

/**
 * Check a typed answer. Autocorrect only applies when the input is long enough,
 * starts with the same letter, is within 1 edit (5-8 letters) or 2 edits (9+),
 * exactly one answer is that close, and the input isn't a real word itself.
 */
export function matchAnswer(prompt: CompiledPrompt, input: string, blockedSet?: Set<string>): MatchResult {
  const n = normalise(input);
  if (!n) return { kind: 'invalid' };
  for (const k of keysFor(input)) {
    const id = prompt.index[k];
    if (id) return { kind: 'exact', id };
  }
  const radius = correctionRadius(n);
  if (radius === 0) return { kind: 'invalid' };
  const blocked = blockedSet ?? new Set(prompt.blocked);
  if (blocked.has(n) || blocked.has(singular(n))) return { kind: 'invalid' };

  // Closest distance per answer (an answer can have several keys).
  const dist = new Map<string, number>();
  const sn = singular(n);
  for (const [key, id] of Object.entries(prompt.index)) {
    if (key[0] !== n[0]) continue;
    const d = Math.min(editDistance(n, key, radius), editDistance(sn, key, radius));
    if (d <= radius && d < (dist.get(id) ?? Infinity)) dist.set(id, d);
  }
  if (dist.size === 0) return { kind: 'invalid' };
  const best = Math.min(...dist.values());
  const atBest = [...dist].filter(([, d]) => d === best);
  // Two answers equally close: it isn't a typo we can safely fix.
  if (atBest.length !== 1) return { kind: 'invalid' };
  const id = atBest[0][0];
  // Auto-apply only a one-edit fix with no other answer in range; otherwise ask.
  return best === 1 && dist.size === 1 ? { kind: 'fixed', id } : { kind: 'confirm', id };
}

// ---------- Scoring ----------

/** How many "virtual players" the seeded estimates are worth. */
export const SEED_WEIGHT = 100;
/** A valid answer never scores less than this. */
export const MIN_SCORE = 5;
export const BRAVE_BONUS = 0.2;
export const CHOICE_PRIOR = 10;

export interface Shares {
  /** blended share per answer id */
  p: Map<string, number>;
  top: number;
  floor: number;
  players: number;
}

/** Blend live counts with the seeded estimates: p = (n + k*p0) / (N + k). */
export function blendShares(prompt: CompiledPrompt, counts: Map<string, number>, k = SEED_WEIGHT): Shares {
  let players = 0;
  for (const v of counts.values()) players += v;
  const p = new Map<string, number>();
  let top = 0;
  let floor = 1;
  for (const a of prompt.answers) {
    const share = ((counts.get(a.id) ?? 0) + k * a.p0) / (players + k);
    p.set(a.id, share);
    if (share > top) top = share;
    if (share < floor) floor = share;
  }
  return { p, top, floor, players };
}

/** 0-100 for one answer under a target. */
export function baseScore(mode: Mode, shares: Shares, answerId: string): number {
  const pa = shares.p.get(answerId);
  if (pa === undefined) return 0;
  let s: number;
  if (mode === 'crowd') {
    s = (100 * pa) / shares.top;
  } else {
    // Log scale between the top answer (0) and the rarest answer on the list (100).
    const span = Math.log(shares.top / shares.floor);
    s = span <= 0 ? 100 : (100 * Math.log(shares.top / pa)) / span;
  }
  return Math.max(MIN_SCORE, Math.min(100, Math.round(s)));
}

/** Stake W, score s: 50 breaks even, 100 doubles the stake, 0 loses it all. */
export function wagerResult(wager: number, base: number): number {
  return Math.round((wager * (base - 50)) / 50);
}

/** Every day starts with this many points in the bank. */
export const STARTING_BANK = 100;

/** The most a player may stake: only what they have. */
export function wagerCap(runningTotal: number): number {
  return Math.max(0, runningTotal);
}

/** True when the chosen mode was picked by fewer players than the other (a "brave pick"). */
export function isBravePick(choice: Mode, choiceCounts: Record<Mode, number>): boolean {
  const mine = choiceCounts[choice] + CHOICE_PRIOR;
  const other = choiceCounts[choice === 'crowd' ? 'niche' : 'crowd'] + CHOICE_PRIOR;
  return mine < other;
}

export interface SlotScore {
  base: number;
  points: number; // base, doubled on prompt 5, plus any brave bonus
  wagerResult: number;
  totalAfter: number;
}

export function scoreSlot(opts: {
  target: Target;
  base: number;
  brave: boolean;
  wager: number;
  totalBefore: number;
}): SlotScore {
  let points = opts.base;
  if (opts.target === 'choice') {
    points *= 2;
    if (opts.brave) points = Math.round(points * (1 + BRAVE_BONUS));
  }
  const w = wagerResult(opts.wager, opts.base);
  const totalAfter = Math.max(0, opts.totalBefore + points + w);
  return { base: opts.base, points, wagerResult: w, totalAfter };
}

export type Tier = 'Common' | 'Uncommon' | 'Rare' | 'Mythic' | 'Unique';

/** Rarity tier from the answer's blended share. */
export function tierFor(share: number): Tier {
  if (share >= 0.1) return 'Common';
  if (share >= 0.03) return 'Uncommon';
  if (share >= 0.01) return 'Rare';
  if (share >= 0.003) return 'Mythic';
  return 'Unique';
}

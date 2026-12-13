import { describe, expect, it } from 'vitest';
import {
  baseScore, blendShares, isBravePick, matchAnswer, scoreSlot, wagerCap, wagerResult,
  type CompiledPrompt,
} from '../src/shared/engine.ts';
import { editDistance, keysFor, normalise, singular } from '../src/shared/text.ts';

function prompt(answers: [string, number, string[]?][], blocked: string[] = []): CompiledPrompt {
  const total = answers.reduce((t, a) => t + a[1], 0);
  const index: Record<string, string> = {};
  const list = answers.map(([name, seed, aliases = []]) => {
    const id = normalise(name).replace(/ /g, '-');
    for (const t of [name, ...aliases]) for (const k of keysFor(t)) index[k] ??= id;
    return { id, name, p0: seed / total };
  });
  return { slot: 1, target: 'niche', hint: 'h', text: 't', answers: list, index, blocked };
}

const fruit = prompt(
  [['Apple', 300], ['Banana', 250], ['Pear', 100], ['Rambutan', 2], ['Mangosteen', 3], ['Broccoli', 5], ['Broccolini', 1], ['Grape', 50], ['Grapefruit', 20]],
  ['bear', 'pearl'],
);

describe('text', () => {
  it('normalises case, accents, punctuation and articles', () => {
    expect(normalise('  The Crème-Brûlée! ')).toBe('creme brulee');
    expect(normalise("Builder's Tea")).toBe('builders tea');
  });
  it('makes simple singulars', () => {
    expect(singular('cherries')).toBe('cherry');
    expect(singular('peaches')).toBe('peach');
    expect(singular('apple pies')).toBe('apple pie');
    expect(singular('grass')).toBe('grass');
  });
  it('counts a swap as one edit', () => {
    expect(editDistance('banaan', 'banana')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });
});

describe('matchAnswer', () => {
  it('matches names, plurals and spacing exactly', () => {
    expect(matchAnswer(fruit, 'bananas')).toEqual({ kind: 'exact', id: 'banana' });
    expect(matchAnswer(fruit, 'Grape fruit')).toEqual({ kind: 'exact', id: 'grapefruit' });
  });
  it('auto-fixes a one-letter typo in a longer word', () => {
    expect(matchAnswer(fruit, 'bananna')).toEqual({ kind: 'fixed', id: 'banana' });
    expect(matchAnswer(fruit, 'rambuttan')).toEqual({ kind: 'fixed', id: 'rambutan' });
  });
  it('asks before a two-letter fix', () => {
    expect(matchAnswer(fruit, 'mangostin')).toEqual({ kind: 'confirm', id: 'mangosteen' });
  });
  it('asks when another answer is also in range', () => {
    expect(matchAnswer(fruit, 'broccolli')).toEqual({ kind: 'confirm', id: 'broccoli' });
  });
  it('never corrects short words', () => {
    expect(matchAnswer(fruit, 'pera')).toEqual({ kind: 'invalid' });
    expect(matchAnswer(fruit, 'aple')).toEqual({ kind: 'invalid' });
  });
  it('never corrects a real word into an answer', () => {
    expect(matchAnswer(fruit, 'pearl')).toEqual({ kind: 'invalid' });
  });
  it('needs the same first letter', () => {
    expect(matchAnswer(fruit, 'vanana')).toEqual({ kind: 'invalid' });
  });
  it('rejects nonsense', () => {
    expect(matchAnswer(fruit, 'qwertyuiop')).toEqual({ kind: 'invalid' });
    expect(matchAnswer(fruit, '!!!')).toEqual({ kind: 'invalid' });
  });
});

describe('scoring', () => {
  it('uses the seed when nobody has played yet', () => {
    const s = blendShares(fruit, new Map());
    expect(s.players).toBe(0);
    expect(baseScore('crowd', s, 'apple')).toBe(100);
    expect(baseScore('niche', s, 'apple')).toBe(5);
    expect(baseScore('niche', s, 'broccolini')).toBe(100);
    expect(baseScore('crowd', s, 'broccolini')).toBe(5);
  });
  it('lets live counts take over from the seed', () => {
    const counts = new Map([['rambutan', 5000]]);
    const s = blendShares(fruit, counts);
    expect(baseScore('crowd', s, 'rambutan')).toBe(100);
    expect(baseScore('niche', s, 'rambutan')).toBe(5);
  });
  it('wagers: 50 breaks even, 100 doubles, 0 loses', () => {
    expect(wagerResult(40, 50)).toBe(0);
    expect(wagerResult(40, 100)).toBe(40);
    expect(wagerResult(40, 0)).toBe(-40);
    expect(wagerCap(10)).toBe(10);
    expect(wagerCap(0)).toBe(0);
    expect(wagerCap(300)).toBe(300);
  });
  it('doubles prompt 5 and adds the brave bonus', () => {
    expect(scoreSlot({ target: 'choice', base: 50, brave: false, wager: 0, totalBefore: 100 }).points).toBe(100);
    expect(scoreSlot({ target: 'choice', base: 50, brave: true, wager: 0, totalBefore: 100 }).points).toBe(120);
    expect(isBravePick('niche', { crowd: 30, niche: 10 })).toBe(true);
    expect(isBravePick('crowd', { crowd: 30, niche: 10 })).toBe(false);
  });
  it('never lets the total go below zero', () => {
    expect(scoreSlot({ target: 'crowd', base: 5, brave: false, wager: 50, totalBefore: 0 }).totalAfter).toBe(0);
  });
});

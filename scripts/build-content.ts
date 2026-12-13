// Compiles content/days/*.json into the Worker's content bundle and checks it.
// Run with: node scripts/build-content.ts
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { correctionRadius, editDistance, keysFor, normalise } from '../src/shared/text.ts';
import type { CompiledDay, CompiledPrompt, Target } from '../src/shared/engine.ts';

interface RawAnswer { name: string; aliases?: string[]; seed: number }
interface RawPrompt { slot: number; target: Target; hint: string; text: string; answers: RawAnswer[] }
interface RawDay { day: number; prompts: RawPrompt[] }

const require = createRequire(import.meta.url);
const words: string[] = require('an-array-of-english-words');

// Dictionary words bucketed by first letter, for the "is it a real word?" autocorrect guard.
const dict = new Map<string, string[]>();
for (const w of words) {
  const n = normalise(w);
  if (n.length < 5) continue;
  const bucket = n[0] + n.length;
  const b = dict.get(bucket) ?? [];
  b.push(n);
  dict.set(bucket, b);
}

const problems: string[] = [];
const slug = (s: string) => normalise(s).replace(/ /g, '-');

function compilePrompt(day: number, raw: RawPrompt): CompiledPrompt {
  const where = `day ${day} slot ${raw.slot}`;
  const total = raw.answers.reduce((t, a) => t + a.seed, 0);
  const answers: CompiledPrompt['answers'] = [];
  const index: Record<string, string> = {};
  for (const a of raw.answers) {
    const id = slug(a.name);
    if (answers.some((x) => x.id === id)) problems.push(`${where}: duplicate answer ${a.name}`);
    if (!(a.seed >= 1)) problems.push(`${where}: bad seed for ${a.name}`);
    answers.push({ id, name: a.name, p0: a.seed / total });
    for (const text of [a.name, ...(a.aliases ?? [])]) {
      for (const k of keysFor(text)) {
        if (index[k] && index[k] !== id) {
          // Same lookup key for two answers: keep the first, report it.
          if (normalise(text) === k) problems.push(`${where}: "${text}" matches both ${index[k]} and ${id}`);
          continue;
        }
        index[k] = id;
      }
    }
  }
  if (answers.length < 30) problems.push(`${where}: only ${answers.length} answers`);

  // Real words near an answer that aren't answers: these must never be autocorrected.
  const keys = Object.keys(index);
  const blocked = new Set<string>();
  for (const key of keys) {
    for (let len = Math.max(5, key.length - 2); len <= key.length + 2; len++) {
      for (const w of dict.get(key[0] + len) ?? []) {
        if (index[w] || blocked.has(w)) continue;
        const r = correctionRadius(w);
        if (r && Math.abs(w.length - key.length) <= r && editDistance(w, key, r) <= r) blocked.add(w);
      }
    }
  }
  return { slot: raw.slot, target: raw.target, hint: raw.hint, text: raw.text, answers, index, blocked: [...blocked].sort() };
}

const files = readdirSync('content/days').filter((f) => f.endsWith('.json')).sort();
const days: CompiledDay[] = files.map((f) => {
  const raw: RawDay = JSON.parse(readFileSync(`content/days/${f}`, 'utf8'));
  const targets = raw.prompts.map((p) => p.target);
  if (raw.prompts.length !== 5) problems.push(`day ${raw.day}: needs 5 prompts`);
  if (targets[4] !== 'choice' || targets.filter((t) => t === 'crowd').length !== 2 || targets.filter((t) => t === 'niche').length !== 2)
    problems.push(`day ${raw.day}: needs 2 crowd, 2 niche, then choice`);
  return { day: raw.day, prompts: raw.prompts.map((p) => compilePrompt(raw.day, p)) };
});

writeFileSync('src/worker/content.gen.json', JSON.stringify({ days }));
const blockedTotal = days.flatMap((d) => d.prompts).reduce((t, p) => t + p.blocked.length, 0);
console.log(`Compiled ${days.length} days, ${days.length * 5} prompts, ${blockedTotal} protected real words.`);
if (problems.length) {
  console.log(`${problems.length} content warnings:\n  ` + problems.join('\n  '));
  if (process.argv.includes('--strict')) process.exit(1);
}

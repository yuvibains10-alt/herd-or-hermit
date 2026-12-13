// Cloudflare Worker: serves the game API. Static files are served by Workers Assets.
import content from './content.gen.json';
import {
  baseScore, blendShares, isBravePick, matchAnswer, scoreSlot, STARTING_BANK, tierFor, wagerCap,
  type CompiledDay, type CompiledPrompt, type Mode,
} from '../shared/engine.ts';
import type { AnswerRequest, AnswerResponse, DayState, SlotProgress, StartRequest } from '../shared/api.ts';

export interface Env {
  DB: D1Database;
  LAUNCH_DATE: string;
}

const DAYS = (content as unknown as { days: CompiledDay[] }).days;
const DAY_MS = 86_400_000;
const DEVICE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Blocked-word sets are built once per isolate, not per request.
const blockedCache = new Map<CompiledPrompt, Set<string>>();
const blockedFor = (p: CompiledPrompt) => {
  let s = blockedCache.get(p);
  if (!s) blockedCache.set(p, (s = new Set(p.blocked)));
  return s;
};

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------- Dates (the day turns over at midnight UK time) ----------

function londonDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(at); // YYYY-MM-DD
}

function londonOffsetMinutes(at: Date): number {
  const name = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', timeZoneName: 'shortOffset' })
    .formatToParts(at)
    .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = name.match(/GMT([+-]\d+)(?::(\d+))?/);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 0;
}

function todayNumber(env: Env, now = new Date()): number {
  return Math.round((Date.parse(londonDate(now)) - Date.parse(env.LAUNCH_DATE)) / DAY_MS) + 1;
}

function nextResetAt(now = new Date()): string {
  const tomorrowUtcMidnight = Date.parse(londonDate(now)) + DAY_MS;
  const offset = londonOffsetMinutes(new Date(tomorrowUtcMidnight));
  return new Date(tomorrowUtcMidnight - offset * 60_000).toISOString();
}

const dayContent = (n: number) => DAYS[(n - 1) % DAYS.length];

// ---------- State ----------

interface PlayRow {
  device: string;
  slot: number;
  choice: Mode | null;
  wager: number;
  answer_id: string | null;
}

interface DayData {
  counts: Map<number, Map<string, number>>; // slot -> answer -> n
  choices: Record<Mode, number>;
}

async function loadDayData(env: Env, n: number): Promise<DayData> {
  const [countRows, choiceRows] = await env.DB.batch([
    env.DB.prepare('SELECT slot, answer_id, n FROM counts WHERE day = ?').bind(n),
    env.DB.prepare('SELECT choice, n FROM choices WHERE day = ?').bind(n),
  ]);
  const counts = new Map<number, Map<string, number>>();
  for (const r of countRows.results as { slot: number; answer_id: string; n: number }[]) {
    if (!counts.has(r.slot)) counts.set(r.slot, new Map());
    counts.get(r.slot)!.set(r.answer_id, r.n);
  }
  const choices: Record<Mode, number> = { crowd: 0, niche: 0 };
  for (const r of choiceRows.results as { choice: Mode; n: number }[]) choices[r.choice] = r.n;
  return { counts, choices };
}

/** Scores one player's plays in order against the day's current counts. */
function scorePlays(day: CompiledDay, data: DayData, plays: PlayRow[]): { progress: SlotProgress[]; total: number } {
  let total = STARTING_BANK;
  const progress: SlotProgress[] = [];
  for (const play of plays) {
    const prompt = day.prompts[play.slot - 1];
    const mode: Mode = prompt.target === 'choice' ? (play.choice ?? 'crowd') : prompt.target;
    const entry: SlotProgress = { slot: play.slot, target: prompt.target, mode, wager: play.wager, question: prompt.text };
    if (play.answer_id) {
      const counts = data.counts.get(play.slot) ?? new Map<string, number>();
      const shares = blendShares(prompt, counts);
      const base = baseScore(mode, shares, play.answer_id);
      const brave = prompt.target === 'choice' && isBravePick(mode, data.choices);
      const s = scoreSlot({ target: prompt.target, base, brave, wager: play.wager, totalBefore: total });
      total = s.totalAfter;
      const share = shares.p.get(play.answer_id) ?? 0;
      entry.answer = {
        name: nameOf(prompt, play.answer_id),
        base,
        points: s.points,
        brave,
        wagerResult: s.wagerResult,
        totalAfter: s.totalAfter,
        pct: pct(share),
        sameCount: counts.get(play.answer_id) ?? 0,
        tier: tierFor(share),
      };
    }
    progress.push(entry);
  }
  return { progress, total };
}

const pct = (p: number) => (p >= 0.01 ? Math.round(p * 1000) / 10 : Math.round(p * 10000) / 100);
const nameOf = (p: CompiledPrompt, id: string) => p.answers.find((a) => a.id === id)?.name ?? id;

async function dayState(env: Env, n: number, device: string): Promise<DayState> {
  const todayN = todayNumber(env);
  const day = dayContent(n);
  const [data, mine] = await Promise.all([
    loadDayData(env, n),
    env.DB.prepare('SELECT device, slot, choice, wager, answer_id FROM plays WHERE day = ? AND device = ? ORDER BY slot')
      .bind(n, device)
      .all<PlayRow>(),
  ]);
  const { progress, total } = scorePlays(day, data, mine.results);
  const mine_ = new Map(mine.results.map((r) => [r.slot, r.answer_id]));
  const finished = progress.length === 5 && progress.every((p) => p.answer);

  // Everyone who finished today, for the percentile and player count.
  let players = 0;
  let percentile: number | null = null;
  const all = await env.DB.prepare(
    'SELECT device, slot, choice, wager, answer_id FROM plays WHERE day = ? AND counted = 1 AND answer_id IS NOT NULL ORDER BY device, slot',
  )
    .bind(n)
    .all<PlayRow>();
  const byDevice = new Map<string, PlayRow[]>();
  for (const r of all.results) {
    if (!byDevice.has(r.device)) byDevice.set(r.device, []);
    byDevice.get(r.device)!.push(r);
  }
  const totals: number[] = [];
  for (const [d, rows] of byDevice) {
    if (rows.length !== 5 || d === device) continue;
    totals.push(scorePlays(day, data, rows).total);
  }
  players = totals.length + (finished && n === todayN ? 1 : 0);
  if (finished) {
    if (totals.length === 0) percentile = 100;
    else {
      const below = totals.filter((t) => t < total).length;
      const tied = totals.filter((t) => t === total).length;
      percentile = Math.round((100 * (below + tied / 2)) / totals.length);
    }
  }

  // The full answer lists are only revealed once the player has finished the day.
  const tables = finished
    ? day.prompts.map((prompt) => {
        const shares = blendShares(prompt, data.counts.get(prompt.slot) ?? new Map());
        const mine = mine_.get(prompt.slot);
        const rows = prompt.answers
          .map((a) => ({ name: a.name, p: shares.p.get(a.id)!, mine: a.id === mine }))
          .sort((x, y) => y.p - x.p)
          .map(({ name, p, mine }) => ({ name, pct: pct(p), mine }));
        return { slot: prompt.slot, question: prompt.text, rows };
      })
    : null;

  return {
    n,
    todayN,
    isToday: n === todayN,
    final: n < todayN,
    nextResetAt: nextResetAt(),
    players,
    slots: day.prompts.map((p) => ({ slot: p.slot, target: p.target, hint: p.hint })),
    progress,
    total,
    wagerCap: wagerCap(total),
    percentile,
    startingBank: STARTING_BANK,
    tables,
  };
}

// ---------- Handlers ----------

function checkDevice(device: unknown): string {
  if (typeof device !== 'string' || !DEVICE_RE.test(device)) throw new HttpError(400, 'bad device');
  return device;
}

function checkDay(env: Env, n: unknown): number {
  const todayN = todayNumber(env);
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > todayN) throw new HttpError(400, 'bad day');
  return n;
}

// Best-effort, per-isolate limit on answer attempts: one a second per device.
const lastAttempt = new Map<string, number>();
function rateLimit(device: string) {
  const now = Date.now();
  if (now - (lastAttempt.get(device) ?? 0) < 900) throw new HttpError(429, 'slow down');
  lastAttempt.set(device, now);
  if (lastAttempt.size > 10_000) lastAttempt.clear();
}

async function handleStart(env: Env, body: StartRequest): Promise<DayState> {
  const device = checkDevice(body.device);
  const n = checkDay(env, body.n);
  const state = await dayState(env, n, device);
  const expected = state.progress.length + 1;
  if (state.progress.some((p) => !p.answer)) throw new HttpError(409, 'finish the current prompt first');
  if (body.slot !== expected || expected > 5) throw new HttpError(409, 'wrong prompt');
  const prompt = dayContent(n).prompts[body.slot - 1];
  const wager = body.wager;
  if (!Number.isInteger(wager) || wager < 0 || wager > state.wagerCap) throw new HttpError(400, 'bad wager');
  let choice: Mode | null = null;
  if (prompt.target === 'choice') {
    if (body.choice !== 'crowd' && body.choice !== 'niche') throw new HttpError(400, 'pick Herd or Hermit');
    choice = body.choice;
  }
  await env.DB.prepare(
    'INSERT OR IGNORE INTO plays (day, device, slot, choice, wager, counted, started_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(n, device, body.slot, choice, wager, n === state.todayN ? 1 : 0, Date.now())
    .run();
  return dayState(env, n, device);
}

async function handleAnswer(env: Env, body: AnswerRequest): Promise<AnswerResponse> {
  const device = checkDevice(body.device);
  const n = checkDay(env, body.n);
  if (typeof body.text !== 'string' || body.text.length > 80) throw new HttpError(400, 'bad answer');
  rateLimit(device);
  const play = await env.DB.prepare('SELECT device, slot, choice, wager, answer_id, counted FROM plays WHERE day = ? AND device = ? AND slot = ?')
    .bind(n, device, body.slot)
    .first<PlayRow & { counted: number }>();
  if (!play) throw new HttpError(409, 'prompt not started');
  if (play.answer_id) throw new HttpError(409, 'already answered');

  const prompt = dayContent(n).prompts[body.slot - 1];
  const match = matchAnswer(prompt, body.text, blockedFor(prompt));
  if (match.kind === 'invalid') return { status: 'invalid' };
  if (match.kind === 'confirm') return { status: 'confirm', suggestion: nameOf(prompt, match.id) };

  const update = await env.DB.prepare(
    'UPDATE plays SET answer_id = ?, answered_at = ? WHERE day = ? AND device = ? AND slot = ? AND answer_id IS NULL',
  )
    .bind(match.id, Date.now(), n, device, body.slot)
    .run();
  // Only count the answer once, and only when playing today's puzzle.
  if (update.meta.changes === 1 && play.counted) {
    const stmts = [
      env.DB.prepare('INSERT INTO counts (day, slot, answer_id, n) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1')
        .bind(n, body.slot, match.id),
    ];
    if (play.choice) {
      stmts.push(
        env.DB.prepare('INSERT INTO choices (day, choice, n) VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1').bind(n, play.choice),
      );
    }
    await env.DB.batch(stmts);
  }
  return {
    status: 'ok',
    corrected: match.kind === 'fixed' ? nameOf(prompt, match.id) : null,
    state: await dayState(env, n, device),
  };
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === '/api/day' && request.method === 'GET') {
        const device = checkDevice(url.searchParams.get('device'));
        const n = url.searchParams.has('n') ? checkDay(env, Number(url.searchParams.get('n'))) : todayNumber(env);
        return json(await dayState(env, n, device));
      }
      if (url.pathname === '/api/start' && request.method === 'POST') {
        return json(await handleStart(env, await request.json()));
      }
      if (url.pathname === '/api/answer' && request.method === 'POST') {
        return json(await handleAnswer(env, await request.json()));
      }
      return json({ error: 'not found' }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      if (e instanceof SyntaxError) return json({ error: 'bad request' }, 400);
      console.error(e);
      return json({ error: 'server error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

// Everything about the player is kept in this browser: no accounts.
const DEVICE_KEY = 'hoh.device';
const HISTORY_KEY = 'hoh.history';
const SEEN_HELP_KEY = 'hoh.seenHelp';

export function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export interface HistoryEntry {
  total: number;
  live: boolean; // played on the day itself (counts for streaks)
}

export function history(): Record<number, HistoryEntry> {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function recordFinish(n: number, total: number, live: boolean) {
  const h = history();
  const prev = h[n];
  h[n] = { total, live: live || (prev?.live ?? false) };
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
}

/** Consecutive days played on the day, ending today (or yesterday if today isn't done yet). */
export function streaks(todayN: number): { current: number; best: number } {
  const h = history();
  const live = (n: number) => h[n]?.live === true;
  let current = 0;
  let n = live(todayN) ? todayN : todayN - 1;
  while (live(n)) {
    current++;
    n--;
  }
  let best = 0;
  let run = 0;
  for (let i = 1; i <= todayN; i++) {
    run = live(i) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current, best };
}

export const seenHelp = () => localStorage.getItem(SEEN_HELP_KEY) === '1';
export const markHelpSeen = () => localStorage.setItem(SEEN_HELP_KEY, '1');

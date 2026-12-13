import type { DayState } from '../../shared/api.ts';

const MODE_ICON = { crowd: '🐑', niche: '🏮' } as const;

function square(base: number): string {
  if (base >= 90) return '🟪';
  if (base >= 70) return '🟩';
  if (base >= 40) return '🟨';
  return '🟥';
}

/** Spoiler-free result line: mode and score tier per prompt, total, rank, streak. */
export function shareText(state: DayState, streak: number): string {
  const row = state.progress
    .map((p) => (p.target === 'choice' ? '🎲' : MODE_ICON[p.mode ?? 'crowd']) + (p.answer ? square(p.answer.base) : '⬛'))
    .join(' ');
  const rank = state.percentile !== null && state.isToday ? ` · top ${Math.max(1, 100 - state.percentile)}%` : '';
  const fire = streak > 0 ? ` · 🔥${streak}` : '';
  return `Herd or Hermit #${state.n}\n${row}\n${state.total} pts${rank}${fire}\n${location.origin}`;
}

export async function share(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text });
      return 'shared';
    }
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

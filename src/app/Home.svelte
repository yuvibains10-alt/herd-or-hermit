<script lang="ts">
  import type { DayState } from '../shared/api.ts';
  import type { HistoryEntry } from './lib/storage.ts';
  import { sfx } from './lib/sound.ts';

  let {
    day,
    streak,
    played,
    onPlay,
    onHelp,
  }: {
    day: DayState;
    streak: { current: number; best: number };
    played: Record<number, HistoryEntry>;
    onPlay: (n?: number) => void;
    onHelp: () => void;
  } = $props();

  const todayDone = $derived(day.progress.length === 5 && day.progress.every((p) => p.answer));
  const started = $derived(day.progress.length > 0);
  const archive = $derived(Array.from({ length: day.todayN - 1 }, (_, i) => day.todayN - 1 - i));
</script>

<section class="hero rise">
  <div class="emblem">
    <button class="emoji sheep" onclick={sfx.baa} aria-label="Baa">🐑</button>
    <button class="emoji lantern" onclick={sfx.chime} aria-label="Chime">🏮</button>
  </div>
  <h1>Herd <span class="or">or</span> Hermit</h1>
  <p class="tag">Five questions a day. Sometimes you want the answer everyone gives. Sometimes you want the one nobody does.</p>
</section>

<section class="card stack rise" style="animation-delay: 0.08s">
  <div class="row">
    <div class="grow">
      <div class="label">Today</div>
      <div class="display big">#{day.todayN}</div>
    </div>
    <div class="stat">
      <div class="display big">🔥 {streak.current}</div>
      <div class="label">streak · best {streak.best}</div>
    </div>
  </div>
  <button class="play" onclick={() => (sfx.tap(), onPlay())}>
    {todayDone ? "See today's result" : started ? 'Continue' : 'Play today'}
  </button>
  <button class="link" onclick={onHelp}>How to play</button>
</section>

{#if archive.length}
  <section class="card archive rise" style="animation-delay: 0.16s">
    <h3>Past days</h3>
    <p class="muted small">Replays don't change anyone's scores or your streak.</p>
    <ul>
      {#each archive as n}
        <li>
          <button class="ghost" onclick={() => onPlay(n)}>
            #{n}
            {#if played[n]}<span class="done">{played[n].total} pts</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .hero { text-align: center; color: #fff; padding: 2.5rem 0 1.5rem; }
  .emblem { display: flex; justify-content: center; gap: 0.5rem; }
  .emoji { font-size: 3.4rem; background: none; box-shadow: none; padding: 0.2rem; }
  .emoji:active:not(:disabled) { transform: scale(0.85); box-shadow: none; }
  h1 { animation: pop-in 0.7s 0.1s cubic-bezier(0.2, 0.9, 0.3, 1.3) both; text-shadow: 0 4px 24px rgba(0, 0, 0, 0.3); }
  .sheep { animation: bob 3s ease-in-out infinite; display: inline-block; }
  .lantern { animation: glow 3s ease-in-out infinite; display: inline-block; }
  h1 { font-size: 2.8rem; margin: 0.3rem 0; }
  .or { font-style: italic; font-weight: 600; opacity: 0.75; font-size: 0.7em; }
  .tag { max-width: 22rem; margin: 0 auto; opacity: 0.9; line-height: 1.45; }
  .label { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  .big { font-size: 2rem; font-weight: 800; }
  .stat { text-align: right; }
  .play { width: 100%; font-size: 1.15rem; padding: 1.05rem; background: linear-gradient(90deg, #3d8a4a, #6b5bd6 55%, #f3b34c); color: #fff; box-shadow: 0 5px 0 #3a2f8f; animation: breathe 2.6s ease-in-out infinite; }
  @keyframes breathe { 50% { transform: scale(1.03); } }
  .archive { margin-top: 1rem; }
  .archive h3 { margin: 0; }
  .small { font-size: 0.85rem; margin: 0.25rem 0 0.75rem; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; }
  ul button { width: 100%; padding: 0.6rem; color: var(--ink); display: flex; flex-direction: column; align-items: center; }
  .done { font-size: 0.75rem; color: var(--good); font-weight: 500; }
  @keyframes bob { 50% { transform: translateY(-6px) rotate(-4deg); } }
  @keyframes glow { 50% { filter: drop-shadow(0 0 10px #f3b34c); } }
</style>

<script lang="ts">
  import type { DayState } from '../shared/api.ts';
  import { share, shareText } from './lib/share.ts';

  let { day, streak, onHome }: { day: DayState; streak: { current: number; best: number }; onHome: () => void } = $props();

  let shared = $state('');
  let now = $state(Date.now());
  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(t);
  });

  const left = $derived(Math.max(0, Date.parse(day.nextResetAt) - now));
  const clock = $derived(
    [left / 3_600_000, (left / 60_000) % 60, (left / 1000) % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':'),
  );
  const text = $derived(shareText(day, day.isToday ? streak.current : 0));

  async function doShare() {
    const r = await share(text);
    shared = r === 'copied' ? 'Copied to clipboard' : r === 'shared' ? 'Shared' : "Couldn't share. Copy it below.";
  }
</script>

<section class="hero rise">
  <div class="label">Herd or Hermit #{day.n}</div>
  <div class="display total">{day.total}</div>
  <div>points</div>
  {#if day.percentile !== null && day.isToday}
    <p class="rank">Better than {day.percentile}% of today's {day.players} {day.players === 1 ? 'player' : 'players'}</p>
  {/if}
  {#if !day.final && day.isToday}<p class="note">Live score. It locks in at midnight UK time.</p>{/if}
</section>

<section class="card stack rise" style="animation-delay: 0.1s">
  <ol class="rows">
    {#each day.progress as p}
      <li>
        <span class="icon">{p.target === 'choice' ? '🎲' : ''}{p.mode === 'niche' ? '🏮' : '🐑'}</span>
        <span class="grow">
          <span class="q">{p.question}</span>
          <b>{p.answer?.name}</b> <span class="muted">· {p.answer?.tier}</span>
        </span>
        <span class="pts">
          {p.answer?.points}
          {#if p.wager}<small class:good={(p.answer?.wagerResult ?? 0) > 0} class:bad={(p.answer?.wagerResult ?? 0) < 0}>
              {(p.answer?.wagerResult ?? 0) > 0 ? '+' : ''}{p.answer?.wagerResult}</small
            >{/if}
        </span>
      </li>
    {/each}
  </ol>
  <pre class="share">{text}</pre>
  <button onclick={doShare}>Share result</button>
  {#if shared}<p class="center muted small">{shared}</p>{/if}
</section>

<section class="next rise" style="animation-delay: 0.2s">
  {#if day.isToday}
    <div class="label">Next puzzle in</div>
    <div class="display clock">{clock}</div>
    <div>🔥 {streak.current} day streak · best {streak.best}</div>
  {/if}
  <button class="ghost home" onclick={onHome}>Home</button>
</section>

<style>
  .hero, .next { text-align: center; color: #fff; padding: 1.5rem 0; }
  .label { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.8; }
  .total { font-size: 4.5rem; font-weight: 800; line-height: 1; margin-top: 0.4rem; }
  .rank { font-family: 'Fraunces', Georgia, serif; font-size: 1.2rem; margin: 0.8rem 0 0; }
  .note { opacity: 0.75; font-size: 0.85rem; margin: 0.3rem 0 0; }
  .rows { list-style: none; padding: 0; margin: 0; }
  .rows li { display: flex; gap: 0.6rem; align-items: center; padding: 0.55rem 0; border-bottom: 1px solid var(--line); }
  .rows .icon { width: 2.4rem; text-align: center; }
  .rows .q { display: block; font-size: 0.8rem; color: var(--muted); }
  .pts { font-weight: 800; text-align: right; display: flex; flex-direction: column; }
  .pts small { font-weight: 600; }
  .good { color: var(--good); }
  .bad { color: var(--bad); }
  .share { background: #f3efe2; border-radius: 12px; padding: 0.8rem; font-size: 1rem; white-space: pre-wrap; margin: 0; font-family: inherit; }
  .small { font-size: 0.85rem; margin: 0; }
  .clock { font-size: 2.4rem; font-weight: 800; margin: 0.2rem 0; }
  .home { color: #fff; border-color: rgba(255, 255, 255, 0.4); margin-top: 1rem; }
</style>

<script lang="ts">
  import type { DayState } from '../shared/api.ts';
  import { share, shareText } from './lib/share.ts';
  import { confetti, countUp } from './lib/fx.ts';
  import { sfx } from './lib/sound.ts';

  let { day, streak, onHome }: { day: DayState; streak: { current: number; best: number }; onHome: () => void } = $props();

  let shared = $state('');
  let now = $state(Date.now());
  let tab = $state(1);
  let query = $state('');
  let showAll = $state(false);

  $effect(() => {
    const t = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(t);
  });

  // A little celebration when the results land.
  $effect(() => {
    const good = (day.percentile ?? 0) >= 60 || day.total >= day.startingBank * 3;
    const timers = [setTimeout(() => sfx.fanfare(), 300)];
    if (good) timers.push(setTimeout(() => confetti(120), 900));
    return () => timers.forEach(clearTimeout);
  });

  const left = $derived(Math.max(0, Date.parse(day.nextResetAt) - now));
  const clock = $derived(
    [left / 3_600_000, (left / 60_000) % 60, (left / 1000) % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':'),
  );
  const text = $derived(shareText(day, day.isToday ? streak.current : 0));

  const table = $derived(day.tables?.find((t) => t.slot === tab) ?? null);
  const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const ranked = $derived(table ? table.rows.map((r, i) => ({ ...r, rank: i + 1 })) : []);
  const filtered = $derived(query.trim() ? ranked.filter((r) => clean(r.name).includes(clean(query))) : ranked);
  const visible = $derived(query.trim() || showAll ? filtered : filtered.slice(0, 10));
  const myRow = $derived(ranked.find((r) => r.mine));
  const maxPct = $derived(ranked[0]?.pct || 1);

  function openTab(slot: number) {
    sfx.tap();
    tab = slot;
    query = '';
    showAll = false;
  }

  async function doShare() {
    sfx.confirm();
    const r = await share(text);
    shared = r === 'copied' ? 'Copied to clipboard' : r === 'shared' ? 'Shared' : "Couldn't share. Copy it below.";
  }
</script>

<section class="hero">
  <div class="label">Herd or Hermit #{day.n}</div>
  <div class="display total"><span use:countUp={{ to: day.total, from: 0, ms: 1600, delay: 200, ticks: true }}>0</span></div>
  <div class="pts">points</div>
  {#if day.percentile !== null && day.isToday}
    <p class="rank pop" style="--d: 1.6s">Better than {day.percentile}% of today's {day.players} {day.players === 1 ? 'player' : 'players'}</p>
  {/if}
  {#if !day.final && day.isToday}<p class="note pop" style="--d: 1.8s">Live score. It locks in at midnight UK time.</p>{/if}
</section>

<section class="card stack rise" style="animation-delay: 0.15s">
  <ol class="rows">
    {#each day.progress as p, i}
      <li class="pop" style="--d: {0.3 + i * 0.12}s">
        <span class="icon">{p.target === 'choice' ? '🎲' : ''}{p.mode === 'niche' ? '🏮' : '🐑'}</span>
        <span class="grow">
          <span class="q">{p.question}</span>
          <b>{p.answer?.name}</b> <span class="tier tier-{p.answer?.tier.toLowerCase()}">{p.answer?.tier}</span>
        </span>
        <span class="pts-col">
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

{#if day.tables}
  <section class="card stack rise answers" style="animation-delay: 0.3s">
    <h3>What everyone said</h3>
    <div class="tabs" role="tablist">
      {#each day.tables as t}
        <button class="tab" class:on={tab === t.slot} role="tab" aria-selected={tab === t.slot} onclick={() => openTab(t.slot)}>{t.slot}</button>
      {/each}
    </div>
    {#if table}
      <div class="question">{table.question}</div>
      <input class="search" type="search" placeholder="Search {table.rows.length} answers" bind:value={query} aria-label="Search answers" />
      {#if myRow && !query.trim()}
        <p class="muted small">Your answer, <b>{myRow.name}</b>, ranked #{myRow.rank} of {ranked.length}.</p>
      {/if}
      <ol class="table">
        {#each visible as r (r.name)}
          <li class:mine={r.mine}>
            <span class="pos">{r.rank}</span>
            <span class="name">{r.name}</span>
            <span class="bar"><span style="width: {Math.max(2, (r.pct / maxPct) * 100)}%"></span></span>
            <span class="pct">{r.pct}%</span>
          </li>
        {:else}
          <li class="empty">No answer on the list matches “{query}”.</li>
        {/each}
      </ol>
      {#if !query.trim() && !showAll && filtered.length > 10}
        <button class="ghost" onclick={() => (showAll = true)}>Show all {filtered.length} answers</button>
      {/if}
    {/if}
  </section>
{/if}

<section class="next rise" style="animation-delay: 0.45s">
  {#if day.isToday}
    <div class="label">Next puzzle in</div>
    <div class="display clock">{clock}</div>
    <div>🔥 {streak.current} day streak · best {streak.best}</div>
  {/if}
  <button class="ghost home" onclick={onHome}>Home</button>
</section>

<style>
  .hero, .next { text-align: center; color: #fff; padding: 1.5rem 0; text-shadow: 0 2px 12px rgba(0, 0, 0, 0.3); }
  .label { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.85; }
  .total { font-size: 5rem; font-weight: 800; line-height: 1; margin-top: 0.4rem; animation: pop-in 0.6s both; }
  .pts { opacity: 0.85; }
  .rank { font-family: 'Fraunces', Georgia, serif; font-size: 1.25rem; margin: 0.8rem 0 0; }
  .note { opacity: 0.75; font-size: 0.85rem; margin: 0.3rem 0 0; }
  .pop { animation: pop-in 0.45s var(--d, 0s) cubic-bezier(0.2, 0.9, 0.3, 1.3) both; }
  .rows { list-style: none; padding: 0; margin: 0; }
  .rows li { display: flex; gap: 0.6rem; align-items: center; padding: 0.6rem 0; border-bottom: 1px solid var(--line); }
  .rows .icon { width: 2.4rem; text-align: center; font-size: 1.2rem; }
  .rows .q { display: block; font-size: 0.8rem; color: var(--muted); }
  .tier { font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; padding: 0.15rem 0.45rem; border-radius: 6px; margin-left: 0.2rem; }
  .tier-common { color: #6b6b6b; background: #f0f0f0; }
  .tier-uncommon { color: #23683b; background: #dceee0; }
  .tier-rare { color: #2952a3; background: #dbe6fb; }
  .tier-mythic { color: #6b2fa8; background: #ecdcfb; }
  .tier-unique { color: #7a4a00; background: #f6d58e; }
  .pts-col { font-weight: 800; text-align: right; display: flex; flex-direction: column; }
  .pts-col small { font-weight: 600; }
  .good { color: var(--good); }
  .bad { color: var(--bad); }
  .share { background: #f3efe2; border-radius: 14px; padding: 0.9rem; font-size: 1rem; white-space: pre-wrap; margin: 0; font-family: inherit; }
  .small { font-size: 0.85rem; margin: 0; }

  .answers { margin-top: 1rem; }
  .answers h3 { margin: 0; font-size: 1.4rem; }
  .tabs { display: flex; gap: 0.4rem; }
  .tab { flex: 1; padding: 0.55rem 0; background: #f3efe2; color: var(--ink); box-shadow: 0 3px 0 var(--line); }
  .tab.on { background: var(--accent); color: var(--accent-ink); box-shadow: 0 3px 0 var(--accent-shadow); }
  .question { font-family: 'Fraunces', Georgia, serif; font-size: 1.15rem; font-weight: 600; }
  .search { width: 100%; font: inherit; padding: 0.75rem 1rem; border-radius: 14px; border: 2px solid var(--line); background: #fff; }
  .search:focus { outline: none; border-color: var(--accent); }
  .table { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 4px; }
  .table li { display: grid; grid-template-columns: 2.2rem 1fr 4.5rem 3.4rem; align-items: center; gap: 0.4rem; padding: 0.4rem 0.5rem; border-radius: 10px; font-size: 0.95rem; animation: pop-in 0.3s both; }
  .table li:nth-child(odd) { background: #f8f4ea; }
  .table li.mine { background: #fff1c9; outline: 2px solid #f3b34c; font-weight: 700; }
  .table .pos { color: var(--muted); font-size: 0.8rem; font-variant-numeric: tabular-nums; }
  .table .bar { height: 8px; border-radius: 99px; background: #eee6d3; overflow: hidden; }
  .table .bar span { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #86c46a, #3d8a4a); }
  .table .pct { text-align: right; font-variant-numeric: tabular-nums; }
  .table .empty { display: block; color: var(--muted); text-align: center; background: none; }

  .clock { font-size: 2.6rem; font-weight: 800; margin: 0.2rem 0; font-variant-numeric: tabular-nums; }
  .home { color: #fff; background: rgba(255, 255, 255, 0.15); border-color: rgba(255, 255, 255, 0.4); margin-top: 1rem; }
</style>

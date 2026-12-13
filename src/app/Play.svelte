<script lang="ts">
  import type { DayState, SlotProgress } from '../shared/api.ts';
  import type { Mode } from '../shared/engine.ts';
  import { answerSlot, startSlot } from './lib/api.ts';

  let {
    day,
    onUpdate,
    onMode,
    onDone,
    onHome,
  }: {
    day: DayState;
    onUpdate: (s: DayState) => void;
    onMode: (m: Mode | null) => void;
    onDone: () => void;
    onHome: () => void;
  } = $props();

  type Phase = 'flip' | 'choose' | 'wager';

  const MODE_TEXT: Record<Mode, { name: string; icon: string; goal: string }> = {
    crowd: { name: 'Herd', icon: '🐑', goal: 'Give the answer most people give.' },
    niche: { name: 'Hermit', icon: '🏮', goal: 'Give a real answer almost nobody gives.' },
  };

  let revealSlot = $state<number | null>(null);
  let phase = $state<Phase>('flip');
  let choice = $state<Mode | null>(null);
  let wager = $state(0);
  let text = $state('');
  let busy = $state(false);
  let message = $state('');
  let shaking = $state(false);
  let suggestion = $state<string | null>(null);
  let corrected = $state<string | null>(null);

  const pending = $derived(day.progress.find((p) => !p.answer) ?? null);
  const revealed = $derived(revealSlot ? day.progress.find((p) => p.slot === revealSlot) ?? null : null);
  const nextSlot = $derived(day.progress.length + 1);
  const info = $derived(day.slots[(pending?.slot ?? revealed?.slot ?? nextSlot) - 1]);

  // Tell the page which world to paint: meadow, night sky, or dusk while undecided.
  $effect(() => {
    if (revealed) onMode(revealed.mode);
    else if (pending) onMode(pending.mode);
    else if (info?.target === 'choice') onMode(choice);
    else onMode(info?.target === 'crowd' || info?.target === 'niche' ? info.target : null);
  });

  function snap(v: number) {
    return Math.min(day.wagerCap, Math.max(0, Math.round(v / 5) * 5));
  }

  function toWager() {
    wager = snap(day.wagerCap / 4);
    phase = 'wager';
  }

  async function lockWager() {
    busy = true;
    message = '';
    try {
      onUpdate(await startSlot(day.n, nextSlot, wager, choice ?? undefined));
      text = '';
    } catch (e) {
      message = (e as Error).message;
    } finally {
      busy = false;
    }
  }

  function nope(msg: string) {
    message = msg;
    shaking = false;
    requestAnimationFrame(() => (shaking = true));
  }

  async function submit(value = text) {
    if (!pending || !value.trim() || busy) return;
    busy = true;
    message = '';
    suggestion = null;
    try {
      const res = await answerSlot(day.n, pending.slot, value);
      if (res.status === 'invalid') nope(`"${value.trim()}" isn't on our list. Try again.`);
      else if (res.status === 'confirm') suggestion = res.suggestion;
      else {
        corrected = res.corrected;
        revealSlot = pending.slot;
        onUpdate(res.state);
      }
    } catch (e) {
      const msg = (e as Error).message;
      nope(msg === 'slow down' ? 'Slow down a moment.' : msg);
    } finally {
      busy = false;
    }
  }

  function next() {
    const last = revealSlot === 5;
    revealSlot = null;
    corrected = null;
    choice = null;
    phase = 'flip';
    if (last) onDone();
  }

  function share(p: SlotProgress) {
    const a = p.answer!;
    if (a.pct >= 10) return `You and ${a.pct}% of players`;
    if (a.sameCount <= 1 && a.pct < 1) return 'Hardly anyone said this';
    return `Only ${a.pct}% of players said this`;
  }

  const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);
  const focus = (el: HTMLInputElement) => el.focus();
</script>

<header class="bar">
  <button class="link home-link" onclick={onHome}>← Home</button>
  <div class="dots" aria-label="Progress">
    {#each day.slots as s}
      <span class:done={day.progress.some((p) => p.slot === s.slot && p.answer)} class:now={s.slot === info?.slot}></span>
    {/each}
  </div>
  <div class="score"><span class="display">{day.total}</span> pts</div>
</header>

{#if !day.isToday}
  <p class="replay">Replaying #{day.n}. This won't change anyone's scores.</p>
{/if}

{#if revealed?.answer}
  {@const a = revealed.answer}
  <section class="card stack rise reveal">
    <div class="row">
      <div class="grow">
        <div class="label">{MODE_TEXT[revealed.mode ?? 'crowd'].icon} {MODE_TEXT[revealed.mode ?? 'crowd'].name} · {revealed.question}</div>
        <h2>{a.name}</h2>
        {#if corrected}<div class="muted small">Corrected to {corrected}</div>{/if}
      </div>
      <span class="tier tier-{a.tier.toLowerCase()}">{a.tier}</span>
    </div>
    <p class="headline">{share(revealed)}</p>

    <ol class="bars">
      {#each a.top as t, i}
        <li class:mine={t.mine} style="--w: {Math.max(3, (t.pct / a.top[0].pct) * 100)}%; --d: {i * 70}ms">
          <span class="fill"></span>
          <span class="name">{t.name}</span>
          <span class="pct">{t.pct}%</span>
        </li>
      {/each}
    </ol>

    <div class="tally">
      <div><span>Answer</span><b>{a.base}{revealed.target === 'choice' ? ' × 2' : ''}{a.brave ? ' + 20% brave pick' : ''}</b></div>
      {#if revealed.wager}
        <div><span>Wager of {revealed.wager}</span><b class:good={a.wagerResult > 0} class:bad={a.wagerResult < 0}>{signed(a.wagerResult)}</b></div>
      {/if}
      <div class="total"><span>Total</span><b>{a.totalAfter}</b></div>
    </div>
    {#if !day.final}<p class="muted small">Scores are live and lock in at midnight UK time.</p>{/if}
    <button onclick={next}>{revealed.slot === 5 ? 'See my results' : 'Next question'}</button>
  </section>
{:else if pending}
  <section class="card stack rise">
    <div class="label">{MODE_TEXT[pending.mode ?? 'crowd'].icon} {MODE_TEXT[pending.mode ?? 'crowd'].name} · wager {pending.wager}</div>
    <h2 class="question">{pending.question}</h2>
    <p class="muted goal">{MODE_TEXT[pending.mode ?? 'crowd'].goal}</p>
    <form
      class:shake={shaking}
      onsubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <input
        bind:value={text}
        use:focus
        maxlength="80"
        placeholder="Type your answer"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-label="Your answer"
      />
      <button disabled={busy || !text.trim()}>Go</button>
    </form>
    {#if suggestion}
      <div class="confirm rise">
        <span>Did you mean <b>{suggestion}</b>?</span>
        <div class="row">
          <button onclick={() => submit(suggestion!)}>Yes</button>
          <button class="ghost" onclick={() => (suggestion = null)}>No</button>
        </div>
      </div>
    {/if}
    {#if message}<p class="message">{message}</p>{/if}
  </section>
{:else if info}
  {#if phase === 'flip'}
    {#key info.slot}
      <section class="flip-scene">
        <div class="flip-card">
          <div class="face front display">{info.slot}</div>
          <div class="face back target-{info.target}">
            <div class="kicker">Question {info.slot} of 5</div>
            {#if info.target === 'choice'}
              <div class="icon">🎲</div>
              <h2>Your call</h2>
              <p>Pick Herd or Hermit before you see the question. Double points, and a 20% bonus if you pick the one fewer players chose.</p>
            {:else}
              <div class="icon">{MODE_TEXT[info.target].icon}</div>
              <h2>{MODE_TEXT[info.target].name}</h2>
              <p>{MODE_TEXT[info.target].goal}</p>
            {/if}
            <button onclick={() => (info.target === 'choice' ? (phase = 'choose') : toWager())}>Got it</button>
          </div>
        </div>
      </section>
    {/key}
  {:else if phase === 'choose'}
    <section class="card stack rise center">
      <div class="label">Question 5 · Your call · hint: {info.hint}</div>
      <h2>Herd or Hermit?</h2>
      <div class="choices">
        {#each ['crowd', 'niche'] as const as m}
          <button class="choice" class:picked={choice === m} onclick={() => (choice = m)}>
            <span class="icon">{MODE_TEXT[m].icon}</span>
            <b>{MODE_TEXT[m].name}</b>
            <small>{MODE_TEXT[m].goal}</small>
          </button>
        {/each}
      </div>
      <button disabled={!choice} onclick={toWager}>Lock in {choice ? MODE_TEXT[choice].name : ''}</button>
    </section>
  {:else}
    <section class="card stack rise">
      <div class="label">The hint</div>
      <h2 class="hint">{info.hint}</h2>
      <p class="muted">How confident are you? Stake points before you see the question. Score 50 to break even, 100 to double your stake, 0 to lose it.</p>
      <div class="wager">
        <div class="display amount">{wager}</div>
        <input type="range" min="0" max={day.wagerCap} step="5" bind:value={wager} aria-label="Wager" />
        <div class="row presets">
          <button class="ghost" onclick={() => (wager = 0)}>None</button>
          <button class="ghost" onclick={() => (wager = snap(day.wagerCap / 4))}>¼</button>
          <button class="ghost" onclick={() => (wager = snap(day.wagerCap / 2))}>½</button>
          <button class="ghost" onclick={() => (wager = day.wagerCap)}>All in</button>
        </div>
      </div>
      <button disabled={busy} onclick={lockWager}>Stake {wager} and show the question</button>
      {#if message}<p class="message">{message}</p>{/if}
    </section>
  {/if}
{/if}

<style>
  .bar { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem; color: inherit; }
  :global(body.mode-niche) .bar, :global(body:not(.mode-crowd)) .bar { color: #fff; }
  .home-link { color: inherit; opacity: 0.85; }
  .dots { flex: 1; display: flex; justify-content: center; gap: 6px; }
  .dots span { width: 10px; height: 10px; border-radius: 50%; background: currentColor; opacity: 0.25; transition: all 0.3s; }
  .dots span.done { opacity: 0.9; }
  .dots span.now { opacity: 1; transform: scale(1.35); }
  .score .display { font-size: 1.3rem; font-weight: 800; }
  .replay { color: #fff; opacity: 0.85; font-size: 0.85rem; text-align: center; margin: -0.4rem 0 0.8rem; }
  .label { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  h2 { margin: 0.2rem 0; font-size: 1.8rem; }
  .question { font-size: 1.7rem; line-height: 1.2; }
  .hint { font-size: 2.2rem; }
  .goal { margin: 0; }
  .small { font-size: 0.85rem; }
  form { display: flex; gap: 0.5rem; }
  input:not([type]) {
    flex: 1; font: inherit; font-size: 1.15rem; padding: 0.85rem 1rem; border-radius: 14px;
    border: 2px solid var(--line); background: #fff; color: var(--ink); min-width: 0;
  }
  input:not([type]):focus { outline: none; border-color: var(--accent); }
  .message { color: var(--bad); margin: 0; font-weight: 500; }
  .confirm { background: #f3efe2; border-radius: 14px; padding: 0.8rem; display: flex; flex-direction: column; gap: 0.6rem; }

  /* Target card flip */
  .flip-scene { perspective: 1200px; margin-top: 1rem; }
  .flip-card { position: relative; height: 22rem; transform-style: preserve-3d; animation: flip 0.9s 0.2s cubic-bezier(0.3, 1.3, 0.5, 1) both; }
  .face { position: absolute; inset: 0; border-radius: var(--radius); backface-visibility: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1.5rem; text-align: center; box-shadow: 0 16px 50px rgba(0, 0, 0, 0.25); }
  .front { background: repeating-linear-gradient(45deg, #2a3358, #2a3358 12px, #323d68 12px, #323d68 24px); color: #fff; font-size: 5rem; }
  .back { transform: rotateY(180deg); background: var(--card); gap: 0.4rem; }
  .back .icon { font-size: 4rem; }
  .back p { max-width: 20rem; color: var(--muted); }
  .back.target-crowd { background: linear-gradient(180deg, #fffdf6, #e5f3d6); }
  .back.target-niche { background: linear-gradient(180deg, #1d2547, #0f1430); color: #fff; }
  .back.target-niche p { color: #c9cbe0; }
  .back.target-choice { background: linear-gradient(135deg, #e5f3d6 0%, #fffdf6 50%, #1d2547 50.5%, #0f1430 100%); }
  .kicker { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.7; }
  @keyframes flip { from { transform: rotateY(0); } to { transform: rotateY(180deg); } }

  .choices { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; }
  .choice { display: flex; flex-direction: column; gap: 0.2rem; align-items: center; border-radius: 16px; padding: 1rem 0.6rem; background: #f3efe2; color: var(--ink); border: 2px solid transparent; }
  .choice .icon { font-size: 2.2rem; }
  .choice small { color: var(--muted); font-weight: 400; }
  .choice.picked { border-color: var(--accent); background: #fff; }

  .wager { text-align: center; }
  .amount { font-size: 3rem; font-weight: 800; }
  input[type='range'] { width: 100%; accent-color: var(--accent); }
  .presets { justify-content: center; margin-top: 0.5rem; }
  .presets button { padding: 0.45rem 0.9rem; color: var(--ink); }

  .headline { font-family: 'Fraunces', Georgia, serif; font-size: 1.25rem; margin: 0; }
  .tier { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; padding: 0.35rem 0.7rem; border-radius: 999px; }
  .tier-common { background: #e6e6e6; color: #444; }
  .tier-uncommon { background: #dceee0; color: #23683b; }
  .tier-rare { background: #dbe6fb; color: #2952a3; }
  .tier-mythic { background: #ecdcfb; color: #6b2fa8; }
  .tier-unique { background: linear-gradient(90deg, #f3b34c, #f6d58e); color: #4a3000; }

  .bars { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
  .bars li { position: relative; display: flex; justify-content: space-between; padding: 0.45rem 0.7rem; border-radius: 10px; background: #f3efe2; overflow: hidden; font-size: 0.95rem; }
  .bars .fill { position: absolute; inset: 0 auto 0 0; width: var(--w); background: rgba(61, 122, 70, 0.22); transform-origin: left; animation: grow 0.7s var(--d) ease-out both; }
  .bars li.mine { outline: 2px solid var(--accent); font-weight: 700; }
  .bars li.mine .fill { background: rgba(243, 179, 76, 0.5); }
  .bars .name, .bars .pct { position: relative; }
  @keyframes grow { from { transform: scaleX(0); } }

  .tally { border-top: 1px dashed var(--line); padding-top: 0.6rem; }
  .tally div { display: flex; justify-content: space-between; padding: 0.15rem 0; }
  .tally .total { font-size: 1.15rem; }
  .good { color: var(--good); }
  .bad { color: var(--bad); }
</style>

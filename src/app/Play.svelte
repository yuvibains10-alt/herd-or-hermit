<script lang="ts">
  import type { DayState } from '../shared/api.ts';
  import type { Mode } from '../shared/engine.ts';
  import { answerSlot, startSlot } from './lib/api.ts';
  import { buzz, sfx } from './lib/sound.ts';
  import { confetti, countUp, floatText } from './lib/fx.ts';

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
  let settled = $state(false);
  let scoreEl = $state<HTMLElement>();

  const pending = $derived(day.progress.find((p) => !p.answer) ?? null);
  const revealed = $derived(revealSlot ? (day.progress.find((p) => p.slot === revealSlot) ?? null) : null);
  const nextSlot = $derived(day.progress.length + 1);
  const info = $derived(day.slots[(pending?.slot ?? revealed?.slot ?? nextSlot) - 1]);
  const totalBefore = $derived(
    revealed ? (revealed.slot === 1 ? day.startingBank : (day.progress[revealed.slot - 2]?.answer?.totalAfter ?? day.startingBank)) : day.total,
  );

  const shownTotal = $derived(revealed?.answer && !settled ? totalBefore : day.total);

  // Paint the world: meadow, night sky, or dusk while undecided.
  $effect(() => {
    if (revealed) onMode(revealed.mode);
    else if (pending) onMode(pending.mode);
    else if (info?.target === 'choice') onMode(choice);
    else onMode(info?.target === 'crowd' || info?.target === 'niche' ? info.target : null);
  });

  // Sounds for the target card: a whoosh as it turns, then the world's own sound.
  $effect(() => {
    if (phase !== 'flip' || pending || revealed || !info) return;
    const target = info.target;
    sfx.flip();
    const t = setTimeout(() => (target === 'crowd' ? sfx.baa() : target === 'niche' ? sfx.chime() : sfx.confirm()), 650);
    return () => clearTimeout(t);
  });

  // Reveal: score sound, wager sound, confetti for great answers, then roll the header total.
  $effect(() => {
    const a = revealed?.answer;
    if (!a) return;
    settled = false;
    const timers = [
      setTimeout(() => sfx.score(a.base), 350),
      setTimeout(() => {
        if (!revealed?.wager) return;
        if (a.wagerResult > 0) sfx.coins();
        else if (a.wagerResult < 0) sfx.lose();
      }, 1100),
      setTimeout(() => {
        if (scoreEl) {
          const delta = a.totalAfter - totalBefore;
          floatText(scoreEl, delta >= 0 ? `+${delta}` : `${delta}`, delta >= 0 ? '#2f8f52' : '#d0473a');
        }
        settled = true;
      }, 1500),
    ];
    if (a.base >= 90) timers.push(setTimeout(() => confetti(90), 500));
    if (a.base >= 90) buzz([30, 40, 30]);
    return () => timers.forEach(clearTimeout);
  });

  function snap(v: number) {
    return Math.min(day.wagerCap, Math.max(0, Math.round(v / 5) * 5));
  }

  function toWager() {
    sfx.tap();
    wager = snap(day.wagerCap / 4);
    phase = 'wager';
  }

  function setWager(v: number) {
    if (v !== wager) sfx.tick();
    wager = v;
  }

  function pick(m: Mode) {
    choice = m;
    if (m === 'crowd') sfx.baa();
    else sfx.chime();
  }

  async function lockWager() {
    busy = true;
    message = '';
    try {
      sfx.lock();
      buzz(20);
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
    sfx.wrong();
    buzz([40, 30, 40]);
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
      else if (res.status === 'confirm') {
        sfx.confirm();
        suggestion = res.suggestion;
      } else {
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
    sfx.tap();
    const last = revealSlot === 5;
    revealSlot = null;
    corrected = null;
    choice = null;
    phase = 'flip';
    if (last) onDone();
  }

  function shareLine(pct: number) {
    if (pct >= 10) return { lead: 'You and', tail: 'of players' };
    return { lead: 'Only', tail: 'of players said this' };
  }

  const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);
  const focus = (el: HTMLInputElement) => el.focus();
  const coins = $derived(day.wagerCap ? Math.ceil((wager / day.wagerCap) * 8) : 0);
</script>

<header class="bar">
  <button class="link home-link" onclick={onHome}>← Home</button>
  <div class="dots" aria-label="Progress">
    {#each day.slots as s}
      <span class:done={day.progress.some((p) => p.slot === s.slot && p.answer)} class:now={s.slot === info?.slot}></span>
    {/each}
  </div>
  <div class="score" bind:this={scoreEl}>
    <span class="display" use:countUp={{ to: shownTotal, from: totalBefore, ms: 700 }}>{shownTotal}</span> pts
  </div>
</header>

{#if !day.isToday}
  <p class="replay">Replaying #{day.n}. This won't change anyone's scores.</p>
{/if}

{#if revealed?.answer}
  {@const a = revealed.answer}
  {@const line = shareLine(a.pct)}
  {#key revealed.slot}
    <section class="card stack rise reveal">
      <div class="label">{MODE_TEXT[revealed.mode ?? 'crowd'].icon} {MODE_TEXT[revealed.mode ?? 'crowd'].name} · {revealed.question}</div>
      <div class="answer-row">
        <h2 class="answer">{a.name}</h2>
        <span class="stamp tier-{a.tier.toLowerCase()}">{a.tier}</span>
      </div>
      {#if corrected}<div class="muted small">We fixed a typo: {corrected}</div>{/if}

      <div class="big-pct">
        <span class="lead">{line.lead}</span>
        <span class="display pct"><span use:countUp={{ to: Math.round(a.pct * 10), ms: 900, delay: 150, format: (v) => String(v / 10) }}>0</span></span>
        <span class="tail">{line.tail}</span>
      </div>

      <div class="meter" class:hermit={revealed.mode === 'niche'}>
        <div class="fill" style="--w: {revealed.mode === 'niche' ? 100 - Math.min(100, a.pct * 3) : Math.min(100, a.pct * 3)}%"></div>
        <span class="end left">{revealed.mode === 'niche' ? 'Everyone' : 'Nobody'}</span>
        <span class="end right">{revealed.mode === 'niche' ? 'Only you' : 'Everyone'}</span>
      </div>

      <div class="tally">
        <div class="pop" style="--d: 0.5s">
          <span>Answer score</span>
          <b><span use:countUp={{ to: a.points, ms: 700, delay: 450, ticks: true }}>0</span>{revealed.target === 'choice' ? ` (${a.base} × 2${a.brave ? ' + brave 20%' : ''})` : ''}</b>
        </div>
        {#if revealed.wager}
          <div class="pop" style="--d: 1s">
            <span>Wager of {revealed.wager}</span>
            <b class:good={a.wagerResult > 0} class:bad={a.wagerResult < 0}>{signed(a.wagerResult)}</b>
          </div>
        {/if}
        <div class="total pop" style="--d: 1.4s"><span>Total</span><b>{a.totalAfter}</b></div>
      </div>
      {#if !day.final}<p class="muted small">Answer lists are revealed at the end. Scores are live until midnight UK time.</p>{/if}
      <button class="pop" style="--d: 1.5s" onclick={next}>{revealed.slot === 5 ? 'See my results' : 'Next question'}</button>
    </section>
  {/key}
{:else if pending}
  {#key pending.slot}
    <section class="card stack rise">
      <div class="label">{MODE_TEXT[pending.mode ?? 'crowd'].icon} {MODE_TEXT[pending.mode ?? 'crowd'].name} · staked {pending.wager}</div>
      <h2 class="question">
        {#each pending.question.split(' ') as word, i}<span class="word" style="--i: {i}">{word}</span>{' '}{/each}
      </h2>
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
          oninput={() => (message = '')}
        />
        <button disabled={busy || !text.trim()}>Go</button>
      </form>
      {#if suggestion}
        <div class="confirm rise">
          <span>Did you mean <b>{suggestion}</b>?</span>
          <div class="row">
            <button class="grow" onclick={() => submit(suggestion!)}>Yes</button>
            <button class="ghost grow" onclick={() => (suggestion = null)}>No</button>
          </div>
        </div>
      {/if}
      {#if message}<p class="message">{message}</p>{/if}
    </section>
  {/key}
{:else if info}
  {#if phase === 'flip'}
    {#key info.slot}
      <section class="flip-scene">
        <div class="flip-card">
          <div class="face front"><span class="display">{info.slot}</span><small>of 5</small></div>
          <div class="face back target-{info.target}">
            <div class="kicker">Question {info.slot} of 5</div>
            {#if info.target === 'choice'}
              <div class="icon dice">🎲</div>
              <h2>Your call</h2>
              <p>Pick Herd or Hermit before you see the question. Double points, and 20% more if you pick the one fewer players chose.</p>
            {:else}
              <div class="icon {info.target}">{MODE_TEXT[info.target].icon}</div>
              <h2>{MODE_TEXT[info.target].name}</h2>
              <p>{MODE_TEXT[info.target].goal}</p>
            {/if}
            <button onclick={() => (info.target === 'choice' ? (sfx.tap(), (phase = 'choose')) : toWager())}>Got it</button>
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
          <button class="choice {m}" class:picked={choice === m} onclick={() => pick(m)}>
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
      {#if day.wagerCap > 0}
        <p class="muted">How confident are you? Stake some of your {day.wagerCap} points before you see the question. Score 50 to break even, 100 to double your stake, 0 to lose it.</p>
        <div class="wager" class:allin={wager === day.wagerCap && wager > 0}>
          <div class="pile" aria-hidden="true">
            {#each Array(8) as _, i}<span class="coin" class:on={i < coins} style="--i: {i}"></span>{/each}
          </div>
          <div class="display amount">{wager}</div>
          <input type="range" min="0" max={day.wagerCap} step="5" value={wager} oninput={(e) => setWager(Number(e.currentTarget.value))} aria-label="Wager" />
          <div class="row presets">
            <button class="ghost" onclick={() => setWager(0)}>None</button>
            <button class="ghost" onclick={() => setWager(snap(day.wagerCap / 4))}>¼</button>
            <button class="ghost" onclick={() => setWager(snap(day.wagerCap / 2))}>½</button>
            <button class="ghost" onclick={() => setWager(day.wagerCap)}>All in</button>
          </div>
        </div>
        <button disabled={busy} onclick={lockWager}>{wager ? `Stake ${wager} and show the question` : 'No stake, show the question'}</button>
      {:else}
        <p class="muted">You've no points left to stake on this one, so just play for the answer score.</p>
        <button disabled={busy} onclick={lockWager}>Show the question</button>
      {/if}
      {#if message}<p class="message">{message}</p>{/if}
    </section>
  {/if}
{/if}

<style>
  .bar { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem; color: #fff; text-shadow: 0 1px 6px rgba(0, 0, 0, 0.25); transition: color 0.6s; }
  :global(body.mode-crowd) .bar { color: var(--ink); text-shadow: 0 1px 6px rgba(255, 255, 255, 0.6); }
  .home-link { color: inherit; opacity: 0.85; }
  .dots { flex: 1; display: flex; justify-content: center; gap: 8px; }
  .dots span { width: 11px; height: 11px; border-radius: 50%; background: currentColor; opacity: 0.25; transition: all 0.4s cubic-bezier(0.3, 1.6, 0.6, 1); }
  .dots span.done { opacity: 0.9; }
  .dots span.now { opacity: 1; transform: scale(1.5); box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.25); }
  .score .display { font-size: 1.4rem; font-weight: 800; }
  .replay { color: #fff; opacity: 0.85; font-size: 0.85rem; text-align: center; margin: -0.4rem 0 0.8rem; }
  .label { font-size: 0.76rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  h2 { margin: 0.2rem 0; font-size: 1.9rem; }
  .question { font-size: 1.8rem; line-height: 1.2; }
  .word { display: inline-block; animation: word-in 0.45s calc(var(--i) * 70ms + 0.15s) cubic-bezier(0.2, 0.9, 0.3, 1.3) both; }
  @keyframes word-in { from { opacity: 0; transform: translateY(14px) rotate(4deg); filter: blur(4px); } }
  .hint { font-size: 2.4rem; animation: hint-glow 2.2s ease-in-out infinite; }
  @keyframes hint-glow { 50% { color: var(--accent-shadow); } }
  .goal { margin: 0; }
  .small { font-size: 0.85rem; margin: 0; }
  form { display: flex; gap: 0.5rem; }
  input:not([type]) {
    flex: 1; font: inherit; font-size: 1.2rem; padding: 0.9rem 1rem; border-radius: 16px;
    border: 2.5px solid var(--line); background: #fff; color: var(--ink); min-width: 0; transition: border-color 0.2s, box-shadow 0.2s;
  }
  input:not([type]):focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 22%, transparent); }
  .message { color: var(--bad); margin: 0; font-weight: 600; animation: pop-in 0.3s both; }
  .confirm { background: #f3efe2; border-radius: 16px; padding: 0.9rem; display: flex; flex-direction: column; gap: 0.6rem; }

  /* Target card flip */
  .flip-scene { perspective: 1200px; margin-top: 1rem; }
  .flip-card { position: relative; height: 23rem; transform-style: preserve-3d; animation: flip 1s 0.25s cubic-bezier(0.3, 1.35, 0.5, 1) both; }
  .face { position: absolute; inset: 0; border-radius: var(--radius); backface-visibility: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1.5rem; text-align: center; box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3); }
  .front { background: repeating-linear-gradient(45deg, #2a3358, #2a3358 14px, #343f6c 14px, #343f6c 28px); color: #fff; border: 6px solid #fffdf6; }
  .front .display { font-size: 6rem; font-weight: 800; line-height: 1; }
  .front small { opacity: 0.7; letter-spacing: 0.1em; text-transform: uppercase; }
  .back { transform: rotateY(180deg); background: var(--card); gap: 0.4rem; border: 6px solid #fffdf6; }
  .back .icon { font-size: 4.5rem; }
  .back .icon.crowd { animation: hop 1.4s 1.2s ease-in-out infinite; }
  .back .icon.niche { animation: lantern 2.4s 1.2s ease-in-out infinite; }
  .back .icon.dice { animation: roll 1.6s 1.1s ease-in-out infinite; }
  .back h2 { font-size: 2.4rem; }
  .back p { max-width: 20rem; color: var(--muted); }
  .back.target-crowd { background: linear-gradient(180deg, #fffdf6, #dff0cf); }
  .back.target-niche { background: radial-gradient(circle at 50% 30%, #2a3363, #0f1430); color: #fff; border-color: #f3b34c; }
  .back.target-niche p { color: #c9cbe0; }
  .back.target-choice { background: linear-gradient(135deg, #dff0cf 0%, #fffdf6 49.5%, #1d2547 50.5%, #0f1430 100%); }
  .back.target-choice p { background: rgba(255, 253, 246, 0.9); border-radius: 12px; padding: 0.4rem 0.6rem; }
  .kicker { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.12em; opacity: 0.7; }
  @keyframes flip { 0% { transform: rotateY(0) scale(0.9); } 40% { transform: rotateY(90deg) scale(1.05); } 100% { transform: rotateY(180deg) scale(1); } }
  @keyframes hop { 0%, 100% { transform: translateY(0); } 30% { transform: translateY(-16px) rotate(-8deg); } 50% { transform: translateY(0) rotate(4deg); } }
  @keyframes lantern { 0%, 100% { transform: translateY(0) rotate(-3deg); filter: drop-shadow(0 0 6px #f3b34c); } 50% { transform: translateY(-8px) rotate(3deg); filter: drop-shadow(0 0 22px #f3b34c); } }
  @keyframes roll { 0%, 60%, 100% { transform: rotate(0); } 75% { transform: rotate(200deg) scale(1.1); } 90% { transform: rotate(360deg); } }

  .choices { display: grid; grid-template-columns: 1fr 1fr; gap: 0.7rem; }
  .choice { transition: transform 0.2s cubic-bezier(0.3, 1.6, 0.6, 1), background 0.15s, color 0.15s; display: flex; flex-direction: column; gap: 0.2rem; align-items: center; border-radius: 18px; padding: 1rem 0.6rem; background: #f3efe2; color: var(--ink); border: 3px solid transparent; box-shadow: 0 4px 0 var(--line); }
  .choice .icon { font-size: 2.6rem; transition: transform 0.3s cubic-bezier(0.3, 1.6, 0.6, 1); }
  .choice small { color: var(--muted); font-weight: 400; }
  .choice.picked { border-color: var(--accent); background: #fff; transform: translateY(-3px); }
  .choice.picked .icon { transform: scale(1.25) rotate(-8deg); }
  .choice.niche.picked { background: #1d2547; color: #fff; }
  .choice.niche.picked small { color: #c9cbe0; }

  .wager { text-align: center; border-radius: 18px; padding: 0.6rem 0.4rem 0.2rem; transition: background 0.3s; }
  .wager.allin { background: color-mix(in srgb, var(--accent) 14%, transparent); animation: tremble 0.25s linear infinite; }
  @keyframes tremble { 25% { transform: translateX(-1px) rotate(-0.3deg); } 75% { transform: translateX(1px) rotate(0.3deg); } }
  .pile { display: flex; justify-content: center; gap: 3px; height: 26px; align-items: flex-end; }
  .coin { width: 22px; height: 22px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fff3b0, #f3b34c 60%, #c47f1a); box-shadow: 0 2px 0 #9c6512; transform: translateY(18px) scale(0.3); opacity: 0; transition: all 0.25s cubic-bezier(0.3, 1.8, 0.6, 1); transition-delay: calc(var(--i) * 20ms); }
  .coin.on { transform: none; opacity: 1; }
  .amount { font-size: 3.4rem; font-weight: 800; line-height: 1.1; }
  input[type='range'] { width: 100%; accent-color: var(--accent); height: 28px; }
  .presets { justify-content: center; margin-top: 0.4rem; flex-wrap: wrap; }
  .presets button { padding: 0.45rem 0.9rem; }

  .answer-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .answer { font-size: 2.2rem; animation: pop-in 0.5s 0.05s both; }
  .stamp { font: 800 0.85rem 'Inter', sans-serif; text-transform: uppercase; letter-spacing: 0.08em; padding: 0.45rem 0.8rem; border-radius: 10px; border: 2.5px solid currentColor; transform: rotate(-8deg); animation: stamp 0.5s 0.3s cubic-bezier(0.3, 1.5, 0.5, 1) both; white-space: nowrap; }
  @keyframes stamp { 0% { opacity: 0; transform: scale(2.4) rotate(-16deg); } 100% { opacity: 1; transform: scale(1) rotate(-8deg); } }
  .tier-common { color: #6b6b6b; background: #f0f0f0; }
  .tier-uncommon { color: #23683b; background: #dceee0; }
  .tier-rare { color: #2952a3; background: #dbe6fb; }
  .tier-mythic { color: #6b2fa8; background: #ecdcfb; }
  .tier-unique { color: #7a4a00; background: linear-gradient(90deg, #f3b34c, #fff1b8, #f3b34c); background-size: 200% 100%; animation: stamp 0.5s 0.3s cubic-bezier(0.3, 1.5, 0.5, 1) both, shimmer 1.6s 0.8s linear infinite; }
  @keyframes shimmer { to { background-position: -200% 0; } }

  .big-pct { display: flex; align-items: baseline; gap: 0.4rem; flex-wrap: wrap; font-family: 'Fraunces', Georgia, serif; font-size: 1.2rem; }
  .pct { font-size: 2.6rem; font-weight: 800; color: var(--accent-shadow); }
  .pct span::after { content: '%'; font-size: 1.6rem; }
  .pct span { font-variant-numeric: tabular-nums; }

  .meter { position: relative; height: 16px; border-radius: 99px; background: #eee6d3; overflow: visible; margin: 0.4rem 0 1.4rem; }
  .meter .fill { position: absolute; inset: 0 auto 0 0; width: var(--w); border-radius: 99px; background: linear-gradient(90deg, #86c46a, var(--herd)); animation: fill 1s 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.1) both; }
  .meter.hermit .fill { background: linear-gradient(90deg, #6b5bd6, #f3b34c); }
  .meter .end { position: absolute; top: 20px; font-size: 0.72rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
  .meter .left { left: 0; }
  .meter .right { right: 0; }
  @keyframes fill { from { width: 0; } }

  .tally { border-top: 2px dashed var(--line); padding-top: 0.7rem; }
  .tally div { display: flex; justify-content: space-between; padding: 0.2rem 0; gap: 0.5rem; }
  .tally .total { font-size: 1.25rem; }
  .pop { animation: pop-in 0.45s var(--d, 0s) cubic-bezier(0.2, 0.9, 0.3, 1.3) both; }
  .good { color: var(--good); }
  .bad { color: var(--bad); }
</style>

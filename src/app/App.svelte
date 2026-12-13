<script lang="ts">
  import type { DayState } from '../shared/api.ts';
  import type { Mode } from '../shared/engine.ts';
  import { getDay } from './lib/api.ts';
  import { history, markHelpSeen, recordFinish, seenHelp, streaks } from './lib/storage.ts';
  import Home from './Home.svelte';
  import Play from './Play.svelte';
  import Results from './Results.svelte';
  import HowTo from './HowTo.svelte';

  type Screen = 'home' | 'play' | 'results';

  let screen = $state<Screen>('home');
  let day = $state<DayState | null>(null);
  let error = $state('');
  let showHelp = $state(false);
  let mode = $state<Mode | null>(null);

  const finished = (s: DayState) => s.progress.length === 5 && s.progress.every((p) => p.answer);

  async function load(n?: number) {
    error = '';
    try {
      day = await getDay(n);
    } catch (e) {
      error = (e as Error).message;
    }
  }

  function onUpdate(s: DayState) {
    day = s;
    if (finished(s)) recordFinish(s.n, s.total, s.isToday);
  }

  function open(n?: number) {
    load(n).then(() => {
      if (!day) return;
      screen = finished(day) ? 'results' : 'play';
      if (screen === 'play' && !seenHelp()) showHelp = true;
    });
  }

  function home() {
    screen = 'home';
    mode = null;
    load();
  }

  $effect(() => {
    document.body.classList.toggle('mode-crowd', mode === 'crowd');
    document.body.classList.toggle('mode-niche', mode === 'niche');
  });

  load();
</script>

<main class="wrap">
  {#if error}
    <div class="card center stack">
      <p>Something went wrong: {error}</p>
      <button onclick={home}>Try again</button>
    </div>
  {:else if !day}
    <p class="center loading">Loading…</p>
  {:else if screen === 'home'}
    <Home {day} streak={streaks(day.todayN)} played={history()} onPlay={open} onHelp={() => (showHelp = true)} />
  {:else if screen === 'play'}
    <Play
      {day}
      onUpdate={onUpdate}
      onMode={(m) => (mode = m)}
      onDone={() => {
        mode = null;
        screen = 'results';
      }}
      onHome={home}
    />
  {:else}
    <Results {day} streak={streaks(day.todayN)} onHome={home} />
  {/if}
</main>

{#if showHelp}
  <HowTo
    onClose={() => {
      showHelp = false;
      markHelpSeen();
    }}
  />
{/if}

<style>
  .loading { color: #fff; margin-top: 40vh; opacity: 0.8; }
</style>

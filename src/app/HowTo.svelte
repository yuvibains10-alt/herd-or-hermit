<script lang="ts">
  let { onClose }: { onClose: () => void } = $props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onClose()} />

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div class="card sheet stack rise" role="dialog" aria-modal="true" aria-label="How to play">
    <h2>How to play</h2>
    <p>Every day there are five questions, the same for everyone. Each one is either:</p>
    <ul>
      <li><b>🐑 Herd:</b> give the answer most people give.</li>
      <li><b>🏮 Hermit:</b> give a real answer almost nobody gives.</li>
      <li><b>🎲 Your call</b> (question 5): pick Herd or Hermit yourself. Double points, plus 20% if you pick the one fewer players chose.</li>
    </ul>
    <p>You start each day with <b>100 points</b>. Before each question you see a <b>hint</b> and can stake some of your points. Score 50 to break even, 100 to double your stake, 0 to lose it.</p>
    <p>After all five, see every answer people gave and search the lists.</p>
    <p>Answers must be on our list. Typos in longer words get fixed, and you can retry as often as you like.</p>
    <p class="muted">Scores are live while the day runs and lock in at midnight UK time.</p>
    <button onclick={onClose}>Let's play</button>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; background: rgba(8, 10, 24, 0.55); display: grid; place-items: center; padding: 1rem; z-index: 10; }
  .sheet { max-width: 440px; max-height: 90dvh; overflow: auto; }
  h2 { margin: 0; }
  ul { padding-left: 1.1rem; }
  li { margin: 0.35rem 0; }
  button { width: 100%; }
</style>

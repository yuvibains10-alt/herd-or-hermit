<script lang="ts">
  import type { Mode } from '../shared/engine.ts';

  let { mode }: { mode: Mode | null } = $props();

  // Fixed pseudo-random layout so the sky doesn't jump between renders.
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const stars = Array.from({ length: 70 }, () => ({ x: rand() * 100, y: rand() * 70, s: 1 + rand() * 2.2, d: rand() * 4, t: 2 + rand() * 3 }));
  const lanterns = Array.from({ length: 7 }, (_, i) => ({ x: 6 + i * 14 + rand() * 6, d: rand() * 14, t: 16 + rand() * 10, s: 0.6 + rand() * 0.6 }));
  const flies = Array.from({ length: 14 }, () => ({ x: rand() * 100, y: 55 + rand() * 40, d: rand() * 6, t: 5 + rand() * 5 }));
  const clouds = [
    { y: 8, s: 1, t: 70, d: -10 },
    { y: 18, s: 0.7, t: 95, d: -60 },
    { y: 4, s: 0.55, t: 120, d: -30 },
  ];
  const flock = [
    { x: 12, b: 9, s: 1, d: 0 },
    { x: 30, b: 13, s: 0.8, d: 0.6 },
    { x: 66, b: 7, s: 1.1, d: 1.2 },
    { x: 82, b: 12, s: 0.75, d: 0.3 },
  ];
</script>

<div class="scene" aria-hidden="true">
  <!-- Dusk: home, results and undecided moments -->
  <div class="world dusk" class:on={mode === null}>
    {#each stars.slice(0, 25) as st}
      <span class="star" style="left:{st.x}%; top:{st.y * 0.6}%; width:{st.s}px; height:{st.s}px; animation-delay:{st.d}s; animation-duration:{st.t}s"></span>
    {/each}
    <svg class="hills" viewBox="0 0 400 120" preserveAspectRatio="none">
      <path d="M0 80 Q 80 40 170 70 T 400 60 V120 H0Z" fill="#3b3560" />
      <path d="M0 100 Q 120 70 230 95 T 400 85 V120 H0Z" fill="#2a2548" />
    </svg>
    <div class="dusk-sheep">🐑</div>
    <div class="dusk-lantern">🏮</div>
  </div>

  <!-- Meadow: think like the herd -->
  <div class="world meadow" class:on={mode === 'crowd'}>
    <div class="sun"><div class="rays"></div></div>
    {#each clouds as c}
      <div class="cloud" style="top:{c.y}%; --s:{c.s}; animation-duration:{c.t}s; animation-delay:{c.d}s"></div>
    {/each}
    <svg class="hills" viewBox="0 0 400 120" preserveAspectRatio="none">
      <path d="M0 70 Q 90 30 200 60 T 400 50 V120 H0Z" fill="#a8d98a" />
      <path d="M0 95 Q 130 60 250 90 T 400 80 V120 H0Z" fill="#86c46a" />
    </svg>
    {#each flock as sh}
      <div class="sheep" style="left:{sh.x}%; bottom:{sh.b}%; --s:{sh.s}; animation-delay:{sh.d}s">🐑</div>
    {/each}
    <div class="grass"></div>
  </div>

  <!-- Night: think like a hermit -->
  <div class="world night" class:on={mode === 'niche'}>
    {#each stars as st}
      <span class="star" style="left:{st.x}%; top:{st.y}%; width:{st.s}px; height:{st.s}px; animation-delay:{st.d}s; animation-duration:{st.t}s"></span>
    {/each}
    <div class="moon"></div>
    {#each lanterns as l}
      <div class="lantern" style="left:{l.x}%; --s:{l.s}; animation-delay:-{l.d}s; animation-duration:{l.t}s"></div>
    {/each}
    {#each flies as f}
      <span class="fly" style="left:{f.x}%; top:{f.y}%; animation-delay:-{f.d}s; animation-duration:{f.t}s"></span>
    {/each}
    <svg class="hills" viewBox="0 0 400 120" preserveAspectRatio="none">
      <path d="M0 90 Q 100 60 210 85 T 400 75 V120 H0Z" fill="#0b0f22" />
    </svg>
  </div>
</div>

<style>
  .scene { position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
  .world { position: absolute; inset: 0; opacity: 0; transition: opacity 0.9s ease; }
  .world.on { opacity: 1; }

  .dusk { background: linear-gradient(180deg, #232b52 0%, #4b4a7a 50%, #c98a6a 85%, #e3a676 100%); }
  .meadow { background: linear-gradient(180deg, #8fd0f0 0%, #c9eaf6 45%, #eef8e2 75%); }
  .night { background: radial-gradient(circle at 75% 12%, #343a6b 0%, #141a33 45%, #070a17 100%); }

  .hills { position: absolute; left: 0; bottom: 0; width: 100%; height: 26vh; }

  .star { position: absolute; border-radius: 50%; background: #fff; animation: twinkle ease-in-out infinite; box-shadow: 0 0 6px rgba(255, 255, 255, 0.8); }
  @keyframes twinkle { 0%, 100% { opacity: 0.25; transform: scale(0.8); } 50% { opacity: 1; transform: scale(1.2); } }

  .dusk-sheep, .dusk-lantern { position: absolute; bottom: 14vh; font-size: 2.2rem; }
  .dusk-sheep { left: 14%; animation: graze 4s ease-in-out infinite; }
  .dusk-lantern { right: 14%; bottom: 17vh; animation: glow 3s ease-in-out infinite; }

  .sun { position: absolute; top: 6%; right: 10%; width: 90px; height: 90px; border-radius: 50%; background: radial-gradient(circle, #fff6c2 0%, #ffd866 60%, #ffc23d 100%); box-shadow: 0 0 60px 20px rgba(255, 216, 102, 0.55); }
  .rays { position: absolute; inset: -40px; border-radius: 50%; background: repeating-conic-gradient(rgba(255, 230, 140, 0.35) 0 8deg, transparent 8deg 22deg); animation: spin 40s linear infinite; mask: radial-gradient(circle, transparent 40%, #000 42%, transparent 70%); }
  @keyframes spin { to { transform: rotate(360deg); } }

  .cloud { position: absolute; left: -30%; width: 160px; height: 46px; background: #fff; border-radius: 40px; transform: scale(var(--s)); opacity: 0.9; animation: drift linear infinite; filter: drop-shadow(0 6px 8px rgba(80, 120, 160, 0.15)); }
  .cloud::before, .cloud::after { content: ''; position: absolute; background: #fff; border-radius: 50%; }
  .cloud::before { width: 70px; height: 70px; left: 24px; top: -34px; }
  .cloud::after { width: 54px; height: 54px; left: 80px; top: -24px; }
  @keyframes drift { from { left: -30%; } to { left: 115%; } }

  .sheep { position: absolute; font-size: calc(2.4rem * var(--s)); animation: hop 2.6s ease-in-out infinite; transform-origin: bottom center; }
  @keyframes hop { 0%, 60%, 100% { transform: translateY(0) rotate(0); } 70% { transform: translateY(-14px) rotate(-6deg); } 80% { transform: translateY(0) rotate(3deg); } }
  @keyframes graze { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(-8deg) translateY(2px); } }

  .grass { position: absolute; left: 0; right: 0; bottom: 0; height: 40px; background: repeating-linear-gradient(100deg, transparent 0 6px, rgba(60, 130, 60, 0.35) 6px 8px, transparent 8px 14px); mask: linear-gradient(transparent, #000); animation: sway 3s ease-in-out infinite; transform-origin: bottom; }
  @keyframes sway { 50% { transform: skewX(4deg); } }

  .moon { position: absolute; top: 7%; right: 12%; width: 70px; height: 70px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fffbe8, #e8e2c4 60%, #cfc6a0); box-shadow: 0 0 50px 12px rgba(255, 245, 210, 0.25); }
  .lantern { position: absolute; bottom: -12%; width: calc(26px * var(--s)); height: calc(34px * var(--s)); border-radius: 40% 40% 30% 30%; background: radial-gradient(circle at 50% 60%, #fff1b8 0%, #f6b54a 45%, #d9662f 100%); box-shadow: 0 0 30px 10px rgba(246, 181, 74, 0.45); animation: rise linear infinite; opacity: 0.85; }
  @keyframes rise { 0% { transform: translateY(0) translateX(0); opacity: 0; } 10% { opacity: 0.9; } 50% { transform: translateY(-60vh) translateX(20px); } 90% { opacity: 0.8; } 100% { transform: translateY(-120vh) translateX(-10px); opacity: 0; } }
  .fly { position: absolute; width: 4px; height: 4px; border-radius: 50%; background: #fff3a0; box-shadow: 0 0 8px 3px rgba(255, 240, 150, 0.7); animation: wander ease-in-out infinite alternate; }
  @keyframes wander { 0% { transform: translate(0, 0); opacity: 0.2; } 50% { opacity: 1; } 100% { transform: translate(30px, -25px); opacity: 0.3; } }
  @keyframes glow { 50% { filter: drop-shadow(0 0 14px #f3b34c); transform: translateY(-4px); } }

  @media (prefers-reduced-motion: reduce) {
    .scene * { animation: none !important; }
  }
</style>

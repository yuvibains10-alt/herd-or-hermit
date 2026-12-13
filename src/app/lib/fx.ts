// Visual flourishes: number count-ups and confetti.
import { sfx } from './sound.ts';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Svelte action: animates an element's text from `from` to `to`. */
export function countUp(
  node: HTMLElement,
  opts: { to: number; from?: number; ms?: number; delay?: number; ticks?: boolean; format?: (v: number) => string },
) {
  let raf = 0;
  let timer = 0;
  function run(o: typeof opts) {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    const from = o.from ?? 0;
    const ms = o.ms ?? 900;
    const fmt = o.format ?? String;
    if (reduced()) {
      node.textContent = fmt(o.to);
      return;
    }
    node.textContent = fmt(from);
    let last = from;
    timer = window.setTimeout(() => {
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        const eased = 1 - Math.pow(1 - t, 3);
        const v = Math.round(from + (o.to - from) * eased);
        if (v !== last && o.ticks && Math.abs(v - last) >= 3) sfx.tick();
        last = v;
        node.textContent = fmt(v);
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, o.delay ?? 0);
  }
  run(opts);
  return {
    update: run,
    destroy: () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    },
  };
}

const COLOURS = ['#f3b34c', '#3d7a46', '#7aa7f0', '#e86a5c', '#b58cf0', '#fff1b8'];

/** A burst of confetti from a point on screen (defaults to the top middle). */
export function confetti(count = 80, origin?: { x: number; y: number }) {
  if (reduced()) return;
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  document.body.appendChild(layer);
  const ox = origin?.x ?? window.innerWidth / 2;
  const oy = origin?.y ?? window.innerHeight * 0.3;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const angle = Math.random() * Math.PI * 2;
    const speed = 140 + Math.random() * 260;
    p.style.left = `${ox}px`;
    p.style.top = `${oy}px`;
    p.style.background = COLOURS[i % COLOURS.length];
    p.style.setProperty('--dx', `${Math.cos(angle) * speed}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * speed - 160}px`);
    p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
    p.style.animationDelay = `${Math.random() * 80}ms`;
    if (i % 3 === 0) p.style.borderRadius = '50%';
    layer.appendChild(p);
  }
  setTimeout(() => layer.remove(), 2200);
}

/** A "+12" style label that floats up from an element and fades. */
export function floatText(from: HTMLElement, text: string, colour = '#2f8f52') {
  if (reduced()) return;
  const r = from.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float-text';
  el.textContent = text;
  el.style.left = `${r.left + r.width / 2}px`;
  el.style.top = `${r.top}px`;
  el.style.color = colour;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

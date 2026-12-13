// Small synthesised sound effects (Web Audio, no files to download). Muting is remembered.
const MUTE_KEY = 'hoh.muted';

let ctx: AudioContext | null = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem(MUTE_KEY, m ? '1' : '0');
}

function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

interface Note {
  freq: number;
  at?: number; // seconds from now
  dur?: number;
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
}

function play(notes: Note[]) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + 0.01;
  for (const n of notes) {
    const start = t0 + (n.at ?? 0);
    const dur = n.dur ?? 0.15;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = n.type ?? 'sine';
    osc.frequency.setValueAtTime(n.freq, start);
    if (n.slideTo) osc.frequency.exponentialRampToValueAtTime(n.slideTo, start + dur);
    const peak = n.gain ?? 0.18;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(a.destination);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }
}

function noise(dur: number, gain = 0.12, from = 1800, to = 400) {
  const a = audio();
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, a.currentTime);
  filter.frequency.exponentialRampToValueAtTime(to, a.currentTime + dur);
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(a.destination);
  src.start();
}

const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5;

export const sfx = {
  tap: () => play([{ freq: 880, dur: 0.05, type: 'triangle', gain: 0.08 }]),
  tick: () => play([{ freq: 1400, dur: 0.025, type: 'square', gain: 0.025 }]),
  flip: () => noise(0.35, 0.1, 3000, 500),
  baa: () =>
    play([
      { freq: 330, dur: 0.35, type: 'sawtooth', gain: 0.05, slideTo: 300 },
      { freq: 336, dur: 0.35, type: 'sawtooth', gain: 0.04, slideTo: 290 },
    ]),
  chime: () =>
    play([
      { freq: 1318.5, dur: 0.9, type: 'sine', gain: 0.07 },
      { freq: 1975.5, dur: 0.7, at: 0.08, type: 'sine', gain: 0.04 },
    ]),
  lock: () => play([{ freq: 180, dur: 0.12, type: 'triangle', gain: 0.2, slideTo: 120 }, { freq: 900, dur: 0.06, at: 0.05, type: 'square', gain: 0.04 }]),
  wrong: () => play([{ freq: 200, dur: 0.18, type: 'square', gain: 0.07 }, { freq: 150, dur: 0.25, at: 0.12, type: 'square', gain: 0.07 }]),
  confirm: () => play([{ freq: 660, dur: 0.1, type: 'triangle', gain: 0.1 }, { freq: 880, dur: 0.12, at: 0.09, type: 'triangle', gain: 0.1 }]),
  /** A rising arpeggio: higher and longer for better scores (0-100). */
  score: (s: number) => {
    const steps = s >= 90 ? 4 : s >= 70 ? 3 : s >= 40 ? 2 : 1;
    const notes = [C5, E5, G5, C6].slice(0, steps).map((f, i) => ({ freq: f, at: i * 0.09, dur: 0.22, type: 'triangle' as const, gain: 0.12 }));
    play(notes);
  },
  coins: () => play([0, 0.07, 0.14].map((at, i) => ({ freq: 1500 + i * 250, at, dur: 0.12, type: 'square' as const, gain: 0.04 }))),
  lose: () => play([{ freq: 300, dur: 0.5, type: 'sawtooth', gain: 0.06, slideTo: 90 }]),
  fanfare: () =>
    play([
      { freq: C5, at: 0, dur: 0.16, type: 'triangle', gain: 0.12 },
      { freq: E5, at: 0.14, dur: 0.16, type: 'triangle', gain: 0.12 },
      { freq: G5, at: 0.28, dur: 0.16, type: 'triangle', gain: 0.12 },
      { freq: C6, at: 0.42, dur: 0.6, type: 'triangle', gain: 0.14 },
      { freq: G5, at: 0.42, dur: 0.6, type: 'sine', gain: 0.06 },
    ]),
};

export function buzz(pattern: number | number[]) {
  if (!muted && 'vibrate' in navigator) navigator.vibrate(pattern);
}

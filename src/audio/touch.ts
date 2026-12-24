import { d1 } from '../state/instrument';
import { cents, KNOBS, type Panel, STOPS } from '../state/params';
import { player } from './player';

/**
 * The sounds of the thing itself, not of its circuit. A key lands in its frame, a knob passes a mark, the two
 * sheets of the page slide apart, a jack goes into its socket when the language changes.
 */
export type Kind = keyof typeof KINDS;

let noise: AudioBuffer | null = null;
const near = (v: number, by: number): number => v * (1 + (Math.random() * 2 - 1) * by);

interface Kit {
  ctx: BaseAudioContext;
  to: AudioNode;
  t: number;
}

/** A short strike of noise through the shape of a body: how hard, how high, how long. */
function strike(k: Kit, at: number, loud: number, hz: number, q: number, long: number): void {
  const { ctx, to, t } = k;
  noise ??= hush(ctx);
  // never twice the same: another piece of noise, a little higher or lower, a little softer or louder
  const s = new AudioBufferSourceNode(ctx, { buffer: noise, playbackRate: near(1, 0.07) });
  const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: near(hz, 0.05), Q: q });
  const a = new GainNode(ctx, { gain: 0 });
  a.gain.setValueAtTime(0, t + at);
  a.gain.linearRampToValueAtTime(near(loud, 0.14), t + at + 0.0012);
  a.gain.setTargetAtTime(0, t + at + 0.0014, long / 4);
  s.connect(f).connect(a).connect(to);
  s.start(t + at, Math.random() * 0.4, long * 2);
}

/** The body answers with a low tone that falls a little. */
function body(k: Kit, at: number, loud: number, hz: number, long: number): void {
  const { ctx, to, t } = k;
  const o = new OscillatorNode(ctx, { frequency: hz });
  const from = near(hz, 0.04);
  o.frequency.setValueAtTime(from * 1.9, t + at);
  o.frequency.exponentialRampToValueAtTime(from, t + at + 0.03);
  const a = new GainNode(ctx, { gain: 0 });
  a.gain.setValueAtTime(0, t + at);
  a.gain.linearRampToValueAtTime(loud, t + at + 0.003);
  a.gain.setTargetAtTime(0, t + at + 0.004, long / 4);
  o.connect(a).connect(to);
  o.start(t + at);
  o.stop(t + at + long * 2);
}

/** Paper moving over paper: noise whose brightness follows its speed. */
function slide(k: Kit, loud: number, from: number, to: number, long: number): void {
  const { ctx, t } = k;
  noise ??= hush(ctx);
  const s = new AudioBufferSourceNode(ctx, {
    buffer: noise,
    loop: true,
    playbackRate: near(1, 0.1),
  });
  const f = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: from, Q: 0.7 });
  f.frequency.setValueAtTime(near(from, 0.06), t);
  f.frequency.exponentialRampToValueAtTime(near(to, 0.06), t + long);
  const a = new GainNode(ctx, { gain: 0 });
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(loud, t + long * 0.3);
  a.gain.linearRampToValueAtTime(0, t + long);
  s.connect(f).connect(a).connect(k.to);
  s.start(t, Math.random() * 0.4);
  s.stop(t + long + 0.02);
}

/** Two voices, some cents apart at the start and at the end. */
function pair(k: Kit, hz: number, from: number, to: number, loud: number, long: number): void {
  const { ctx, t } = k;
  const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: hz * 3, Q: 2 });
  const a = new GainNode(ctx, { gain: 0 });
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(loud, t + 0.02);
  a.gain.setTargetAtTime(0, t + long * 0.55, long * 0.12);
  f.connect(a).connect(k.to);
  for (const second of [false, true]) {
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hz });
    if (second) {
      o.detune.setValueAtTime(from, t);
      o.detune.setTargetAtTime(to, t, long * 0.13);
    }
    o.connect(f);
    o.start(t);
    o.stop(t + long * 1.6);
  }
}

const KINDS = {
  /** A knob passes a mark of its scale. */
  mark: (k: Kit) => {
    strike(k, 0, 0.05, 3700, 2.2, 0.012);
  },
  /** The same mark when the scroll turns the knob: it is there, but nobody has asked for it. */
  graze: (k: Kit) => {
    strike(k, 0, 0.022, 4100, 2.2, 0.01);
  },
  /** A switch falls into its next position. */
  notch: (k: Kit) => {
    strike(k, 0, 0.11, 3100, 1.4, 0.02);
    body(k, 0, 0.035, 170, 0.05);
  },
  down: (k: Kit) => {
    strike(k, 0, 0.15, 1900, 1.1, 0.02);
    body(k, 0, 0.1, 96, 0.07);
  },
  up: (k: Kit) => {
    strike(k, 0, 0.06, 2700, 1.1, 0.014);
  },
  /** The two sheets of the page. */
  open: (k: Kit) => {
    body(k, 0, 0.12, 58, 0.16);
    slide(k, 0.075, 420, 1900, 0.42);
  },
  shut: (k: Kit) => {
    slide(k, 0.06, 1700, 380, 0.26);
    strike(k, 0.25, 0.05, 900, 0.9, 0.03);
    body(k, 0.25, 0.14, 52, 0.18);
  },
  /** A jump over a part of the page: one pass of the roller. */
  pass: (k: Kit) => {
    slide(k, 0.05, 900, 2400, 0.34);
  },
  /** The tip of a jack, then its collar, and the hum it lets in for a moment. */
  plug: (k: Kit) => {
    strike(k, 0, 0.09, 4300, 3, 0.014);
    strike(k, 0.07, 0.15, 2200, 1.6, 0.026);
    body(k, 0.072, 0.09, 100, 0.12);
  },
  /** An order has gone through: the two voices find each other. */
  done: (k: Kit) => {
    pair(k, 330, 46, 0, 0.11, 1.1);
    pair(k, 165, -30, 0, 0.09, 1.3);
  },
  /** Something is wrong: they go apart. */
  no: (k: Kit) => {
    pair(k, 196, 0, 95, 0.12, 0.42);
  },
};

/** Heard only by those who have the sound on, and quieter than any note. */
export function touch(kind: Kind): void {
  const { ctx, out } = player;
  if (!ctx || !out || !player.awake) return;
  KINDS[kind]({ ctx, to: out.in, t: ctx.currentTime });
}

/** The same strokes for an offline render, see measure.ts. */
export const strokes = (ctx: BaseAudioContext, to: AudioNode, kind: Kind, t: number): void => {
  noise = null;
  KINDS[kind]({ ctx, to, t });
  noise = null;
};
export const ALL = Object.keys(KINDS) as Kind[];

function hush(ctx: BaseAudioContext): AudioBuffer {
  const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.6), ctx.sampleRate);
  const d = b.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 16807) % 2147483647;
    d[i] = seed / 1073741823.5 - 1;
  }
  return b;
}

/** Every key of the page and of the panel, and every knob as it passes the marks of its scale. */
export function touches(): void {
  const key = (e: Event): boolean =>
    e.target instanceof Element && e.target.closest('.btn:not(.hold), [data-step]') !== null;
  let held = false;
  addEventListener('pointerdown', (e) => {
    held = key(e);
    if (held) touch('down');
  });
  addEventListener('pointerup', () => {
    if (held) touch('up');
    held = false;
  });
  addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && key(e)) touch('down');
  });
  const marks = (p: Panel): number[] =>
    // the red knob has a mark for every cent, a small one has eleven, a switch has its own positions
    KNOBS.map((k) => (k === 'detune' ? cents(p) : STOPS[k] ? 0 : Math.floor(p[k] * 10 + 0.5)));
  // turned by a hand or by the scroll
  let hand = -1e6;
  addEventListener(
    'pointermove',
    (e) => {
      if (e.buttons) hand = performance.now();
    },
    { passive: true },
  );
  addEventListener('keydown', () => {
    hand = performance.now();
  });
  let was = marks(d1.panel);
  let last = 0;
  d1.subscribe(() => {
    const now = marks(d1.panel);
    const passed = now.filter((v, i) => v !== was[i]).length;
    was = now;
    // a patch turns many knobs at once with a motor, and a motor has no marks
    if (!passed || passed > 1 || !player.awake) return;
    const t = performance.now();
    if (t - last < 24) return;
    last = t;
    touch(t - hand < 200 ? 'mark' : 'graze');
  });
}

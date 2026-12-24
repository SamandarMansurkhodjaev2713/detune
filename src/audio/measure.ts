import { type Panel, START } from '../state/params';
import { Engine } from './engine';
import { PATCHES, RIFF, RIFF_STEP } from './patches';
import { patchNote } from './player';
import { Bed } from './bed';
import { Out } from './out';
import { ALL, strokes } from './touch';
import { unison } from './unison';
import { HUSH } from '../motion/moment';
import { midiHz } from '../state/params';

/** Offline renders of the same engine the page plays, reduced to numbers. Used by tests/sound.spec.ts. */
export interface Reading {
  name: string;
  peak: number;
  /** Loudness of the sounding part, dBFS, after a simple K-like high shelf and low cut. */
  loud: number;
  dc: number;
  /** Largest energy above 9 kHz in 3 ms around note edges against the note itself, dB. */
  click: number;
  /** Level 60 ms before the first note and at the very end, dBFS. */
  rest: number;
}
const RATE = 48000;
const db = (v: number): number => 20 * Math.log10(Math.max(v, 1e-7));

async function render(
  seconds: number,
  panel: Panel,
  play: (e: Engine, to: AudioNode) => number[],
): Promise<{ x: Float32Array; edges: number[] }> {
  const ctx = new OfflineAudioContext(2, RATE * seconds, RATE);
  const out = new Out(ctx, 1);
  const edges = play(new Engine(ctx, panel, out.in), out.in);
  return { x: (await ctx.startRendering()).getChannelData(0), edges };
}

function weigh(x: Float32Array): number {
  let lp = 0;
  let hp = 0;
  const blocks: number[] = [];
  const n = RATE * 0.1;
  for (let i = 0; i + n < x.length; i += n) {
    let e = 0;
    for (let k = i; k < i + n; k++) {
      const v = x[k] ?? 0;
      lp += (v - lp) * 0.18;
      hp += (v - hp) * 0.0078;
      const w = v * 1.58 - lp * 0.58 - hp;
      e += w * w;
    }
    blocks.push(e / n);
  }
  const top = Math.max(...blocks);
  const on = blocks.filter((b) => b > top / 40);
  return 10 * Math.log10(on.reduce((s, b) => s + b, 0) / on.length);
}

/** Third difference is a steep high pass: a step in the wave or its slope stands out in it. */
function clicks(x: Float32Array, edges: number[]): number {
  const d = (i: number): number =>
    Math.abs((x[i] ?? 0) - 3 * (x[i - 1] ?? 0) + 3 * (x[i - 2] ?? 0) - (x[i - 3] ?? 0));
  let body = 0;
  for (let i = 3; i < x.length; i++) body = Math.max(body, near(i, edges) ? 0 : d(i));
  let edge = 0;
  for (const t of edges) {
    const c = Math.round(t * RATE);
    for (let i = Math.max(3, c - 48); i < c + 144; i++) edge = Math.max(edge, d(i));
  }
  return db(edge) - db(body);
}
const near = (i: number, edges: number[]): boolean =>
  edges.some((t) => i > t * RATE - 48 && i < t * RATE + 144);

function read(name: string, r: { x: Float32Array; edges: number[] }): Reading {
  const { x, edges } = r;
  let peak = 0;
  let dc = 0;
  let rest = 0;
  for (const v of x) {
    peak = Math.max(peak, Math.abs(v));
    dc += v;
  }
  for (let i = 0; i < RATE * 0.04; i++) rest = Math.max(rest, Math.abs(x[i] ?? 0));
  return {
    name,
    peak,
    loud: weigh(x),
    dc: Math.abs(dc / x.length),
    click: clicks(x, edges),
    rest: db(rest),
  };
}

export async function all(): Promise<Reading[]> {
  const out: Reading[] = [];
  for (const p of PATCHES) {
    const steps = Math.max(1, Math.min(24, Math.floor(8 / p.step)));
    const r = await render(p.step > 5 ? 9 : 9, p.panel, (e) => {
      e.level(p.trim, 0);
      return Array.from({ length: steps }, (_, i) => {
        const t = 0.05 + i * p.step;
        patchNote(e, p, i, t);
        return p.notes[i % p.notes.length] ? [t, t + p.hold] : [];
      }).flat();
    });
    out.push(read(p.id, r));
  }
  const hold = (name: string, panel: Partial<Panel>): Promise<void> =>
    render(3, { ...START, ...panel }, (e) => {
      e.on({ hz: 220 }, 0.05);
      e.off(2);
      return [0.05, 2];
    }).then((r) => void out.push(read(name, r)));
  await hold('hold', {});
  await hold('hold, everything up', {
    levelA: 1,
    levelB: 1,
    cutoff: 1,
    resonance: 1,
    amount: 1,
    drive: 1,
    attack: 0,
    sustain: 1,
    release: 0,
  });
  await hold('hold, resonance on the note', {
    cutoff: 0.23,
    resonance: 1,
    amount: 0,
    drive: 1,
    sustain: 1,
  });
  out.push(
    read(
      'sequence',
      await render(5, START, (e) =>
        RIFF.flatMap((m, i) => {
          const t = 0.05 + i * RIFF_STEP * 2;
          e.on({ hz: midiHz(m) }, t);
          e.off(t + RIFF_STEP * 0.72);
          return [t, t + RIFF_STEP * 0.72];
        }),
      ),
    ),
  );
  out.push(
    read(
      'zero, two voices as one',
      await render(6, { ...START, detune: 0 }, (e, to) => {
        unison(e.ctx, 110, 0, to);
        return [HUSH];
      }),
    ),
  );
  return out;
}

/** The ground of three places, every stroke of the case, and the worst that can come together. */
export async function around(): Promise<Reading[]> {
  const out: Reading[] = [];
  for (const scene of ['hero', 'apart', 'zero'])
    out.push(
      read(
        `ground, ${scene}`,
        await render(6, START, (e, to) => {
          const bed = new Bed(e.ctx, to);
          bed.give(1, 0.3);
          bed.set(scene, 7, 1, 1);
          return [];
        }),
      ),
    );
  for (const kind of ALL)
    out.push(
      read(
        `stroke, ${kind}`,
        await render(2, START, (e, to) => {
          strokes(e.ctx, to, kind, 0.1);
          return [];
        }),
      ),
    );
  out.push(
    read(
      'everything at once',
      await render(
        3,
        {
          ...START,
          levelA: 1,
          levelB: 1,
          cutoff: 1,
          resonance: 1,
          drive: 1,
          attack: 0,
          sustain: 1,
        },
        (e, to) => {
          new Bed(e.ctx, to).give(1, 0.05);
          e.on({ hz: 110 }, 0.05);
          for (const kind of ALL) strokes(e.ctx, to, kind, 1);
          return [];
        },
      ),
    ),
  );
  return out;
}

/** Beats a second of the rendered sum, counted from its own envelope. */
export async function beatRate(cents: number): Promise<number> {
  const secs = 12;
  const { x } = await render(
    secs,
    {
      ...START,
      waveA: 0,
      waveB: 0,
      detune: cents / 50,
      cutoff: 0.45,
      amount: 0,
      drive: 0,
      attack: 0,
      sustain: 1,
    },
    (e) => {
      e.on({ hz: 440 }, 0.02);
      return [];
    },
  );
  const step = RATE / 100;
  const env: number[] = [];
  for (let i = RATE; i + step < x.length; i += step) {
    let m = 0;
    for (let k = i; k < i + step; k++) m = Math.max(m, Math.abs(x[k] ?? 0));
    env.push(m);
  }
  const mean = env.reduce((s, v) => s + v, 0) / env.length;
  let best = 0;
  let rate = 0;
  for (let f = 0.2; f < 16; f += 0.01) {
    let re = 0;
    let im = 0;
    env.forEach((v, i) => {
      re += (v - mean) * Math.cos((2 * Math.PI * f * i) / 100);
      im += (v - mean) * Math.sin((2 * Math.PI * f * i) / 100);
    });
    if (Math.hypot(re, im) > best) {
      best = Math.hypot(re, im);
      rate = f;
    }
  }
  return rate;
}

/** Fall of the filter between one and two octaves above the corner, dB. */
export async function slope(): Promise<number> {
  const level = async (hz: number): Promise<number> => {
    const { x } = await render(
      1,
      {
        ...START,
        waveA: 0,
        levelB: 0,
        cutoff: Math.log2(500 / 60) / 8.2,
        resonance: 0,
        amount: 0,
        drive: 0,
        attack: 0,
        sustain: 1,
      },
      (e) => {
        e.on({ hz }, 0.02);
        return [];
      },
    );
    // the fundamental only: harmonics of the triangle sit higher and fall away faster
    let re = 0;
    let im = 0;
    for (let i = RATE / 2; i < RATE * 0.9; i++) {
      re += (x[i] ?? 0) * Math.cos((2 * Math.PI * hz * i) / RATE);
      im += (x[i] ?? 0) * Math.sin((2 * Math.PI * hz * i) / RATE);
    }
    return db(Math.hypot(re, im));
  };
  return (await level(1500)) - (await level(3000));
}

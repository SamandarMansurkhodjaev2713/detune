import { CEILING } from './out';
import {
  amountCents,
  attackS,
  cents,
  cutoffHz,
  decayS,
  octave,
  type Panel,
  releaseS,
  stageQ,
  wave,
} from '../state/params';

export interface Note {
  hz: number;
  /** Semitones between the voices on top of the detune. */
  interval?: number;
  /** Seconds to slide from the previous note. */
  glide?: number;
  /** Ends this many times lower, over `fallS` seconds. */
  fall?: number;
  fallS?: number;
}

/** A soft ceiling: straight up to 0.5, then it bends and never passes 0.74. */
const ceiling = (): Float32Array<ArrayBuffer> => {
  const c = new Float32Array(4097);
  for (let i = 0; i < c.length; i++) {
    const x = (i / (c.length - 1)) * 2 - 1;
    const a = Math.abs(x) * 3;
    c[i] = Math.sign(x) * (a < 0.5 ? a : 0.5 + 0.24 * Math.tanh((a - 0.5) / 0.24));
  }
  return c;
};
const tanh = (): Float32Array<ArrayBuffer> => {
  const c = new Float32Array(2049);
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh(((i / (c.length - 1)) * 2 - 1) * 4);
  return c;
};

/** A small room, about a second long, made of seeded noise so every render is the same. */
function room(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.round(ctx.sampleRate * 1.1);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  let seed = 440;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      seed = (seed * 16807) % 2147483647;
      const t = i / ctx.sampleRate;
      const open = 0.5 * Math.exp(-t * 5) + 0.06;
      low += (seed / 1073741823.5 - 1 - low) * open;
      d[i] = low * Math.exp(-t * 5.2) * Math.min(1, t / 0.004);
    }
  }
  return b;
}

/**
 * One voice, wired like the panel reads: two oscillators, drive, filter, envelope.
 * The oscillators never stop, so a note is only the envelope opening. That keeps clicks out.
 */
export class Engine {
  readonly tapA: AnalyserNode;
  readonly tapB: AnalyserNode;
  readonly tapOut: AnalyserNode;
  private readonly a: OscillatorNode;
  private readonly b: OscillatorNode;
  private readonly gainA: GainNode;
  private readonly gainB: GainNode;
  private readonly push: GainNode;
  private readonly makeup: GainNode;
  private readonly f1: BiquadFilterNode;
  private readonly f2: BiquadFilterNode;
  private readonly env: ConstantSourceNode;
  private readonly amount: GainNode;
  private readonly trim: GainNode;
  private readonly master: GainNode;
  private p: Panel;
  private note: Note = { hz: 220 };
  /** The envelope is a chain of exponentials, kept so its value is known at any moment. */
  private curve = [{ t: 0, from: 0, to: 0, tau: 1 }];

  constructor(
    readonly ctx: BaseAudioContext,
    panel: Panel,
    to: AudioNode = ctx.destination,
  ) {
    this.p = { ...panel };
    const g = (v = 1): GainNode => new GainNode(ctx, { gain: v });
    const tap = (): AnalyserNode =>
      new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: 0 });
    this.a = new OscillatorNode(ctx, { type: wave(panel.waveA), frequency: 220 });
    this.b = new OscillatorNode(ctx, { type: wave(panel.waveB), frequency: 220 });
    this.gainA = g(0);
    this.gainB = g(0);
    this.push = g();
    this.makeup = g();
    this.f1 = new BiquadFilterNode(ctx, { type: 'lowpass' });
    this.f2 = new BiquadFilterNode(ctx, { type: 'lowpass' });
    this.env = new ConstantSourceNode(ctx, { offset: 0 });
    this.amount = g(0);
    this.trim = g();
    this.master = g(0.85);
    this.tapA = tap();
    this.tapB = tap();
    this.tapOut = tap();
    const sum = g();
    const shaper = new WaveShaperNode(ctx, { curve: tanh(), oversample: '2x' });
    // tanh() above covers ±4, so the way in is scaled down by four
    const inScale = g(0.25);
    const vca = g(0);
    const wet = g(0.2);
    const rumble = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 24, Q: -3 });
    const verb = new ConvolverNode(ctx, { buffer: room(ctx) });
    const third = g(1 / 3);
    const top = new WaveShaperNode(ctx, { curve: ceiling() });

    this.a.connect(this.gainA).connect(sum);
    this.b.connect(this.gainB).connect(sum);
    this.gainA.connect(this.tapA);
    this.gainB.connect(this.tapB);
    sum.connect(this.push).connect(inScale).connect(shaper).connect(this.makeup);
    this.makeup.connect(this.f1).connect(this.f2).connect(vca);
    // two poles round off every corner of the envelope: a corner is what the ear takes for a click
    const round = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 95, Q: -6 });
    this.env.connect(round);
    round.connect(vca.gain);
    round.connect(this.amount);
    this.amount.connect(this.f1.detune);
    this.amount.connect(this.f2.detune);
    vca.connect(this.trim).connect(rumble).connect(this.master);
    rumble.connect(verb).connect(wet).connect(this.master);
    this.master.connect(third).connect(top);
    top.connect(this.tapOut);
    // the loudest note the panel can make stays under the ceiling of the whole page
    top.connect(g(CEILING / 0.74)).connect(to);
    this.apply(0);
    this.a.start();
    this.b.start();
    this.env.start();
  }

  /** Moves every control to where the panel stands, without a step in the sound. */
  set(panel: Panel): void {
    const old = this.p;
    this.p = { ...panel };
    const t = this.ctx.currentTime;
    this.swap(this.a, this.gainA, old.waveA, panel.waveA);
    this.swap(this.b, this.gainB, old.waveB, panel.waveB);
    this.apply(0.015, t);
    if (
      octave(old.octaveA) !== octave(panel.octaveA) ||
      octave(old.octaveB) !== octave(panel.octaveB)
    )
      this.tune(t, 0.012);
    const last = this.curve.at(-1);
    if (old.sustain !== panel.sustain && last && last.to > 0 && t > last.t)
      this.bend(t, panel.sustain, 0.03);
  }

  /** Everything falls silent, or comes back. */
  hush(on: boolean, tau: number, at = this.ctx.currentTime): void {
    this.master.gain.cancelScheduledValues(at);
    this.master.gain.setTargetAtTime(on ? 0 : 0.85, at, tau);
  }

  /** Loudness correction for one patch. */
  level(gain: number, at = this.ctx.currentTime): void {
    this.trim.gain.setTargetAtTime(gain, at, 0.02);
  }

  on(note: Note, t = this.ctx.currentTime): void {
    this.note = note;
    this.tune(t, note.glide ? note.glide / 3 : 0.003);
    if (note.fall && note.fallS) {
      const { a, b } = this.pitch();
      for (const [osc, hz] of [
        [this.a, a],
        [this.b, b],
      ] as const) {
        osc.frequency.cancelScheduledValues(t);
        osc.frequency.setValueAtTime(hz, t);
        osc.frequency.exponentialRampToValueAtTime(hz * note.fall, t + note.fallS);
      }
    }
    // aims past the top and turns round on reaching it, like a capacitor charging
    const from = this.value(t);
    const tau = Math.max(0.002, attackS(this.p.attack) / 1.6);
    const reach = tau * Math.log((1.25 - from) / 0.25);
    this.bend(t, 1.25, tau);
    this.bend(t + reach, this.p.sustain, Math.max(0.004, decayS(this.p.decay) / 3));
  }

  off(t = this.ctx.currentTime, atLeast = 0.012): void {
    this.bend(t, 0, Math.max(atLeast, releaseS(this.p.release) / 4));
  }

  /** What the envelope is at a moment, including moments already scheduled. */
  value(t: number): number {
    const c = this.curve.findLast((s) => s.t <= t) ?? { t: 0, from: 0, to: 0, tau: 1 };
    return c.to + (c.from - c.to) * Math.exp(-(t - c.t) / c.tau);
  }

  private bend(t: number, to: number, tau: number): void {
    const from = this.value(t);
    this.curve = this.curve.filter((s) => s.t < t).slice(-24);
    this.curve.push({ t, from, to, tau });
    this.env.offset.cancelScheduledValues(t);
    this.env.offset.setValueAtTime(from, t);
    this.env.offset.setTargetAtTime(to, t, tau);
  }

  private pitch(): { a: number; b: number } {
    const { hz, interval = 0 } = this.note;
    return {
      a: hz * 2 ** octave(this.p.octaveA),
      b: hz * 2 ** (octave(this.p.octaveB) + interval / 12),
    };
  }

  private tune(t: number, tau: number): void {
    const { a, b } = this.pitch();
    this.a.frequency.cancelScheduledValues(t);
    this.b.frequency.cancelScheduledValues(t);
    this.a.frequency.setTargetAtTime(a, t, tau);
    this.b.frequency.setTargetAtTime(b, t, tau);
  }

  private apply(tau: number, t = 0): void {
    const p = this.p;
    const [q1, q2] = stageQ(p.resonance);
    const push = 0.55 * 2 ** (p.drive * 3.4);
    const to = (x: AudioParam, v: number): void => {
      if (tau) x.setTargetAtTime(v, t, tau);
      else x.value = v;
    };
    to(this.b.detune, cents(p));
    to(this.gainA.gain, p.levelA ** 1.5 * 0.7);
    to(this.gainB.gain, p.levelB ** 1.5 * 0.7);
    to(this.push.gain, push);
    // more drive is more colour, not more volume
    // and a ringing filter is turned down by half of what it adds, by more where it starts to whistle
    const ring = 0.5 * p.resonance + 0.35 * p.resonance ** 8;
    to(this.makeup.gain, (0.6 / Math.tanh(push) ** 0.9) * 10 ** -ring);
    to(this.f1.frequency, cutoffHz(p.cutoff));
    to(this.f2.frequency, cutoffHz(p.cutoff));
    to(this.f1.Q, q1);
    to(this.f2.Q, q2);
    to(this.amount.gain, amountCents(p.amount));
  }

  /** A new waveform starts from another point of the wave, so the voice dips for the change. */
  private swap(osc: OscillatorNode, gain: GainNode, was: number, now: number): void {
    if (wave(was) === wave(now)) return;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(0, t, 0.004);
    setTimeout(() => {
      osc.type = wave(now);
      this.apply(0.012, this.ctx.currentTime);
    }, 30);
  }

  dispose(): void {
    for (const n of [this.a, this.b, this.env]) n.stop();
    this.master.disconnect();
  }
}

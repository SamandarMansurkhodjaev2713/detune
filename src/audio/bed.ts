/** What an instrument that is switched on does while nobody plays: it hums, and its two voices leak through. */
export interface Mood {
  /** The two voices. */
  tone: number;
  /** Breath of the circuit. */
  hiss: number;
  /** The transformer. */
  mains: number;
  /** Where the top is cut, hertz. */
  cut: number;
}

/** Every part of the page is another distance to the circuit. */
const MOODS: Record<string, Mood> = {
  hero: { tone: 0.011, hiss: 0.0012, mains: 0.003, cut: 620 },
  play: { tone: 0.012, hiss: 0.0016, mains: 0.003, cut: 900 },
  filter: { tone: 0.017, hiss: 0.0014, mains: 0.002, cut: 900 },
  envelope: { tone: 0.02, hiss: 0.0008, mains: 0.001, cut: 1200 },
  sequence: { tone: 0.004, hiss: 0.0014, mains: 0.002, cut: 700 },
  // the lid is off
  apart: { tone: 0.012, hiss: 0.005, mains: 0.011, cut: 2600 },
  back: { tone: 0.005, hiss: 0.0022, mains: 0.014, cut: 420 },
  zero: { tone: 0.016, hiss: 0.0008, mains: 0.001, cut: 760 },
};
const REST: Mood = { tone: 0.007, hiss: 0.0012, mains: 0.003, cut: 520 };

/** The quiet ground under the page. Its beat is the beat of the lines, because the same knob makes both. */
export class Bed {
  private readonly b: OscillatorNode[] = [];
  private readonly low: BiquadFilterNode;
  private readonly tone: GainNode;
  private readonly hiss: GainNode;
  private readonly mains: GainNode;
  private readonly all: GainNode;
  private was = '';

  constructor(
    private readonly ctx: BaseAudioContext,
    to: AudioNode,
  ) {
    const g = (gain = 0): GainNode => new GainNode(ctx, { gain });
    this.all = g(0);
    this.tone = g();
    this.hiss = g();
    this.mains = g();
    this.low = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: -2 });
    this.all.connect(to);
    this.low.connect(this.tone).connect(this.all);
    const osc = (
      type: OscillatorType,
      hz: number,
      gain: number,
      into: AudioNode,
    ): OscillatorNode => {
      const o = new OscillatorNode(ctx, { type, frequency: hz });
      o.connect(g(gain)).connect(into);
      o.start();
      return o;
    };
    // the pair at 220 beats as often as the readout says; an octave lower gives it a floor
    osc('sawtooth', 220, 0.6, this.low);
    this.b.push(osc('sawtooth', 220, 0.6, this.low));
    osc('triangle', 110, 0.7, this.low);
    this.b.push(osc('triangle', 110, 0.7, this.low));
    for (const [hz, v] of [
      [50, 0.5],
      [100, 1],
      [200, 0.35],
      [300, 0.22],
    ] as const)
      osc('sine', hz, v, this.mains);
    this.mains.connect(this.all);
    // four seconds of noise made from a seed, joined to itself without a seam
    const n = Math.round(ctx.sampleRate * 4);
    const seam = Math.round(ctx.sampleRate * 0.25);
    const raw = new Float32Array(n + seam);
    let seed = 1234;
    for (let i = 0; i < raw.length; i++) {
      seed = (seed * 16807) % 2147483647;
      raw[i] = seed / 1073741823.5 - 1;
    }
    const loop = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = loop.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const k = Math.min(1, i / seam);
      d[i] = (raw[i] ?? 0) * Math.sqrt(k) + (k < 1 ? (raw[n + i] ?? 0) * Math.sqrt(1 - k) : 0);
    }
    const noise = new AudioBufferSourceNode(ctx, { buffer: loop, loop: true });
    noise
      .connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 2300, Q: 0.4 }))
      .connect(this.hiss)
      .connect(this.all);
    noise.start();
  }

  /** `level` is a loudness of its own that a section may give: the note under the pen, the open filter. */
  set(scene: string, cents: number, level: number, bright: number): void {
    const m = MOODS[scene] ?? REST;
    const tone = m.tone * level;
    const cut = m.cut * bright;
    const key = [scene, cents, tone.toFixed(4), cut.toFixed(0)].join();
    if (key === this.was) return;
    this.was = key;
    const t = this.ctx.currentTime;
    const to = (p: AudioParam, v: number, tau: number): void => {
      p.setTargetAtTime(v, t, tau);
    };
    to(this.tone.gain, tone, 0.09);
    to(this.hiss.gain, m.hiss, 0.5);
    to(this.mains.gain, m.mains, 0.5);
    to(this.low.frequency, cut, 0.12);
    for (const o of this.b) to(o.detune, cents, 0.06);
  }

  /** Steps back behind a note, or away altogether. */
  give(way: number, tau = 0.3, at = this.ctx.currentTime): void {
    this.all.gain.setTargetAtTime(way, at, tau);
  }
}

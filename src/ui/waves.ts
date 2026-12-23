import type { Engine } from '../audio/engine';
import { player } from '../audio/player';
import { d1 } from '../state/instrument';
import { cents, cutoffHz, filterGain, octave, type Panel, ratio } from '../state/params';

const POINTS = 256;
const CYCLES = 3;
export const HARMONICS = 24;

/** Strength of the n-th harmonic of a waveform, signed. */
export const harmonic = (wave: number, n: number): number => {
  const w = Math.round(wave * 2);
  if (w === 1) return 0.64 / n;
  if (n % 2 === 0) return 0;
  return w === 2 ? 1.27 / n : (n % 4 === 1 ? 0.81 : -0.81) / (n * n);
};
const pure = (wave: number, x: number): number => {
  const f = x - Math.floor(x);
  const w = Math.round(wave * 2);
  if (w === 1) return 2 * f - 1;
  if (w === 2) return f < 0.5 ? 1 : -1;
  return f < 0.25 ? 4 * f : f < 0.75 ? 2 - 4 * f : 4 * f - 4;
};

/** Three periods of voice A, of voice B, and of what leaves the socket. */
export class Waves {
  readonly a = new Float32Array(POINTS);
  readonly b = new Float32Array(POINTS);
  readonly out = new Float32Array(POINTS);
  /** True when the lines come from the sound itself. */
  live = false;
  private readonly raw = [0, 1, 2].map(() => new Float32Array(2048));
  private gain = 1;

  read(beat: number): void {
    const e = player.engine;
    this.live = Boolean(e && d1.sounding && player.awake);
    if (e && this.live) this.tap(e);
    else this.model(d1.panel, beat);
  }

  private tap(e: Engine): void {
    const [ra, rb, ro] = this.raw;
    if (!ra || !rb || !ro) return;
    e.tapA.getFloatTimeDomainData(ra as Float32Array<ArrayBuffer>);
    e.tapB.getFloatTimeDomainData(rb as Float32Array<ArrayBuffer>);
    e.tapOut.getFloatTimeDomainData(ro as Float32Array<ArrayBuffer>);
    const period = e.ctx.sampleRate / (d1.hz * 2 ** octave(d1.panel.octaveA));
    const width = Math.min(1500, period * CYCLES);
    // the picture starts where voice A crosses zero going up, so A stands still and B drifts past it
    let from = 1;
    while (from < 2047 - width && !((ra[from - 1] ?? 0) < 0 && (ra[from] ?? 0) >= 0)) from++;
    let peak = 0.02;
    for (const v of ro) peak = Math.max(peak, Math.abs(v));
    this.gain += (0.9 / Math.max(peak, 0.12) - this.gain) * 0.08;
    const la = d1.panel.levelA ** 1.5 * 0.7 || 1;
    const lb = d1.panel.levelB ** 1.5 * 0.7 || 1;
    for (let i = 0; i < POINTS; i++) {
      const at = Math.min(2047, Math.round(from + (i / (POINTS - 1)) * width));
      this.a[i] = Math.max(-1, Math.min(1, ((ra[at] ?? 0) / la) * 0.9));
      this.b[i] = Math.max(-1, Math.min(1, ((rb[at] ?? 0) / lb) * 0.9));
      this.out[i] = Math.max(-1, Math.min(1, (ro[at] ?? 0) * this.gain));
    }
  }

  private model(p: Panel, beat: number): void {
    const hz = 220 * 2 ** octave(p.octaveA);
    const up = 2 ** (octave(p.octaveB) - octave(p.octaveA)) * ratio(cents(p));
    const cut = cutoffHz(p.cutoff);
    const pass = Array.from({ length: HARMONICS }, (_, i) =>
      filterGain((i + 1) * hz, cut, p.resonance),
    );
    const passB = Array.from({ length: HARMONICS }, (_, i) =>
      filterGain((i + 1) * hz * up, cut, p.resonance),
    );
    let peak = 0.05;
    for (let i = 0; i < POINTS; i++) {
      const x = (i / (POINTS - 1)) * CYCLES;
      this.a[i] = pure(p.waveA, x) * 0.85;
      this.b[i] = pure(p.waveB, x * up + beat) * 0.85;
      let sum = 0;
      for (let n = 1; n <= HARMONICS; n++) {
        const a = harmonic(p.waveA, n);
        const b = harmonic(p.waveB, n);
        if (a) sum += p.levelA * a * (pass[n - 1] ?? 0) * Math.sin(2 * Math.PI * n * x);
        if (b)
          sum += p.levelB * b * (passB[n - 1] ?? 0) * Math.sin(2 * Math.PI * n * (x * up + beat));
      }
      this.out[i] = sum;
      peak = Math.max(peak, Math.abs(sum));
    }
    // scaled by the levels rather than by the peak, so cancelling voices look as quiet as they are
    const scale = Math.min(0.5, 0.95 / peak);
    for (let i = 0; i < POINTS; i++) this.out[i] = (this.out[i] ?? 0) * scale;
  }
}

export const path = (w: Float32Array, width: number, height: number): string => {
  let d = '';
  for (let i = 0; i < w.length; i += 2)
    d += `${i ? 'L' : 'M'}${((i / (w.length - 2)) * width).toFixed(1)} ${(height / 2 - ((w[i] ?? 0) * height) / 2.2).toFixed(1)}`;
  return d;
};

import { clamp } from '../state/params';
import { smooth } from './loop';

/** Seconds from the click of the knob into its zero. */
export const SEAT = 0.7;
export const HUSH = 1.6;
/** Seconds for the small words to leave. */
const VEIL = 0.12;
export const LEAVE = 4.3;
export const BACK = 0.75;

/** The note beats four times, weaker each time: seconds after the hush, and force. Far below three a second. */
export const BEATS = [
  [0, 1],
  [0.6, 0.85],
  [1.22, 0.72],
  [1.84, 0.6],
] as const;
/** How loud the two voices are when they sound as one; every beat sends a wave through the picture. */
export const swell = (s: number): number =>
  BEATS.reduce((sum, [at, force]) => {
    const t = s - at;
    return t <= 0 ? sum : sum + force * (1 - Math.exp(-t / 0.05)) * Math.exp(-t / 0.34);
  }, 0);

/** How far a wave has come after `t` seconds, 1 is the farthest corner. The first one bursts, the others walk. */
const reach = (t: number, first: boolean): number =>
  first ? 1.3 * (1 - (1 - clamp(t / 1.2)) ** 2) : clamp(t / 1.9) * 1.3;

/** A second pair of gratings, printed over the whole picture round the big knob. */
export interface Field {
  /** How far from the knob the rings have come, 1 is the farthest corner. */
  cover: number;
  /** Width of a line, part of the pitch. */
  ink: number;
  /** How far the red ink has come. */
  flood: number;
  /** 1 when the knob itself has become rings. */
  melt: number;
  /** The waves on their way outwards: how far, and how strong. */
  fronts: [number, number, number, number];
  forces: [number, number, number, number];
}

/**
 * What happens when a hand brings the two voices together. While it is on its way the rings spread from the
 * knob and their beat slows down. At zero everything lands and stops, without a sound or a movement. Then the
 * two sound as one, in four beats: the first wave carries red ink out of the knob over the whole window, and
 * the knob dissolves in it; the
 * others run through the lines, and all of it goes back into the knob.
 */
export class Moment {
  /** Seconds since zero, or -1. */
  t = -1;
  readonly field: Field = {
    cover: 0,
    ink: 0,
    flood: 0,
    melt: 0,
    fronts: [0, 0, 0, 0],
    forces: [0, 0, 0, 0],
  };
  /** 1 when the camera stands above the knob. */
  view = 0;
  private near = 0;
  private wait = 0;
  private from = 0;
  private rate = 1;

  get on(): boolean {
    return this.t >= 0;
  }

  start(): void {
    this.t = 0;
    this.rate = 1;
    this.from = this.near;
  }

  /** The visitor has seen enough: straight to the way back. */
  hurry(): void {
    if (this.on) this.rate = this.t < LEAVE ? 14 : 2;
  }

  /** `near` is how close a turning hand is to zero, 0 to 1. True while anything moves. */
  step(dt: number, near: number): boolean {
    const f = this.field;
    if (!this.on) {
      // small words have to be gone before the first ring
      this.wait = near > 0 ? this.wait + dt : 0;
      if (near > 0 && this.wait < VEIL) return true;
      this.near += (near - this.near) * (1 - Math.exp(-dt / 0.14));
      if (Math.abs(near - this.near) < 0.004) this.near = near;
      f.cover = this.near * 0.85;
      f.ink = 0.34 * Math.min(1, this.near * 2.5);
      f.flood = f.melt = this.view = 0;
      return this.near !== near || near > 0;
    }
    this.t += dt * this.rate;
    if (this.rate > 2 && this.t > LEAVE) this.rate = 1.6;
    const ring = this.t - HUSH;
    const home = clamp((this.t - LEAVE) / BACK);
    const shut = 1 - home * home;
    f.cover = Math.max(this.from * 0.85, smooth(this.t / SEAT)) * shut;
    f.ink = (0.5 - 0.2 * smooth(ring / 0.5)) * Math.min(1, shut * 3);
    // the first wave brings the red ink with it
    f.flood = Math.min(1, reach(ring, true)) * shut;
    f.melt = smooth(ring / 0.22) * (1 - smooth(home * 2.2));
    BEATS.forEach(([at, force], i) => {
      f.fronts[i] = reach(ring - at, i === 0);
      f.forces[i] = ring > at ? force * (1 - home) : 0;
    });
    this.view = smooth(this.t / SEAT) * (1 - smooth(home));
    if (home >= 1) {
      this.t = -1;
      this.near = 0;
      f.cover = f.ink = f.flood = f.melt = this.view = 0;
    }
    return true;
  }
}

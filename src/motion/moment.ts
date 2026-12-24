import { clamp } from '../state/params';
import { smooth } from './loop';

/** Seconds from the click of the knob into its zero. */
export const SEAT = 0.7;
export const HUSH = 1.6;
export const LEAVE = 4.3;
export const BACK = 0.75;

/** How loud the two voices are when they sound as one; the same curve moves the picture and the sound. */
export const swell = (s: number): number =>
  s <= 0 ? 0 : (1 - Math.exp(-s / 0.09)) * Math.exp(-s / 1.25);

/** A second pair of gratings, printed over the whole picture round the big knob. */
export interface Field {
  /** How far from the knob the rings have come, 1 is the farthest corner. */
  cover: number;
  /** Width of a line, part of the pitch. */
  ink: number;
  /** How far the red ink has come. */
  flood: number;
  /** 1 when nothing of the instrument is left on the sheet but the knob. */
  bare: number;
  /** Size and phase of the wave that runs through the lines. */
  wave: number;
  phase: number;
}

/**
 * What happens when a hand brings the two voices together. While it is on its way the rings spread from the
 * knob and their beat slows down. At zero everything lands and stops, without a sound or a movement. Then the
 * two sound as one: red goes out of the knob over the whole window and comes back into it.
 */
export class Moment {
  /** Seconds since zero, or -1. */
  t = -1;
  readonly field: Field = { cover: 0, ink: 0, flood: 0, bare: 0, wave: 0, phase: 0 };
  /** 1 when the camera stands above the knob. */
  view = 0;
  private near = 0;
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
      this.near += (near - this.near) * (1 - Math.exp(-dt / 0.14));
      if (Math.abs(near - this.near) < 0.004) this.near = near;
      f.cover = this.near * 0.85;
      f.ink = 0.34 * Math.min(1, this.near * 2.5);
      f.flood = f.bare = f.wave = this.view = 0;
      return this.near !== near || near > 0;
    }
    this.t += dt * this.rate;
    if (this.rate > 2 && this.t > LEAVE) this.rate = 1.6;
    const ring = this.t - HUSH;
    const home = clamp((this.t - LEAVE) / BACK);
    const shut = 1 - home * home;
    f.cover = Math.max(this.from * 0.85, smooth(this.t / SEAT)) * shut;
    f.wave = swell(ring) * (1 - home);
    f.ink = (0.5 - 0.2 * smooth(ring / 0.5)) * Math.min(1, shut * 3);
    f.flood = ring > 0 ? (1 - (1 - clamp(ring / 0.8)) ** 2.6) * shut : 0;
    f.phase = Math.max(0, ring) * 1.5;
    this.view = smooth(this.t / SEAT) * (1 - smooth(home));
    f.bare = smooth((this.t - 0.15) / (SEAT - 0.15)) * (1 - smooth(home * 1.4));
    if (home >= 1) {
      this.t = -1;
      this.near = 0;
      f.cover = f.ink = f.flood = f.bare = f.wave = this.view = 0;
    }
    return true;
  }
}

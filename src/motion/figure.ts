import { STEP_SPOTS } from '../state/layout';
import { smooth, tall } from './loop';

/** The number of a step, printed on the paper in front of its key. */
export interface Figure {
  /** Which of the sixteen, from 0. */
  is: number;
  /** Middle and half sizes on the paper, metres. */
  at: [number, number, number, number];
  /** 0 is clean paper. */
  on: number;
  /** 1 is a full print, 0 is only the two gratings: that step rests. */
  loud: number;
  /** How far the red plate is from the black one, parts of the figure. */
  shift: number;
}

/** A step that sounds is stamped: the red plate lands beside the black one and jumps to it. */
export class Stamp {
  readonly figure: Figure = { is: 0, at: [0, 0.133, 0.049, 0.0285], on: 0, loud: 0, shift: 0 };
  private x = 0;
  private been = false;
  /** Seconds since the last number: a thrown page skips some, or a third of the window would flicker. */
  private since = 1;

  /** `near` is how much of the picture belongs to the sixteen steps. True while something moves. */
  step(
    dt: number,
    now: number,
    sounds: boolean,
    running: boolean,
    near: number,
    cents: number,
  ): boolean {
    const f = this.figure;
    if (now >= 0) this.been = true;
    f.on = this.been ? smooth(near * 1.6 - 0.6) : 0;
    const rest = 0.012 + cents * 0.0022;
    // seven steps a second would flicker, so a running row only shows the ones that are heard
    this.since += dt;
    const next = now >= 0 && now !== f.is && (sounds || !running);
    if (next && (this.since > 0.12 || !f.on)) {
      this.since = 0;
      f.is = now;
      f.loud = Number(sounds);
      f.shift = sounds ? 0.2 : rest;
      // with no way to walk to it the number is simply there
      if (!f.on) this.x = STEP_SPOTS[now]?.x ?? 0;
    } else if (now >= 0 && now === f.is) f.loud = Number(sounds);
    f.shift += (rest - f.shift) * (1 - Math.exp(-dt / 0.07));
    if (Math.abs(rest - f.shift) < 0.0006) f.shift = rest;
    const to = STEP_SPOTS[f.is]?.x ?? 0;
    this.x += (to - this.x) * (1 - Math.exp(-dt / 0.06));
    if (Math.abs(to - this.x) < 0.0002) this.x = to;
    f.at = tall.matches ? [this.x, 0.13, 0.042, 0.026] : [this.x, 0.133, 0.049, 0.0285];
    return f.on > 0 && (next || f.shift !== rest || this.x !== to);
  }
}

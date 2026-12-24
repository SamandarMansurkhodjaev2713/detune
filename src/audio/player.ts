import { d1 } from '../state/instrument';
import { midiHz, START } from '../state/params';
import { Engine } from './engine';
import { HUSH, LEAVE } from '../motion/moment';
import { keep, recall } from '../state/store';
import { Bed } from './bed';
import { Out } from './out';
import { unison } from './unison';
import { type Patch, RIFF, RIFF_STEP } from './patches';

interface Job {
  step: number;
  next: number;
  i: number;
  play: (i: number, t: number) => void;
}

/** A note is never shorter than this, seconds: a quick click on a key has to be heard as well. */
const SHORTEST = 0.2;
/** A note that nobody holds, seconds. */
const BLIP = 0.42;

/** Starts and stops notes. Nothing is created until somebody asks for sound. */
class Player {
  engine: Engine | null = null;
  patch = '';
  ctx: AudioContext | null = null;
  out: Out | null = null;
  /** What the visitor has said about sound: yes, no, or nothing yet. */
  wish = recall<boolean>('sound');
  private bed: Bed | null = null;
  private plucked = 0;
  /** Zero lasts until then, seconds of the sound card: a released key does not bring the ground back. */
  private hushed = 0;
  private job: Job | null = null;
  private timer = 0;
  private ahead: { t: number; key: number }[] = [];
  private keys: number[] = [];
  private held = false;
  /** When the held note began, by the clock of the sound card and by the clock on the wall. */
  private since = { card: 0, wall: 0 };
  private ending = 0;
  private cut: (() => void) | null = null;

  /** Must be called from a click, a key or a finished tap. */
  wake(): Engine | null {
    if (!this.ctx) {
      if (!('AudioContext' in window)) return null;
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.out = new Out(this.ctx);
      this.engine = new Engine(this.ctx, d1.panel, this.out.in);
      this.bed = new Bed(this.ctx, this.out.in);
      this.bed.give(1, 0.9);
      // it starts a little after it is asked to, and the page may be asleep by then
      this.ctx.addEventListener('statechange', () => document.dispatchEvent(new Event('sound')));
      d1.subscribe(() => this.engine?.set(d1.panel));
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    if (!this.wish) this.say(true);
    this.out?.open(true);
    return this.engine;
  }

  /** The browser lets the page sound only from a press, and not every press counts in every browser. */
  nudge(): void {
    if (this.wish && this.ctx && this.ctx.state !== 'running' && !document.hidden)
      void this.ctx.resume();
  }

  /** The row or a patch is playing: a control that is turned is heard without a note of its own. */
  get busy(): boolean {
    return d1.running || this.patch !== '';
  }

  /** A press on the instrument itself. It sounds at once, unless the visitor has switched the sound off. */
  hear(): boolean {
    if (this.wish === false) {
      document.dispatchEvent(new Event('ask'));
      return false;
    }
    this.hold();
    return this.held;
  }

  /** A note that ends by itself; another one before its end makes it longer. */
  blip(seconds = BLIP): void {
    clearTimeout(this.ending);
    if (!this.held && !this.hear()) return;
    this.ending = window.setTimeout(() => {
      this.release();
    }, seconds * 1000);
  }

  /** One key of the row, heard as it is switched on. */
  step(i: number): void {
    if (this.busy) return;
    if (this.wish === false) {
      document.dispatchEvent(new Event('ask'));
      return;
    }
    const e = this.wake();
    if (!e || !this.ctx) return;
    const t = this.ctx.currentTime + 0.004;
    e.on({ hz: midiHz(RIFF[i] ?? 45) }, t);
    e.off(t + RIFF_STEP * 1.4);
  }

  get awake(): boolean {
    return this.wish === true && this.ctx?.state === 'running';
  }

  /** The switch in the top row. */
  turn(on: boolean): void {
    if (on) this.wake();
    else {
      this.say(false);
      this.stop();
      this.out?.open(false);
      const ctx = this.ctx;
      // nothing is worked out for a loudspeaker that is off
      setTimeout(() => {
        if (!this.wish) void ctx?.suspend();
      }, 260);
    }
  }

  private say(on: boolean): void {
    this.wish = on;
    keep('sound', on);
    document.dispatchEvent(new Event('sound'));
  }

  /** Another tab: the sound leaves with the page and comes back with it. */
  away(hidden: boolean): void {
    if (!this.ctx || !this.wish) return;
    this.out?.open(!hidden, hidden ? 0.05 : 0.3);
    const ctx = this.ctx;
    if (hidden)
      setTimeout(() => {
        if (document.hidden) void ctx.suspend();
      }, 320);
    else void ctx.resume();
  }

  /** The next page is on its way: the sound goes with this one, without a cut. */
  leave(): void {
    this.out?.open(false, 0.02);
  }

  /** Back again, and the browser had kept the page. */
  back(): void {
    this.out?.open(this.wish === true, 0.2);
  }

  /** The ground under the page changes with the place and with what the scroll does there. */
  ground(scene: string, cents: number, level: number, bright: number): void {
    if (this.awake) this.bed?.set(scene, cents, level, bright);
  }

  /** One step of the row, played by the scroll. */
  pluck(step: number): void {
    const e = this.engine;
    if (!e || !this.ctx || !this.awake || !d1.steps[step]) return;
    const t = this.ctx.currentTime;
    if (t - this.plucked < 0.05) return;
    this.plucked = t;
    e.on({ hz: midiHz(RIFF[step] ?? 45) }, t + 0.003);
    e.off(t + RIFF_STEP * 0.72);
  }

  hold(midi = 57): void {
    clearTimeout(this.ending);
    const e = this.wake();
    if (!e || !this.ctx) return;
    this.stopJob();
    this.held = true;
    this.since = { card: this.ctx.currentTime, wall: performance.now() };
    d1.hz = midiHz(midi);
    e.on({ hz: d1.hz }, this.ctx.currentTime + 0.004);
    this.mark();
  }

  release(): void {
    clearTimeout(this.ending);
    if (!this.held) return;
    const left = SHORTEST - ((this.ctx?.currentTime ?? 0) - this.since.card);
    // the sound card may still be waking up, but nobody waits for it longer than a second
    if (left > 0.01 && performance.now() - this.since.wall < 1000) {
      this.ending = window.setTimeout(
        () => {
          this.release();
        },
        left * 1000 + 4,
      );
      return;
    }
    this.held = false;
    this.keys = [];
    this.engine?.off();
    this.mark();
  }

  /** Last note priority, as on the instrument. */
  keyDown(midi: number): void {
    this.keys.push(midi);
    this.hold(midi);
  }

  keyUp(midi: number): void {
    this.keys = this.keys.filter((k) => k !== midi);
    const back = this.keys.at(-1);
    if (back === undefined) this.release();
    else this.hold(back);
  }

  run(): void {
    if (d1.running) {
      this.stop();
      return;
    }
    const e = this.wake();
    if (!e) return;
    this.stopJob();
    this.held = false;
    d1.running = true;
    this.start(RIFF_STEP, (i, t) => {
      const key = i % 16;
      this.ahead.push({ t, key });
      if (!d1.steps[key]) return;
      e.on({ hz: midiHz(RIFF[key] ?? 45) }, t);
      e.off(t + RIFF_STEP * 0.72);
    });
  }

  playPatch(p: Patch): void {
    const e = this.wake();
    if (!e || !this.ctx) return;
    this.stopJob();
    this.held = false;
    this.patch = p.id;
    d1.load(p.panel);
    e.level(p.trim);
    this.start(p.step, (i, t) => patchNote(e, p, i, t));
  }

  /** Two pitches that were never meant to meet. */
  wrong(a: number, b: number): void {
    const e = this.wake();
    if (!e || !this.ctx) return;
    this.stopJob();
    this.held = true;
    d1.load({ ...START, detune: 0, cutoff: 0.5, amount: 0, sustain: 0.8 });
    e.on({ hz: b, interval: 12 * Math.log2(a / b) }, this.ctx.currentTime + 0.004);
    this.mark();
  }

  /** Zero: silence, then the two voices as one. Only for those who are already listening. */
  tuned(): void {
    const e = this.engine;
    if (!e || !this.ctx || !this.awake) return;
    const t = this.ctx.currentTime;
    e.hush(true, 0.02);
    e.hush(false, 0.5, t + HUSH + 0.6);
    this.bed?.give(0, 0.04);
    this.bed?.give(1, 0.8, t + LEAVE);
    this.hushed = t + LEAVE;
    this.cut = unison(this.ctx, d1.hz / 2, t, this.out?.in);
  }

  /** The visitor did not want to wait. */
  untuned(): void {
    this.cut?.();
    if (this.cut) {
      this.engine?.hush(false, 0.12);
      this.bed?.give(1, 0.4);
      this.hushed = 0;
    }
    this.cut = null;
  }

  stop(): void {
    clearTimeout(this.ending);
    this.stopJob();
    this.held = false;
    this.engine?.off();
    this.mark();
  }

  /** Called once a frame: the lit key follows the sound card, not a timer. */
  sync(): void {
    if (!this.ctx || !this.job) return;
    const t = this.ctx.currentTime - (this.ctx.outputLatency || 0);
    while (this.ahead[0] && this.ahead[0].t <= t) d1.now = this.ahead.shift()?.key ?? -1;
  }

  private start(step: number, play: Job['play']): void {
    if (!this.ctx) return;
    this.job = { step, next: this.ctx.currentTime + 0.06, i: 0, play };
    this.timer = window.setInterval(() => this.pump(), 25);
    this.pump();
    this.mark();
  }

  private pump(): void {
    const j = this.job;
    if (!this.ctx || !j) return;
    const now = this.ctx.currentTime;
    // after a stall the missed notes are dropped rather than played all at once
    if (j.next < now) j.next = now + 0.02;
    while (j.next < now + 0.14) {
      j.play(j.i, j.next);
      j.next += j.step;
      j.i++;
    }
  }

  private stopJob(): void {
    clearInterval(this.timer);
    this.job = null;
    this.ahead = [];
    d1.now = -1;
    d1.running = false;
    if (this.patch) this.engine?.level(1);
    this.patch = '';
  }

  private mark(): void {
    d1.sounding = this.held || this.job !== null;
    if ((this.ctx?.currentTime ?? 0) >= this.hushed) this.bed?.give(d1.sounding ? 0.25 : 1);
    d1.changed();
  }
}

/** Shared with the offline render that measures loudness. */
export function patchNote(e: Engine, p: Patch, i: number, t: number): void {
  const midi = p.notes[i % p.notes.length];
  if (!midi) return;
  const hz = midiHz(midi);
  e.on(
    {
      hz,
      interval: (p.interval ?? 0) + (p.turns && i % 2 ? 12 : 0),
      ...(p.glide ? { glide: p.glide } : {}),
      ...(p.fall ? { fall: p.fall, fallS: p.hold } : {}),
    },
    t,
  );
  e.off(t + p.hold);
}

export const player = new Player();

import { d1 } from '../state/instrument';
import { midiHz, START } from '../state/params';
import { Engine } from './engine';
import { HUSH } from '../motion/moment';
import { unison } from './unison';
import { type Patch, RIFF, RIFF_STEP } from './patches';

interface Job {
  step: number;
  next: number;
  i: number;
  play: (i: number, t: number) => void;
}

/** Starts and stops notes. Nothing is created until somebody asks for sound. */
class Player {
  engine: Engine | null = null;
  patch = '';
  private ctx: AudioContext | null = null;
  private job: Job | null = null;
  private timer = 0;
  private ahead: { t: number; key: number }[] = [];
  private keys: number[] = [];
  private held = false;
  private cut: (() => void) | null = null;

  /** Must be called from a click, a key or a finished tap. */
  wake(): Engine | null {
    if (!this.ctx) {
      if (!('AudioContext' in window)) return null;
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.engine = new Engine(this.ctx, d1.panel);
      d1.subscribe(() => this.engine?.set(d1.panel));
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    return this.engine;
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  get awake(): boolean {
    return this.ctx?.state === 'running';
  }

  hold(midi = 57): void {
    const e = this.wake();
    if (!e || !this.ctx) return;
    this.stopJob();
    this.held = true;
    d1.hz = midiHz(midi);
    e.on({ hz: d1.hz }, this.ctx.currentTime + 0.004);
    this.mark();
  }

  release(): void {
    if (!this.held) return;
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
    this.cut = unison(this.ctx, d1.hz / 2, t);
  }

  /** The visitor did not want to wait. */
  untuned(): void {
    this.cut?.();
    if (this.cut) this.engine?.hush(false, 0.12);
    this.cut = null;
  }

  stop(): void {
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

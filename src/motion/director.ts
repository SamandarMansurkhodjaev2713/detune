import type { Frame, Stage } from '../gl/stage';
import { mix, type Shot, type ShotName, TALL, WIDE } from '../gl/shots';
import { d1 } from '../state/instrument';
import { SPOTS, STEP_SPOTS } from '../state/layout';
import { beats, cents, clamp, fold, octave } from '../state/params';
import { $, $$ } from '../ui/dom';
import type { Drawings } from '../ui/drawings';
import { Waves } from '../ui/waves';
import { calm, loop, smooth, tall } from './loop';

interface Part {
  name: ShotName;
  top: number;
  height: number;
}
/** One cent on paper is about five times what it is in the ear, or the eye would miss it. */
const ENLARGE = 0.003;
/** Sections where the model is seen from the player's side and can be worked by hand. */
const WORKING = new Set<ShotName>(['hero', 'play', 'filter', 'sequence', 'zero', 'patches']);

/** Turns the scroll position and the instrument into one frame. */
export class Director {
  stage: Stage | null = null;
  /** How far the picture is parted for the menu, 0 to 1, and where it is going. */
  parted = 0;
  partedTo = 0;
  /** Starts high and settles: the two plates of the intro. */
  arrive = 0;
  private parts: Part[] = [];
  private vh = 1;
  private beat = 0;
  private drift = 1;
  private idle = 0;
  private detune = cents(d1.panel);
  private lag = 0;
  private lastY = scrollY;
  private turn = 0;
  private tilt = 0;
  private spin = 0;
  private held = false;
  private mono = 0;
  private flatUntil = 0;
  private flatFrom = 0;
  private readonly waves = new Waves();
  private readonly panel = $('.panel');
  private readonly knobs = $$('.panel [data-ctl]');
  private readonly keys = $$('.panel [data-step]');
  private dirty = true;
  private css = '';
  private slow = 0;
  private cutTo: ShotName | null = null;

  constructor(private readonly draw: Drawings) {
    this.measure();
    new ResizeObserver(() => {
      this.measure();
    }).observe(document.body);
    addEventListener('resize', () => {
      this.measure();
    });
    addEventListener(
      'scroll',
      () => {
        this.touch();
      },
      { passive: true },
    );
    d1.subscribe(() => {
      this.touch();
    });
    const c = $('#stage');
    if (c) this.hand(c);
    loop.add((dt, now) => this.tick(dt, now));
  }

  measure(): void {
    this.vh = innerHeight;
    this.parts = $$('[data-shot]').map((e) => ({
      name: e.dataset.shot as ShotName,
      top: e.getBoundingClientRect().top + scrollY,
      height: e.offsetHeight,
    }));
    this.stage?.resize();
    this.touch();
  }

  /** Something happened: the print starts moving again and a frame is drawn. */
  touch(): void {
    this.idle = 0;
    this.dirty = true;
    loop.wake();
  }

  /** The moment of zero: the red ink leaves the page and comes back. */
  flat(): void {
    this.flatFrom = performance.now() + 500;
    this.flatUntil = this.flatFrom + 2600;
    this.touch();
  }

  private hand(c: HTMLElement): void {
    let last: { x: number; y: number; t: number } | null = null;
    c.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      c.setPointerCapture(e.pointerId);
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      this.held = true;
      this.spin = 0;
    });
    c.addEventListener('pointermove', (e) => {
      if (!last) return;
      const dx = e.clientX - last.x;
      this.turn -= dx * 0.28;
      if (e.pointerType === 'mouse')
        this.tilt = clamp(this.tilt + (e.clientY - last.y) * 0.16, -28, 40);
      this.spin = (-dx * 0.28) / Math.max(0.008, (e.timeStamp - last.t) / 1000);
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      this.touch();
    });
    for (const n of ['pointerup', 'pointercancel'])
      c.addEventListener(n, () => {
        last = null;
        this.held = false;
        this.touch();
      });
  }

  /** Which shot the window is in, which one is next, and how far between them. */
  private place(y: number): { a: Part; b: Part; k: number; local: number } | null {
    const p = this.parts;
    const first = p[0];
    if (!first) return null;
    let i = 0;
    while (i < p.length - 1 && y >= (p[i + 1]?.top ?? 0)) i++;
    const a = p[i] ?? first;
    const b = p[i + 1] ?? a;
    const still = Math.max(0, a.height - this.vh);
    const leave = a.top + still;
    const k = b === a ? 0 : (y - leave) / Math.max(1, b.top - leave);
    return { a, b, k: clamp(k), local: still ? clamp((y - a.top) / still) : 0 };
  }

  private tick(dt: number, now: number): boolean {
    const y = scrollY;
    const dy = y - this.lastY;
    this.lastY = y;
    const quiet = calm.matches;
    const c = cents(d1.panel);
    // B needs a moment to get to its new pitch
    this.detune += (c - this.detune) * (1 - Math.exp(-dt / 0.09));
    if (Math.abs(c - this.detune) < 0.01) this.detune = c;
    this.lag +=
      (clamp(dy / Math.max(dt, 0.008) / 220, -12, 12) - this.lag) * (1 - Math.exp(-dt / 0.08));
    if (Math.abs(this.lag) < 0.03) this.lag = 0;

    this.idle += dt;
    this.drift = d1.sounding || this.idle < 14 ? 1 : Math.max(0, this.drift - dt / 2);
    const { shown } = fold(beats(d1.hz * 2 ** octave(d1.panel.octaveA), c));
    if (c && !quiet) this.beat += Math.max(0.25, shown) * dt * this.drift;
    else if (c) this.beat = 0.35;
    else {
      const home = Math.round(this.beat);
      this.beat += (home - this.beat) * (1 - Math.exp(-dt / 0.12));
      if (Math.abs(home - this.beat) < 0.001) this.beat = home;
    }

    if (!this.held) {
      this.turn += this.spin * dt;
      this.tilt *= Math.exp(-Math.abs(dy) / 260);
      this.turn *= Math.exp(-Math.abs(dy) / 260);
      this.spin *= Math.exp(-dt / 0.4);
      if (Math.abs(this.spin) < 1) this.spin = 0;
    }
    if (Math.abs(this.turn) > 360) this.turn %= 360;

    this.parted += (this.partedTo - this.parted) * (1 - Math.exp(-dt / 0.13));
    if (Math.abs(this.partedTo - this.parted) < 0.001) this.parted = this.partedTo;
    this.arrive *= Math.exp(-dt / 0.3);
    if (this.arrive < 0.002) this.arrive = 0;
    const flat = now > this.flatFrom && now < this.flatUntil;
    const mono = flat ? 1 : 0;
    this.mono += (mono - this.mono) * (1 - Math.exp(-dt / 0.16));
    if (Math.abs(mono - this.mono) < 0.003) this.mono = mono;
    document.documentElement.classList.toggle('flat', this.mono > 0.5);

    const at = this.place(y);
    if (!at) return false;
    this.plates(quiet);
    const name = at.k < 0.5 ? at.a.name : at.b.name;
    const reveal = at.a.name === 'apart' ? at.local : 0;
    const show = at.a.name === 'apart' && at.k < 0.4 ? smooth((at.local - 0.3) / 0.16) : 0;
    if (show > 0 || name === 'apart') this.waves.read(this.beat);
    this.draw.signal(this.waves, quiet && name === 'apart' ? 1 : show);
    if (name === 'envelope') this.draw.level();
    this.draw.keys();

    let busy = false;
    if (this.stage) busy = this.film(this.stage, at, name, reveal, show, dt, quiet);
    const alive =
      busy ||
      d1.sounding ||
      this.held ||
      (c > 0 && !quiet && this.drift > 0) ||
      (this.beat % 1 !== 0 && !c) ||
      this.detune !== c ||
      this.lag !== 0 ||
      this.spin !== 0 ||
      this.parted !== this.partedTo ||
      this.arrive > 0 ||
      this.mono !== mono ||
      now < this.flatUntil;
    return alive;
  }

  private film(
    stage: Stage,
    at: { a: Part; b: Part; k: number; local: number },
    name: ShotName,
    reveal: number,
    show: number,
    dt: number,
    quiet: boolean,
  ): boolean {
    const set = tall.matches ? TALL : WIDE;
    let a: Shot = set[at.a.name];
    const b: Shot = set[at.b.name];
    const hero = at.a.name === 'hero';
    if (hero) {
      // straight above the sheet a scrolled pixel is a pixel of paper, so print and type move as one
      const span = Math.max(a.h, (a.w * this.vh) / innerWidth);
      a = { ...a, at: [a.at[0], a.at[1], a.at[2] + (at.k * this.vh * span) / this.vh] };
    }
    const raw = hero ? (at.k - 0.3) / 0.7 : at.k;
    const k = quiet ? Number(at.k >= 0.5) : smooth(raw);
    const shot = mix(a, b, k);
    let apart = 0;
    if (at.a.name === 'apart') apart = smooth(reveal / 0.5) * (1 - smooth((reveal - 0.86) / 0.14));
    if (quiet) apart = name === 'apart' ? 1 : 0;
    const slide = document.body.offsetHeight - this.vh;
    if (this.parts.length === 1 && name !== 'lost' && name !== 'specs')
      shot.az += slide > 0 ? (scrollY / slide) * 16 : 0;
    if (at.a.name === 'apart') shot.az += (at.local - 0.5) * 26;
    if (at.a.name === 'back' && !quiet) shot.az += (at.local - 0.5) * 18;

    const cross = quiet ? 0 : 4 * k * (1 - k);
    const off = cross * 0.007 + this.arrive * 0.05;
    const p = d1.panel;
    const f: Frame = {
      shot,
      modes: [a.mode, b.mode, a.mode === b.mode ? 0 : k],
      turn: this.turn,
      tilt: this.tilt,
      apart,
      detune: this.detune * ENLARGE,
      beat: this.beat % 1000,
      shift: [off + this.parted * 0.3, (quiet ? 0 : this.lag) * 0.00035],
      mono: name === 'specs' ? 1 : this.mono,
      cut: 0.12 + p.cutoff * 1.02,
      peak: p.resonance * 0.9,
    };
    this.device(stage, f, show);
    const moving = stage.device.update(dt);
    stage.look(f);
    this.overlay(stage, WORKING.has(name) && apart < 0.01 && this.partedTo === 0);
    if (quiet && this.cutTo !== name) this.fade(name);
    stage.draw(f, moving || this.dirty);
    this.dirty = false;
    this.pace(stage, dt);
    return moving;
  }

  private device(stage: Stage, f: Frame, show: number): void {
    if (f.apart > 0.1) stage.device.signal(this.waves.a, this.waves.b, show);
  }

  /** With reduced motion the camera does not travel; the next view fades in instead. */
  private fade(name: ShotName): void {
    const c = $('#stage');
    if (this.cutTo) c?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    this.cutTo = name;
  }

  /** Distance between the plates of everything typeset. */
  private plates(quiet: boolean): void {
    const x = this.detune ? 1.6 + this.detune * 0.24 + this.arrive * 70 : this.arrive * 70;
    const css = `${x.toFixed(1)}px,${(quiet ? 0 : this.lag + x * 0.16).toFixed(1)}px`;
    if (css === this.css) return;
    this.css = css;
    const [dx = '', dy = ''] = css.split(',');
    document.documentElement.style.setProperty('--dx', dx);
    document.documentElement.style.setProperty('--dy', dy);
  }

  /** Lays the real buttons over the drawn ones. */
  private overlay(stage: Stage, on: boolean): void {
    this.panel?.classList.toggle('live', on);
    if (!on) return;
    const put = (el: HTMLElement | undefined, x: number, y: number, w: number, h: number): void => {
      if (!el) return;
      el.style.width = `${w.toFixed(1)}px`;
      el.style.height = `${h.toFixed(1)}px`;
      el.style.transform = `translate(${(x - w / 2).toFixed(1)}px,${(y - h / 2).toFixed(1)}px)`;
    };
    SPOTS.forEach((s, i) => {
      const q = stage.spot(s.x, s.z, s.r, 0.009);
      const d = Math.max(44, q.r * 2.2);
      put(this.knobs[i], q.x, q.y, d, d);
    });
    const first = STEP_SPOTS[0];
    const second = STEP_SPOTS[1];
    if (!first || !second) return;
    const p = stage.spot(first.x, first.z, 0.00725, 0.004);
    const q = stage.spot(second.x, second.z, 0.00725, 0.004);
    const gapX = Math.abs(q.x - p.x);
    const gapY = Math.abs(q.y - p.y);
    const size = Math.max(44, p.r * 2.1);
    STEP_SPOTS.forEach((s, i) => {
      const e = stage.spot(s.x, s.z, 0.00725, 0.004);
      const upright = gapY > gapX;
      put(
        this.keys[i],
        e.x,
        e.y,
        upright ? size : Math.max(24, Math.min(size, gapX)),
        upright ? Math.max(24, Math.min(size, gapY)) : size,
      );
    });
  }

  /** Gives up sharpness before it gives up frames. */
  private pace(stage: Stage, dt: number): void {
    this.slow = dt > 0.026 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    if (this.slow > 24) {
      stage.soften();
      this.slow = 0;
    }
  }
}

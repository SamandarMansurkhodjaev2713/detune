import { mix, type Shot, type ShotName, TALL, WIDE, LOW, SHORT, PAGE, lerp } from '../gl/shots';
import type { Frame, Stage } from '../gl/stage';
import { touch } from '../audio/touch';
import { d1 } from '../state/instrument';
import { SPOTS, STEP_SPOTS } from '../state/layout';
import { beats, cents, clamp, fold, octave } from '../state/params';
import { $, $$ } from '../ui/dom';
import type { Drawings } from '../ui/drawings';
import { Waves } from '../ui/waves';
import { Stamp } from './figure';
import { Guide } from './guide';
import { Moment } from './moment';
import { calm, loop, low, page, smooth, tall } from './loop';

interface Part {
  el: HTMLElement;
  name: ShotName;
  top: number;
  height: number;
  /** Its words are on the page. They come and go by the clock, so no scroll position leaves them half way. */
  on: boolean;
  /** The camera stands in its place. */
  set: boolean;
  /** Everything in it that is printed twice. */
  ink: Ink[];
}
/** Only what has two plates is told where they lie. Told to the section, all of it would be styled anew every frame. */
interface Ink {
  el: HTMLElement;
  /** A key does not feel the scroll: its plates glide by themselves, and would start again every frame. */
  key: boolean;
  was: string[];
}
const PLATES = ['--dx', '--dy', '--px', '--py'];
const inks = (el: HTMLElement): Ink[] =>
  $$('.two, .reg-b, .sb, .photo .red', el).map((e) => ({
    el: e,
    key: e.closest('.btn, .cell, .mark, .pn') !== null,
    was: [],
  }));
interface Place {
  a: Part;
  b: Part;
  k: number;
  local: number;
}
/** One cent on paper is about five times what it is in the ear, or the eye would miss it. */
const ENLARGE = 0.003;
/** How far each sheet goes for the menu, parts of the window. What is left between them is the menu. */
const PART = 0.8;
/** Sections where the model is seen from the player's side and can be worked by hand. */
const WORKING = new Set<ShotName>(['hero', 'play', 'filter', 'sequence', 'zero', 'patches']);
/**
 * When the words of a section come while the camera travels to it and when they go while it leaves, parts of
 * the way. A sheet along the bottom may stay long, so that no part of the scroll is without words.
 */
const WORDS: Partial<Record<ShotName, [number, number]>> = {
  // the first screen has its words from the start and gives them back to the scroll
  hero: [1, 0.3],
  play: [0.5, 0.3],
  // it stays until the next sheet is there, or half of an upright window would be bare paper
  filter: [0.3, 0.45],
  zero: [0.5, 2],
  // a whole sheet: it is laid over the page and taken off again
  envelope: [0.45, 0.3],
  sequence: [0.3, 0.84],
  apart: [0.84, 0.16],
  back: [0.16, 0.5],
};
/** On an upright window the sheet of the second section comes from below, clear of the name, so it need not wait. */
const words = (name: ShotName): [number, number] =>
  name === 'play' && tall.matches ? [0.3, 0.3] : (WORDS[name] ?? [0.3, 0.42]);
/** The big knob. */
const BIG = SPOTS.find((s) => s.id === 'detune') ?? { x: 0, z: 0 };
/** A jump is longer than this many windows. */
const LEAP = 1.5;
const ease = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau);

/** Turns the scroll position and the instrument into one frame. */
export class Director {
  stage: Stage | null = null;
  /** The menu: 0 is one picture, 1 is two sheets with a gap between them. */
  partedTo = 0;
  /** Set by the intro and by a change of language: where the red plate is on top of everything else. */
  readonly red = { x: 0, y: 0 };
  /** Cents added to the drawing only. */
  rush = 0;
  /** How much of the black plate the roller has laid down. */
  roll = 1;
  private parts: Part[] = [];
  private vh = 1;
  private vw = 1;
  private end = 0;
  private parted = 0;
  private speed = 0;
  private beat = 0;
  private drift = 1;
  private idle = 0;
  private detune = cents(d1.panel);
  private lag = 0;
  private lastY = scrollY;
  /** A jump has been noticed and the picture it leaves is being kept. */
  private leaping = false;
  /** The scroll position as the camera sees it: the same place, reached a little later. */
  private eased = scrollY;
  private turn = 0;
  private tilt = 0;
  private spin = 0;
  private held = false;
  /** The section the window is in, by name. */
  scene: ShotName = 'hero';
  /** What happens at zero. */
  readonly moment = new Moment();
  /** When the red knob was last turned. */
  private turnedAt = -1e6;
  private stood = cents(d1.panel);
  /** Along the row of keys, metres. */
  private walk = 0;
  /** Seconds under the sheet of the envelope. */
  private under = 0;
  /** How far the layers may part: the boards between them come last. */
  private layers = 0;
  private readonly guide = new Guide();
  private readonly stamp = new Stamp();
  private mono = 0;
  private flatFrom = 0;
  private flatUntil = 0;
  private readonly waves = new Waves();
  private readonly panel = $('.panel');
  private readonly knobs = $$('.panel [data-ctl]');
  private readonly keys = $$('.panel [data-step]');
  private readonly sheets = $$('.bar, main, .desk');
  private readonly rows = $$('.bar, .desk').flatMap(inks);
  private readonly foot = $('.foot');
  private readonly wires = $$('.wires li');
  private hung: string[] = [];
  /** From the bottom of the window to the line where the socket names stand. */
  private floor = 0;
  /** The rows that stay on the screen: the lower edge of the one, the upper edge of the other. */
  private top = 0;
  private bottom = 0;
  private dirty = true;
  private css = '';
  private moved = '';
  /** The page is cut to one window, for the menu. Its height and where it begins are known from the measuring. */
  private cropped = false;
  private long = 0;
  private head = 0;
  private view = '';
  private laid = '';
  private still = 0;
  private slow = 0;
  /** The height of the window as the camera takes it, a little behind the real one. */
  private high = 0;
  private softened = 0;
  private readonly trial = { time: 0, frames: 0, late: 0 };
  /** Seconds between two frames when nothing holds them up. A screen of 120 Hz shows itself by two in a row. */
  private tempo = 1 / 60;
  private before = 1;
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
        this.stir();
      },
      { passive: true },
    );
    d1.subscribe(() => {
      const c = cents(d1.panel);
      // only on the way down: a knob that leaves zero draws no rings
      if (c < this.stood && (d1.hand || this.scene === 'zero')) this.turnedAt = performance.now();
      this.stood = c;
      this.touch();
    });
    const c = $('#stage');
    if (c) this.hand(c);
    loop.add((dt, now) => this.tick(dt, now));
  }

  /** The only place that asks the page about its layout. */
  measure(): void {
    this.vh = innerHeight;
    this.vw = innerWidth;
    const page = $('main');
    if (this.foot) page?.style.setProperty('--foot', `${this.foot.offsetHeight}px`);
    this.end = Math.max(0, document.body.offsetHeight - this.vh);
    this.head = page?.offsetTop ?? 0;
    this.long = page?.offsetHeight ?? 0;
    // offsets, because they do not notice that the menu has carried the sheet away
    this.parts = $$('[data-shot]').map((el, i) => {
      // some sections lie under their neighbours for a screen; the camera counts without the overlap
      const s = getComputedStyle(el);
      const early = Math.min(0, parseFloat(s.marginTop));
      const late = Math.min(0, parseFloat(s.marginBottom));
      return {
        el,
        name: el.dataset.shot as ShotName,
        top: (page?.offsetTop ?? 0) + (el === page ? 0 : el.offsetTop) - early,
        height: el.offsetHeight + early + late,
        on: this.parts[i]?.on ?? false,
        set: this.parts[i]?.set ?? false,
        ink: this.parts[i]?.ink ?? inks(el),
      };
    });
    const names = $('.wires');
    if (names) {
      const room = parseFloat(getComputedStyle(names).getPropertyValue('--room'));
      const rows = [$('.back .band'), $('.desk')].map((el) => el?.offsetHeight ?? 0);
      this.floor = rows.reduce((a, b) => a + b, room);
    }
    this.top = $('.bar')?.offsetHeight ?? 0;
    this.bottom = this.vh - ($('.desk')?.offsetHeight ?? 0);
    this.stage?.resize();
    this.css = this.laid = '';
    this.hung = [];
    this.touch();
  }

  /** How loud the note is that the scroll plays in the envelope. */
  get loud(): number {
    return this.draw.loud;
  }

  /** Something on the instrument changed, so its shadows are redrawn too. */
  touch(): void {
    this.dirty = true;
    this.stir();
  }

  /** The print starts moving again. */
  stir(): void {
    this.idle = 0;
    loop.wake();
  }

  /** The moment of zero: the red ink leaves the page and comes back. */
  flat(): void {
    this.flatFrom = performance.now() + 500;
    this.flatUntil = this.flatFrom + 2600;
    this.stir();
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
      this.stir();
    });
    for (const n of ['pointerup', 'pointercancel'])
      c.addEventListener(n, () => {
        last = null;
        this.held = false;
        this.stir();
      });
  }

  /** Which shot the window is in, which one is next, and how far between them. */
  private place(y: number): Place | null {
    const p = this.parts;
    const first = p[0];
    if (!first) return null;
    let i = 0;
    while (i < p.length - 1 && y >= (p[i + 1]?.top ?? 0)) i++;
    const a = p[i] ?? first;
    const b = p[i + 1] ?? a;
    const rest = Math.max(0, a.height - this.vh);
    const leave = a.top + rest;
    const k = b === a ? 0 : (y - leave) / Math.max(1, b.top - leave);
    return { a, b, k: clamp(k), local: rest ? clamp((y - a.top) / rest) : 0 };
  }

  private tick(dt: number, now: number): boolean {
    const y = scrollY;
    const quiet = calm.matches;
    const dy = y - this.lastY;
    this.lastY = y;
    this.follow(y, quiet, dt);
    const c = this.voices(dt, dy, quiet);
    this.wrist(dt, dy);
    this.part(dt, quiet);

    const mono = Number(now > this.flatFrom && now < this.flatUntil);
    this.mono += (mono - this.mono) * ease(dt, 0.16);
    if (Math.abs(mono - this.mono) < 0.003) this.mono = mono;
    document.documentElement.classList.toggle('flat', this.mono > 0.5);

    const at = this.place(this.eased);
    if (!at) return false;
    this.type(y, quiet, at);
    if (!quiet && this.stage) this.guide.step((s) => this.way(at, s), dt, this.moment.on);
    const name = at.k < 0.5 ? at.a.name : at.b.name;
    this.scene = name;
    const inside = at.a.name === 'apart';
    const show = inside && at.k < 0.4 ? smooth((at.local - 0.3) / 0.16) : 0;
    if (show > 0 || name === 'apart') this.waves.read(this.beat);
    this.draw.signal(this.waves, quiet && name === 'apart' ? 1 : show);
    if (name === 'envelope') {
      this.draw.level();
      const past = at.a.name === 'envelope' && !quiet ? 1 : 0;
      this.draw.play(quiet ? 1 : (this.way(at, 'envelope') ?? past));
    }
    this.draw.keys();

    // rings come up from under the knob only while a hand is bringing it to zero
    const close = this.stage && !quiet && c && now - this.turnedAt < 900 ? clamp((5 - c) / 4) : 0;
    const ringing = this.moment.step(dt, close);
    // words that lie on the bare paper leave before the rings and come back after them
    document.documentElement.classList.toggle(
      'ringing',
      close > 0 || this.moment.on || this.moment.field.cover > 0,
    );

    // the lines on the sheet go on by themselves; that is no reason to draw the instrument again
    const beating =
      d1.sounding || (c > 0 && !quiet && this.drift > 0) || (!c && this.beat % 1 !== 0);
    const busy =
      ringing ||
      this.held ||
      this.eased !== y ||
      this.detune !== c ||
      this.lag !== 0 ||
      this.spin !== 0 ||
      this.parted !== this.partedTo ||
      this.mono !== mono ||
      this.high !== this.vh ||
      now < this.flatUntil;
    if (!this.stage) return busy || beating;
    return this.film(this.stage, at, name, show, dt, now, quiet, busy) || beating;
  }

  /**
   * The camera comes to the place of the page a little later. When that place is far away, after a throw, the
   * End key or a link, it does not fly past everything in between: the next picture is printed over this one.
   */
  private follow(y: number, quiet: boolean, dt: number): void {
    const gap = y - this.eased;
    const s = this.stage;
    const leap = Math.abs(gap) > this.vh * LEAP && s !== null && !quiet && !this.moment.on;
    if (leap && !this.leaping) {
      // one more frame of the old place, which is kept
      s.grab();
      this.leaping = true;
      return;
    }
    if (this.leaping) {
      s?.cover(Math.sign(gap));
      touch('pass');
    }
    if (this.leaping || leap) this.eased = y;
    this.leaping = false;
    this.eased += (y - this.eased) * (quiet ? 1 : ease(dt, 0.085));
    if (Math.abs(y - this.eased) < 0.3) this.eased = y;
  }

  /** How far the page has come through the time a section has its words, or null when it has none. */
  private way(at: Place, name: string): number | null {
    const [come, go] = words(name as ShotName);
    const part = at.a.name === name ? at.a : at.b.name === name ? at.b : null;
    if (!part || (part === at.a ? at.k > go : at.k < come)) return null;
    const rest = Math.max(0, part.height / this.vh - 1);
    const past =
      part === at.a ? 1 - come + at.local * rest + (at.a === at.b ? 0 : at.k) : at.k - come;
    return clamp(past / (1 - come + rest + (at.a === at.b || name === 'zero' ? 0 : go)));
  }

  /** Two pitches and the beat between them. */
  private voices(dt: number, dy: number, quiet: boolean): number {
    const c = cents(d1.panel);
    // B needs a moment to get to its new pitch
    this.detune += (c - this.detune) * ease(dt, 0.09);
    if (Math.abs(c - this.detune) < 0.01) this.detune = c;
    const pull = quiet ? 0 : clamp(dy / Math.max(dt, 0.008) / 220, -12, 12);
    this.lag += (pull - this.lag) * ease(dt, 0.08);
    if (Math.abs(this.lag) < 0.03) this.lag = 0;
    this.idle += dt;
    this.drift = d1.sounding || this.idle < 14 ? 1 : Math.max(0, this.drift - dt / 2);
    const { shown } = fold(beats(d1.hz * 2 ** octave(d1.panel.octaveA), c));
    if (c && !quiet) this.beat += (Math.max(0.25, shown) + this.rush * 0.03) * dt * this.drift;
    else if (c) this.beat = 0.35;
    else {
      const home = Math.round(this.beat);
      this.beat += (home - this.beat) * ease(dt, 0.12);
      if (Math.abs(home - this.beat) < 0.001) this.beat = home;
    }
    return c;
  }

  private wrist(dt: number, dy: number): void {
    if (this.held) return;
    this.turn = ((this.turn + this.spin * dt) % 360) * Math.exp(-Math.abs(dy) / 260);
    this.tilt *= Math.exp(-Math.abs(dy) / 260);
    this.spin *= Math.exp(-dt / 0.4);
    if (Math.abs(this.spin) < 1) this.spin = 0;
  }

  /** A critically damped spring: it can be turned back half way without a jump, and shuts faster. */
  private part(dt: number, quiet: boolean): void {
    const w = this.partedTo ? 9.5 : 14;
    const x = this.parted - this.partedTo;
    const j = (this.speed + w * x) * dt;
    const e = Math.exp(-w * dt);
    this.speed = (this.speed - w * j) * e;
    this.parted = this.partedTo + (x + j) * e;
    if (quiet || Math.abs(this.parted - this.partedTo) + Math.abs(this.speed) * 0.1 < 0.0008) {
      this.parted = this.partedTo;
      this.speed = 0;
    }
  }

  private film(
    stage: Stage,
    at: Place,
    name: ShotName,
    show: number,
    dt: number,
    now: number,
    quiet: boolean,
    busy: boolean,
  ): boolean {
    this.high = this.high && !quiet ? this.high + (this.vh - this.high) * ease(dt, 0.12) : this.vh;
    if (Math.abs(this.vh - this.high) < 0.5) this.high = this.vh;
    // bars that come and go change the shape of a phone, so its two stagings blend
    const stub = tall.matches && !page.matches ? clamp((this.vw / this.high - 0.48) / 0.1) : 0;
    const take = (n: ShotName): Shot =>
      page.matches
        ? PAGE[n]
        : tall.matches
          ? mix(TALL[n], SHORT[n], stub)
          : (low.matches ? LOW : WIDE)[n];
    const a = { ...take(at.a.name) };
    const b = take(at.b.name);
    const hero = at.a.name === 'hero';
    if (hero) {
      // straight above the sheet a scrolled pixel is a pixel of paper, so print and type move as one
      const metres = Math.max(a.h / this.high, a.w / this.vw);
      // the frame that is kept for a jump still belongs to the old place
      const y = (this.leaping ? this.eased : this.lastY) - Math.max(0, at.a.height - this.vh);
      a.at = [a.at[0], a.at[1], a.at[2] + clamp(y, 0, this.vh) * metres];
    }
    const k = quiet ? Number(at.k >= 0.5) : smooth(hero ? (at.k - 0.3) / 0.7 : at.k);
    const shot = mix(a, b, k);
    let apart = 0;
    if (at.a.name === 'apart')
      apart = smooth(at.local / 0.5) * (1 - smooth((at.local - 0.86) / 0.14));
    if (quiet) apart = Number(name === 'apart');
    const coming = this.arrive(stage, dt, quiet);
    apart *= smooth(this.layers);
    if (this.parts.length === 1 && name !== 'lost' && name !== 'specs' && this.end)
      shot.az += (this.eased / this.end) * 16;
    if (at.a.name === 'apart') {
      shot.az += (at.local - 0.5) * (tall.matches ? 58 : 44) * (1 - k);
      shot.el += (0.5 - at.local) * (tall.matches ? 16 : 14) * (1 - k);
    }
    // whole, the instrument is low and near; the picture steps back only as the layers rise
    const whole = (1 - apart) * (at.a.name === 'apart' ? 1 - k : at.b.name === 'apart' ? k : 0);
    shot.at[1] -= (tall.matches ? 0.115 : 0.062) * whole;
    shot.w -= (tall.matches ? 0.05 * (1 - stub) : 0.08) * whole;
    shot.h -= (tall.matches ? 0.3 : 0.08) * whole;
    if (!tall.matches && !quiet && at.a !== at.b) {
      if (at.b.name === 'play') {
        // the card lies on the left, and the instrument has made room for it before it is there
        const early = smooth((at.k - 0.3) / 0.25);
        shot.sx = lerp(a.sx, b.sx, early);
        shot.w = lerp(a.w, b.w, early);
        shot.h = lerp(a.h, b.h, early);
      }
      // a sheet along the bottom has its room before the camera is there, and until the sheet has gone
      if (at.b.name === 'back') shot.sy = lerp(a.sy, b.sy, smooth(at.k / 0.35));
      if (at.a.name === 'sequence') shot.sy = lerp(a.sy, b.sy, smooth((at.k - 0.55) / 0.45));
      // walking round to the back, the camera goes over the top of the knobs
      if (at.b.name === 'back') shot.el += 20 * Math.sin(Math.PI * k);
    }
    if (at.a.name === 'back' && !quiet) shot.az += (at.local - 0.5) * 18 * (1 - k);
    // no two stops of the scroll show the same picture
    if (at.a.name === 'play' && !quiet) {
      shot.az += at.local * (tall.matches ? 13 : 24) * (1 - k);
      if (!tall.matches) shot.el -= at.local * 9 * (1 - k);
    }
    const row = at.a.name === 'sequence' ? 1 - k : at.b.name === 'sequence' ? k : 0;
    if (at.a.name === 'sequence' && !tall.matches && !quiet)
      shot.az += (0.5 - at.local) * 30 * (1 - k);
    if (row && !quiet) this.along(shot, at, row, dt);
    if (at.a.name === 'zero' && !tall.matches && !quiet) this.nears(shot, at.local);
    if (tall.matches && !quiet) this.walks(shot, at, k);
    const c = cents(d1.panel);
    const stamping = this.stamp.step(dt, d1.now, d1.steps[d1.now] ?? false, d1.running, row, c);
    const v = this.moment.view;
    if (v) Object.assign(shot, mix(shot, take('tuned'), v));
    // the rings are the only print on the sheet then
    shot.ink *= 1 - v;

    const up = quiet ? 0 : this.lag * 0.0004;
    const wide = tall.matches ? 0 : this.parted * PART;
    const high = tall.matches ? this.parted * PART : 0;
    const p = d1.panel;
    const f: Frame = {
      shot,
      high: this.high,
      modes: [a.mode, b.mode, a.mode === b.mode ? 0 : k],
      turn: this.turn * (1 - v),
      tilt: this.tilt * (1 - v),
      apart: apart * (1 - v),
      spread: tall.matches ? 1.6 : 1,
      field: this.moment.field,
      figure: this.stamp.figure,
      detune: (this.detune + this.rush) * ENLARGE,
      beat: this.beat % 1000,
      black: [-wide, high],
      red: [wide + this.red.x, -high - up - this.red.y],
      roll: this.roll,
      mono: name === 'specs' ? 1 : this.mono,
      cut: 0.12 + p.cutoff * 1.02,
      peak: p.resonance * 0.9,
    };
    if (apart > 0.1) stage.device.signal(this.waves.a, this.waves.b, show);
    const turning = stage.device.update(dt);
    stage.look(f);
    const settling = this.overlay(stage, f, name, dt);
    if (name === 'back') this.leads(stage);
    if (quiet && this.cutTo !== name) this.fade(name);
    const awake = busy || turning || settling || stamping || coming;
    const sharpening = stage.settle(awake, dt);
    // under the sheet of the envelope there is nothing to see
    this.under = this.parts.some((q) => q.on && q.name === 'envelope') ? this.under + dt : 0;
    const rolling = stage.roll(dt) || this.leaping;
    const alone = !this.parted && !this.partedTo && this.roll >= 1 && !this.moment.on && !rolling;
    if (this.under > 0.7 && alone && !quiet) {
      this.dirty ||= turning;
      return awake || sharpening;
    }
    stage.draw(f, turning || this.dirty || apart > 0.1);
    this.dirty = false;
    this.pace(stage, dt, now, awake);
    return awake || sharpening || rolling;
  }

  /** The layers may part as far as the boards between them have come. */
  private arrive(stage: Stage, dt: number, quiet: boolean): boolean {
    const full = Number(stage.full);
    this.layers = quiet ? full : Math.min(full, this.layers + dt / 0.6);
    return this.layers !== full;
  }

  /** A phone shows less at a time, so there the camera walks: no two stops of the scroll are alike. */
  private walks(shot: Shot, at: Place, k: number): void {
    if (at.a.name === 'play') {
      // from the whole instrument to its big knob
      const near = smooth(at.local) * (1 - k);
      shot.at[0] += (BIG.x - shot.at[0]) * near;
      shot.at[2] += (BIG.z - shot.at[2]) * near * 0.6;
      shot.w -= 0.1 * near;
      shot.h -= 0.25 * near;
    }
    // along the back wall from the first socket to the last
    if (page.matches) {
      if (at.a.name === 'back') shot.az += (at.local - 0.5) * 6 * (1 - k);
    } else if (at.a.name === 'back') shot.at[0] += (0.058 - 0.094 * at.local) * (1 - k);
    else if (at.b.name === 'back') shot.at[0] += 0.058 * k;
    // the foot of the page pushes the last sheet up, and the instrument makes room
    const up = at.a.name === 'zero' ? this.footed() : 0;
    shot.w += 0.13 * up;
    shot.h += 0.3 * up;
    shot.sy -= 0.265 * up;
  }

  /** How much of the foot of the page is in the window. */
  private footed(): number {
    const foot = this.foot?.offsetHeight ?? 0;
    return foot ? clamp((this.eased - this.end + foot) / foot) : 0;
  }

  /** On the way to zero the camera leans to the red knob, and at the foot of the page it stands back. */
  private nears(shot: Shot, local: number): void {
    const near = smooth(local / 0.75) * (1 - this.footed());
    shot.w -= 0.12 * near;
    shot.h -= 0.07 * near;
    shot.at[0] += (BIG.x - shot.at[0]) * near * 0.7;
    shot.at[2] += (BIG.z - shot.at[2]) * near;
  }

  /** The camera walks along the row of keys: with the scroll, or with the key that sounds. */
  private along(shot: Shot, at: Place, near: number, dt: number): void {
    const [first, last] = [STEP_SPOTS[0]?.x ?? 0, STEP_SPOTS[15]?.x ?? 0];
    const part = d1.now >= 0 ? d1.now / 15 : at.a.name === 'sequence' ? at.local : 0;
    // a wide window sees almost the whole row and only leans after the key
    const far = tall.matches ? 0.8 : 0.3;
    const to = (first + (last - first) * (0.5 + (part - 0.5) * far)) * near;
    this.walk += (to - this.walk) * ease(dt, d1.now >= 0 ? 0.22 : 0.06);
    shot.at[0] += this.walk;
  }

  /** With reduced motion the camera does not travel; the next view fades in instead. */
  private fade(name: ShotName): void {
    if (this.cutTo) $('#stage')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    this.cutTo = name;
  }

  /** Lays the two plates of everything typeset. Only what is on screen is told about it. */
  private type(y: number, quiet: boolean, at: Place): void {
    const upright = tall.matches;
    const gap = this.parted * PART;
    const x = this.detune ? 1.6 + this.detune * 0.24 : 0;
    const px = this.red.x * this.vw + (upright ? 0 : 2 * gap * this.vw);
    const py = this.red.y * this.vh + (upright ? 2 * gap * this.vh : 0);
    const dy = (quiet ? 0 : this.lag) + x * 0.16;
    const seen = this.parts.filter((p) => p.top < y + this.vh && p.top + p.height > y);
    const css = [x, dy, px, py].map((v) => `${v.toFixed(1)}px`);
    const still = `${(x * 0.16).toFixed(1)}px`;
    for (const p of this.parts) {
      const last = at.a === at.b;
      // words that lie on the bare paper wait until the instrument has made room for them
      const [come, go] = words(p.name);
      const on = p === at.a ? last || at.k < go : p === at.b && at.k > come;
      // names on lines need a camera that has almost arrived
      const set = p === at.a ? last || at.k < 0.05 : p === at.b && at.k > 0.93;
      if (on === p.on && set === p.set) continue;
      p.on = on;
      p.set = set;
      p.el.classList.toggle('on', on);
      p.el.classList.toggle('set', set);
    }
    const key = css.join() + seen.map((p) => p.name).join();
    if (key !== this.css) {
      this.css = key;
      for (const list of [this.rows, ...seen.map((p) => p.ink)])
        for (const { el, was, key } of list)
          PLATES.forEach((n, i) => {
            const v = key && i === 1 ? still : (css[i] ?? '0px');
            if (was[i] === v) return;
            was[i] = v;
            el.style.setProperty(n, v);
          });
    }
    const go = gap
      ? `translate3d(${upright ? '0,' : ''}${(-gap * 100).toFixed(2)}${upright ? 'vh' : 'vw'}${upright ? '' : ',0'},0)`
      : '';
    if (go === this.moved) return;
    this.moved = go;
    // a sheet has one screen on it: what lies above and below must not slide into the gap
    for (const p of this.parts) p.el.style.visibility = go && !seen.includes(p) ? 'hidden' : '';
    const page = $('main');
    if (page && Boolean(go) !== this.cropped) {
      this.cropped = Boolean(go);
      // on an upright page the text begins under the picture
      const from = y - this.head;
      const above = Math.max(0, from);
      const below = Math.max(0, this.long - from - this.vh);
      page.style.clipPath = go ? `inset(${above}px 0 ${below}px)` : '';
    }
    // the words go all the way: a strip of a form beside the menu would only be in the way of reading it
    const dim = 1 - smooth((this.parted - 0.3) / 0.45);
    for (const el of this.sheets) {
      el.style.transform = go;
      el.style.opacity = go ? dim.toFixed(3) : '';
    }
  }

  /** Runs a line from every socket down to its name. */
  private leads(stage: Stage): void {
    const y = this.vh - this.floor;
    this.wires.forEach((el, i) => {
      // from under the name printed on the case, or the line would strike it out
      const q = stage.point(0.132 - i * 0.04, -0.0042, -0.0885);
      const upright = tall.matches && !page.matches;
      const deep = (i % 2) * 34;
      const at = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`;
      if (at === this.hung[i]) return;
      this.hung[i] = at;
      // a name goes before the top row or the sheet can cut it in half
      el.classList.toggle('off', upright && (q.y < this.top + 34 || q.y > y + 74));
      el.style.transform = at;
      el.style.setProperty(
        '--long',
        `${Math.max(12, upright ? q.x - 20 : y - q.y + deep).toFixed(1)}px`,
      );
    });
  }

  /** Lays the real buttons over the drawn ones, once the camera has stopped. True while it waits. */
  private overlay(stage: Stage, f: Frame, name: ShotName, dt: number): boolean {
    const on = WORKING.has(name) && f.apart < 0.01 && this.partedTo === 0 && this.parted === 0;
    this.panel?.classList.toggle('live', on);
    if (!on) return false;
    const { at, az, el, w, h, sx, sy } = f.shot;
    const view = [...at, az + f.turn, el + f.tilt, w, h, sx, sy].map((v) => v.toFixed(4)).join();
    this.still = view === this.view ? this.still + dt : 0;
    this.view = view;
    if (view === this.laid) return false;
    if (this.still < 0.06) return true;
    this.laid = view;
    this.lay(stage);
    return false;
  }

  private lay(stage: Stage): void {
    const all: { el: HTMLElement; x: number; y: number }[] = [];
    const put = (el: HTMLElement | undefined, x: number, y: number, w: number, h: number): void => {
      if (!el) return;
      all.push({ el, x, y });
      el.style.visibility = '';
      el.style.width = `${w.toFixed(1)}px`;
      el.style.height = `${h.toFixed(1)}px`;
      el.style.transform = `translate(${(x - w / 2).toFixed(1)}px,${(y - h / 2).toFixed(1)}px)`;
    };
    SPOTS.forEach((s, i) => {
      const q = stage.spot(s.x, s.z, s.r, 0.009);
      const d = Math.max(44, q.r * 2.2);
      put(this.knobs[i], q.x, q.y, d, d);
    });
    const [first, second] = STEP_SPOTS;
    if (!first || !second) return;
    const p = stage.spot(first.x, first.z, 0.00725, 0.004);
    const q = stage.spot(second.x, second.z, 0.00725, 0.004);
    const gapX = Math.abs(q.x - p.x);
    const gapY = Math.abs(q.y - p.y);
    const size = Math.max(44, p.r * 2.1);
    // along the row a target is as wide as the step; a little wider on a phone, see nearest() in ui/controls.ts
    const gap = Math.max(gapX, gapY);
    const along = Math.min(size, Math.max(24, gap, Math.min(40, gap * 1.7)));
    const upright = gapY > gapX;
    STEP_SPOTS.forEach((s, i) => {
      const e = stage.spot(s.x, s.z, 0.00725, 0.004);
      put(this.keys[i], e.x, e.y, upright ? size : along, upright ? along : size);
    });
    this.cover(all);
  }

  /** What lies under a sheet, under one of the two rows or outside the window cannot be pressed, nor be reached by Tab. */
  private cover(all: { el: HTMLElement; x: number; y: number }[]): void {
    const free = all.map(({ el, x, y }) => {
      if (x < 4 || x > this.vw - 4 || y < this.top + 6 || y > this.bottom - 6) return false;
      const hit = document.elementFromPoint(x, y);
      return hit !== null && (el.contains(hit) || this.panel?.contains(hit) === true);
    });
    all.forEach(({ el }, i) => {
      if (!free[i]) el.style.visibility = 'hidden';
    });
  }

  /** Gives up sharpness before it gives up frames, at most once in two seconds; at once when frames crawl. */
  private pace(stage: Stage, dt: number, now: number, awake: boolean): void {
    const crawls = dt > 0.08;
    const pair = Math.max(dt, this.before);
    this.before = dt;
    if (pair < this.tempo * 0.8) this.tempo = Math.max(1 / 125, pair);
    // a lower density helps only while something moves, so the frames at rest say nothing about it
    if (!awake) return;
    const quick = this.tempo < 0.012;
    // the first two seconds find out what this machine can draw in motion; at rest the picture is always whole
    if (this.trial.time < 2 && !crawls) {
      const t = this.trial;
      t.time += dt;
      t.frames++;
      if (dt > this.tempo * 1.2) t.late++;
      if (t.frames < 20) return;
      if (t.late > 2) stage.soften(false, quick && dt < 0.02);
      t.frames = t.late = 0;
      return;
    }
    this.slow =
      dt > this.tempo * 1.32 ? this.slow + (crawls ? 5 : 1) : Math.max(0, this.slow - 0.4);
    if (this.slow < 14 || now - this.softened < (crawls ? 300 : 2000)) return;
    stage.soften(crawls, quick && dt < 0.02);
    this.slow = 0;
    this.softened = now;
  }
}

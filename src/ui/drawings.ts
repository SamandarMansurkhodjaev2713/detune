import { player } from '../audio/player';
import { d1 } from '../state/instrument';
import { cents, clamp, cutoffHz, filterGain, octave, START } from '../state/params';
import { $, $$, print } from './dom';
import { harmonic, HARMONICS, path, type Waves } from './waves';

const NS = 'http://www.w3.org/2000/svg';

type Curve = [number, number, number, number];
const walk = ([a, b, c, d]: Curve, t: number): number => {
  const r = 1 - t;
  return a * r * r * r + 3 * b * r * r * t + 3 * c * r * t * t + d * t * t * t;
};

/** Drawings that belong to one section each and are redrawn only while it is on screen. */
export class Drawings {
  private readonly bars = $<SVGSVGElement>('.bars');
  private readonly rects: { a: SVGRectElement; b: SVGRectElement }[] = [];
  private readonly shape = $('.shape');
  private readonly phases = $$('.base .fader');
  /** Corners of the note: top of the attack, end of the decay, the level held, its end, end of the release. */
  private bend = [0, 0, 0, 0, 0];
  private playing = '';
  /** How loud the note is under the pen, 0 to 1. */
  loud = 0;
  private readonly cut = $('.cut');
  private readonly pin = $('.apart .pin');
  private readonly lines = ['.sum path', '.va path', '.vb path'].map((s) => $<SVGPathElement>(s));
  private readonly source = $('.src');
  private lit = -1;
  private seen = '';
  private bent = '';
  private shaped = '';

  constructor() {
    for (let i = 0; this.bars && i < HARMONICS; i++) {
      const [b, a] = ['b', 'a'].map((c) => {
        const r = document.createElementNS(NS, 'rect');
        r.setAttribute('class', c);
        r.setAttribute('width', '9');
        this.bars?.append(r);
        return r;
      });
      if (a && b) this.rects.push({ a, b });
    }
    d1.subscribe(() => {
      this.still();
    });
    this.still();
  }

  /** Everything that depends only on where the knobs stand. */
  still(): void {
    this.filter();
    this.envelope();
  }

  private filter(): void {
    const p = d1.panel;
    const voices = [p.detune, p.waveA, p.waveB, p.levelA, p.levelB, p.octaveA, p.octaveB];
    const now = [p.cutoff, p.resonance, ...voices].join();
    if (!this.bars || now === this.bent) return;
    this.bent = now;
    this.cut?.style.setProperty(
      '--open',
      (0.3 + 0.8 * Math.min(1, p.cutoff / START.cutoff)).toFixed(3),
    );
    const hz = 220 * 2 ** octave(p.octaveA);
    const up = 2 ** (octave(p.octaveB) - octave(p.octaveA));
    this.rects.forEach((r, i) => {
      const n = i + 1;
      const tall = (k: number, wave: number, level: number): number => {
        const v =
          Math.abs(harmonic(wave, n)) *
          level *
          filterGain(n * hz * k, cutoffHz(p.cutoff), p.resonance);
        return Math.min(200, Math.max(0, 1 + (20 * Math.log10(v + 1e-6)) / 54) * 172);
      };
      const set = (el: SVGRectElement, x: number, h: number): void => {
        el.setAttribute('x', x.toFixed(2));
        el.setAttribute('y', (200 - h).toFixed(1));
        el.setAttribute('height', h.toFixed(1));
      };
      set(r.a, 4 + i * 19.7, tall(1, p.waveA, p.levelA));
      // the same number of cents is more hertz the higher the harmonic, so the gap widens to the right
      set(r.b, 4 + i * 19.7 + (cents(p) / 50) * (5 + i * 0.9), tall(up, p.waveB, p.levelB));
    });
  }

  private envelope(): void {
    const p = d1.panel;
    const now = [p.attack, p.decay, p.sustain, p.release].join();
    if (!this.shape || now === this.shaped) return;
    this.shaped = now;
    const top = 16;
    const x1 = 8 + p.attack * 260;
    const x2 = x1 + 24 + p.decay * 200;
    const s = 1000 - (90 + p.sustain * 520);
    const x3 = 700;
    const x4 = x3 + 16 + p.release * 280;
    const d = `M0 1001C${x1 * 0.35} ${1000 - 700} ${x1 * 0.7} ${top + 30} ${x1} ${top}C${x1 + (x2 - x1) * 0.25} ${s - (s - top) * 0.25} ${x1 + (x2 - x1) * 0.5} ${s} ${x2} ${s}L${x3} ${s}C${x3 + (x4 - x3) * 0.2} ${1000 - (1000 - s) * 0.25} ${x3 + (x4 - x3) * 0.5} 990 ${x4} 1001Z`;
    for (const c of ['.sa', '.sb', '.sg']) $(c, this.shape)?.setAttribute('d', d);
    this.bend = [x1, x2, s, x3, x4];
  }

  /**
   * The note is printed as it is heard: up to the needle there is ink, after it only the outline. `part` runs
   * from 0 to 1 through the four knobs, each of which has its own share of the way.
   */
  play(part: number): void {
    if (!this.shape) return;
    const [x1 = 0, x2 = 0, s = 0, x3 = 0, x4 = 0] = this.bend;
    const top = 16;
    // the same curves as in the drawing, walked by the same parameter
    const ways: [number, Curve, Curve][] = [
      [0.26, [0, x1 * 0.35, x1 * 0.7, x1], [1001, 300, top + 30, top]],
      [
        0.46,
        [x1, x1 + (x2 - x1) * 0.25, x1 + (x2 - x1) * 0.5, x2],
        [top, s - (s - top) * 0.25, s, s],
      ],
      [0.72, [x2, x2 + (x3 - x2) / 3, x2 + ((x3 - x2) * 2) / 3, x3], [s, s, s, s]],
      [
        1,
        [x3, x3 + (x4 - x3) * 0.2, x3 + (x4 - x3) * 0.5, x4],
        [s, 1000 - (1000 - s) * 0.25, 990, 1001],
      ],
    ];
    const k = clamp((part - 0.05) / 0.84);
    const over = k >= 1;
    const i = over ? 3 : ways.findIndex(([end]) => k < end);
    const from = ways[i - 1]?.[0] ?? 0;
    const way = ways[i];
    if (!way) return;
    const t = clamp((k - from) / (way[0] - from));
    const x = over ? 1.02 : walk(way[1], t) / 1000;
    const y = walk(way[2], t) / 1000;
    const key = [x.toFixed(4), y.toFixed(4), over].join();
    if (key === this.playing) return;
    this.playing = key;
    this.loud = over ? 0 : clamp(1 - y);
    this.shape.style.setProperty('--x', x.toFixed(4));
    this.shape.style.setProperty('--y', y.toFixed(4));
    this.phases.forEach((el, n) => {
      el.classList.toggle('plays', n === i && !over);
    });
  }

  /** The level of the note that sounds now, drawn across the shape of the note. */
  level(): void {
    const line = this.shape && $('.sl', this.shape);
    if (!line) return;
    const e = player.engine;
    const v = e && d1.sounding ? e.value(e.ctx.currentTime) : 0;
    const s = d1.panel.sustain;
    const low = 90 + s * 520;
    const y = v <= s ? (v / Math.max(s, 0.01)) * low : low + ((v - s) / (1.001 - s)) * (984 - low);
    line.setAttribute('d', v > 0.002 ? `M0 ${1000 - Math.min(984, y)}H1000` : '');
  }

  signal(w: Waves, show: number): void {
    const s = show.toFixed(2);
    if (s !== this.seen) this.pin?.classList.toggle('lit', show > 0.5);
    this.seen = s;
    if (show <= 0) return;
    [w.out, w.a, w.b].forEach((x, i) => this.lines[i]?.setAttribute('d', path(x, 400, 100)));
    const text = (w.live ? this.source?.dataset.live : this.source?.dataset.model) ?? '';
    if (this.source && this.source.textContent !== text) print(this.source, text);
  }

  keys(): void {
    if (this.lit === d1.now) return;
    this.lit = d1.now;
    for (const b of document.querySelectorAll<HTMLElement>('.grid button, .nogl .keys button'))
      b.toggleAttribute('data-now', Number(b.dataset.step) === d1.now);
  }
}

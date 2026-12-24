import { player } from '../audio/player';
import { d1 } from '../state/instrument';
import { clamp, type Knob } from '../state/params';
import { smooth } from './loop';

/**
 * A knob in the hands of the scroll. Inside its section it goes where the scroll puts it, past the section it
 * goes back to where it stood. A hand on the knob ends this for the rest of the visit.
 */
class Hand {
  private of = 0;
  private is = 0;
  /** Between two clicks of a knob that has them. */
  private at = 0;
  /** The knob is where the scroll has put it, or on its way back. */
  holds = false;
  free = false;

  /** Turns no faster than a hand would, so a jump of the page is not a jump of the knob. */
  constructor(
    private readonly knob: Knob,
    private readonly fast = 2.4,
  ) {}

  /** `to` turns the place where the knob stood into the place where it should be. */
  put(inside: boolean, dt: number, to: (of: number) => number): void {
    const now = d1.panel[this.knob];
    // it sits in its zero and does not turn yet: whatever is asked of it waits
    if (d1.seated && this.knob === 'detune') return;
    if (this.free || (!inside && !this.holds)) return;
    if (this.holds && Math.abs(now - this.is) > 1e-6) {
      this.free = true;
      return;
    }
    if (!this.holds) this.of = this.at = now;
    this.holds = true;
    let v = inside ? to(this.of) : this.of;
    // back home by itself, without a jump
    if (!inside) {
      v = this.at + (this.of - this.at) * (1 - Math.exp(-dt / 0.15));
      if (Math.abs(v - this.of) < 0.004) v = this.of;
      this.holds = v !== this.of;
    }
    const most = this.fast * dt;
    if (inside) v = this.at + clamp(v - this.at, -most, most);
    this.at = v;
    d1.turn(this.knob, v, false);
    this.is = d1.panel[this.knob];
  }
}

/** What the scroll plays: it opens and shuts the filter, lifts and lowers the note, and at the end of the page brings the voices together. */
export class Guide {
  private readonly cutoff = new Hand('cutoff');
  private readonly attack = new Hand('attack');
  private readonly sustain = new Hand('sustain');
  private readonly release = new Hand('release');
  private readonly detune = new Hand('detune', 0.4);
  /** The same knob on the first screen: a hand on it there says nothing about the end of the page. */
  private readonly apart = new Hand('detune', 0.7);
  private been = false;
  private plays = false;

  /**
   * `way` tells how far the page has come through a section, 0 to 1 from its first word to its last,
   * and nothing when it is elsewhere.
   */
  step(way: (section: string) => number | null, dt: number, moment: boolean): void {
    const swing = (knob: Hand, section: string, first: number, then: number): void => {
      const part = way(section);
      const wave = Math.sin((part ?? 0) * 2 * Math.PI);
      const by = wave > 0 ? first * wave : then * -wave;
      knob.put(part !== null, dt, (of) => clamp(of + by, 0.06, 1));
    };
    swing(this.cutoff, 'filter', 0.3, -0.3);
    // the note is played from its beginning to its end, and each knob is pulled while its part goes by
    const note = way('envelope');
    const pull = (knob: Hand, a: number, b: number, by: number): void => {
      const k = clamp(((note ?? 0) - a) / (b - a));
      knob.put(note !== null, dt, (of) => clamp(of + by * Math.sin(k * Math.PI), 0.06, 1));
    };
    pull(this.attack, 0, 0.42, 0.55);
    pull(this.sustain, 0.4, 0.76, 0.28);
    pull(this.release, 0.7, 1.2, 0.5);
    this.steps(way('sequence'));
    // the first thing the scroll does is what the instrument is called
    const first = way('hero') ?? 0;
    // from the last screen straight to the first: the knob comes home before it is taken again
    if (!moment)
      this.apart.put(first > 0.03 && !this.detune.holds, dt, (of) =>
        clamp(of + 0.42 * smooth((first - 0.03) / 0.6)),
      );
    if (moment) this.been = true;
    // the voices are brought together once; after that the knob belongs to the visitor
    const end = way('zero');
    if (this.been && end !== null) return;
    this.detune.put(
      end !== null && !this.apart.holds,
      dt,
      (of) => of * (1 - clamp(((end ?? 0) - 0.24) / 0.62)),
    );
  }

  /** The row plays under the scroll like a musical box: forwards, backwards and as fast as it is turned. */
  private steps(part: number | null): void {
    if (d1.running || player.patch) {
      this.plays = false;
      return;
    }
    if (part === null) {
      if (this.plays) d1.now = -1;
      this.plays = false;
      return;
    }
    this.plays = true;
    const now = Math.min(15, Math.floor(clamp((part - 0.06) / 0.88) * 16));
    if (now === d1.now) return;
    d1.now = now;
    player.pluck(now);
  }
}

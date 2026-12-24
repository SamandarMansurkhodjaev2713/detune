import { d1 } from '../state/instrument';
import { clamp, type Knob } from '../state/params';

/**
 * A knob in the hands of the scroll. Inside its section it goes where the scroll puts it, past the section it
 * goes back to where it stood. A hand on the knob ends this for the rest of the visit.
 */
class Hand {
  private of = 0;
  private is = 0;
  private holds = false;
  free = false;

  constructor(private readonly knob: Knob) {}

  /** `to` turns the place where the knob stood into the place where it should be. */
  put(inside: boolean, dt: number, to: (of: number) => number): void {
    const now = d1.panel[this.knob];
    if (this.free || (!inside && !this.holds)) return;
    if (this.holds && Math.abs(now - this.is) > 1e-6 && !d1.seated) {
      this.free = true;
      return;
    }
    if (!this.holds) this.of = now;
    this.holds = true;
    let v = inside ? to(this.of) : this.of;
    // back home by itself, without a jump
    if (!inside) {
      v = now + (this.of - now) * (1 - Math.exp(-dt / 0.15));
      if (Math.abs(v - this.of) < 0.004) v = this.of;
      this.holds = v !== this.of;
    }
    d1.turn(this.knob, v, false);
    this.is = d1.panel[this.knob];
  }
}

/** What the scroll plays: it opens and shuts the filter, lifts and lowers the note, and at the end of the page brings the voices together. */
export class Guide {
  private readonly cutoff = new Hand('cutoff');
  private readonly sustain = new Hand('sustain');
  private readonly detune = new Hand('detune');
  private been = false;

  /**
   * `way` tells how far the page has come through a section, 0 to 1 from its first word to its last,
   * and nothing when it is elsewhere.
   */
  step(way: (section: string) => number | null, dt: number, moment: boolean): void {
    const swing = (knob: Hand, section: string, by: number): void => {
      const part = way(section);
      knob.put(part !== null, dt, (of) =>
        clamp(of + by * Math.sin((part ?? 0) * 2 * Math.PI), 0.06, 1),
      );
    };
    swing(this.cutoff, 'filter', 0.3);
    swing(this.sustain, 'envelope', 0.26);
    if (moment) this.been = true;
    // the voices are brought together once; after that the knob belongs to the visitor
    const end = way('zero');
    if (this.been && end !== null) return;
    this.detune.put(end !== null, dt, (of) => of * (1 - clamp(((end ?? 0) - 0.4) / 0.5)));
    if (this.been && !moment && d1.panel.detune > 0) this.detune.free = true;
  }
}

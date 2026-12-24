import { clamp, type Knob, KNOBS, type Panel, snap, START, START_STEPS } from './params';
import { keep, recall } from './store';

type Listener = () => void;

/** The one D-1 on the page. The model, the drawings, the sliders and the sound all read it. */
class Instrument {
  readonly panel: Panel = { ...START };
  steps: boolean[] = [...START_STEPS];
  /** The key being played by the sequencer, -1 when it stands still. */
  now = -1;
  /** The key under a finger, -1 when there is none. */
  finger = -1;
  /** Octaves away from A 440 of the note last asked for, as a frequency. */
  hz = 220;
  sounding = false;
  /** The red knob was last turned by the visitor, not by the scroll. */
  hand = false;
  /** The big knob has clicked into zero and does not turn until the moment is over. */
  seated = false;
  running = false;
  private readonly heard = new Set<Listener>();
  private saving = 0;

  constructor() {
    const saved = recall<{ panel: Partial<Panel>; steps: boolean[] }>('panel');
    if (!saved) return;
    for (const k of KNOBS) {
      const v = saved.panel[k];
      if (typeof v === 'number') this.panel[k] = snap(k, v);
    }
    if (Array.isArray(saved.steps) && saved.steps.length === 16)
      this.steps = saved.steps.map(Boolean);
  }

  subscribe(fn: Listener): void {
    this.heard.add(fn);
  }

  changed(): void {
    for (const fn of this.heard) fn();
  }

  turn(knob: Knob, to: number, remember = true): void {
    if (this.seated && knob === 'detune') return;
    const v = snap(knob, clamp(to));
    if (v === this.panel[knob]) return;
    this.panel[knob] = v;
    if (knob === 'detune') this.hand = remember;
    if (remember) this.save();
    this.changed();
  }

  press(step: number): void {
    this.steps[step] = !this.steps[step];
    this.save();
    this.changed();
  }

  load(panel: Panel): void {
    Object.assign(this.panel, panel);
    this.changed();
  }

  private save(): void {
    clearTimeout(this.saving);
    this.saving = window.setTimeout(() => {
      keep('panel', { panel: this.panel, steps: this.steps });
    }, 300);
  }
}

export const d1 = new Instrument();

import raw from '../content/layout.json';
import { KNOBS, type Knob } from './params';

/** Millimetres on the panel, the same drawing the model and the print are made from. */
export interface Spot {
  id: Knob;
  /** Metres from the middle of the instrument. */
  x: number;
  z: number;
  r: number;
  /** Degrees from one end of the turn to the other. */
  span: number;
}
const span = (id: Knob): number => (id.startsWith('wave') ? 100 : id.startsWith('octave') ? 180 : 270);
export const SPOTS: Spot[] = raw.K.map((k, i) => {
  const id = KNOBS[i] ?? 'detune';
  return { id, x: (k.x - 170) / 1000, z: (k.y - 88) / 1000, r: k.r / 1000, span: span(id) };
});
export const STEP_SPOTS = raw.S.map((k) => ({ x: (k.x - 170) / 1000, z: (k.y - 88) / 1000 }));
/** Height of the panel face, metres. */
export const FACE = 0.0282;
export const angle = (s: Spot, v: number): number => (v - 0.5) * s.span;

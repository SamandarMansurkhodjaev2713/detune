import {
  attackS,
  cents,
  cutoffHz,
  decayS,
  type Knob,
  octave,
  type Panel,
  releaseS,
} from '../state/params';
import { t } from './dom';

const time = (s: number): string =>
  s < 1 ? `${t.num(s * 1000)} ${t.units.ms}` : `${t.num(s, 1)} ${t.units.s}`;
const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** What the display would say, if the D-1 had one. */
export function valueText(k: Knob, p: Panel): string {
  const v = p[k];
  switch (k) {
    case 'detune':
      return t.desk.cents(cents(p));
    case 'waveA':
    case 'waveB':
      return t.play.waves[Math.round(v * 2)] ?? '';
    case 'octaveA':
    case 'octaveB':
      return signed(octave(v));
    case 'cutoff': {
      const hz = cutoffHz(v);
      return hz < 1000 ? `${t.num(hz)} ${t.units.hz}` : `${t.num(hz / 1000, 1)} ${t.units.khz}`;
    }
    case 'attack':
      return time(attackS(v));
    case 'decay':
      return time(decayS(v));
    case 'release':
      return time(releaseS(v));
    default:
      return `${t.num(v * 100)}%`;
  }
}

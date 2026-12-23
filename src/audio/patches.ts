import { type Panel, START } from '../state/params';

export interface Patch {
  id: string;
  panel: Panel;
  /** Seconds between steps. */
  step: number;
  /** Seconds a note is held. */
  hold: number;
  /** MIDI notes, 0 is a rest. */
  notes: number[];
  interval?: number;
  /** The voices take turns: B jumps an octave up on every other note. */
  turns?: boolean;
  glide?: number;
  fall?: number;
  /** Measured loudness correction, see docs/SOUND.md. */
  trim: number;
}
const TRI = 0;
const SAW = 0.5;
const SQR = 1;
const make = (id: string, panel: Partial<Panel>, rest: Omit<Patch, 'id' | 'panel'>): Patch => ({
  id,
  panel: { ...START, ...panel },
  ...rest,
});
const both = (w: number): Partial<Panel> => ({ waveA: w, waveB: w });

export const PATCHES: Patch[] = [
  make(
    'clerks',
    {
      cutoff: 0.55,
      resonance: 0.1,
      amount: 0.15,
      attack: 0.12,
      decay: 0.4,
      sustain: 0.8,
      release: 0.3,
      drive: 0.15,
    },
    { step: 0.5, hold: 0.44, notes: [45, 45, 48, 40], trim: 0.84 },
  ),
  make(
    'ruler',
    {
      cutoff: 0.24,
      resonance: 0.78,
      amount: 0.84,
      attack: 0,
      decay: 0.36,
      sustain: 0.12,
      release: 0.25,
      detune: 0.18,
    },
    { step: 0.24, hold: 0.2, notes: [57, 69, 60, 57, 64, 57, 67, 69], trim: 1.65 },
  ),
  make(
    'committee',
    {
      waveA: TRI,
      waveB: SAW,
      cutoff: 0.48,
      resonance: 0.05,
      amount: 0.1,
      attack: 0.66,
      decay: 0.6,
      sustain: 0.9,
      release: 0.72,
      drive: 0.05,
      detune: 0.2,
    },
    { step: 2.4, hold: 2.3, notes: [57, 64, 60, 67], trim: 0.72 },
  ),
  make(
    'opinion',
    {
      cutoff: 0.58,
      resonance: 0.2,
      amount: 0.25,
      attack: 0.05,
      decay: 0.38,
      sustain: 0.6,
      release: 0.3,
    },
    { step: 0.4, hold: 0.34, notes: [50, 50, 53, 48, 50, 0, 55, 53], interval: 7, trim: 1.01 },
  ),
  make(
    'elevator',
    {
      ...both(SQR),
      cutoff: 0.5,
      resonance: 0.3,
      amount: 0.05,
      attack: 0.18,
      decay: 0.5,
      sustain: 0.85,
      release: 0.36,
      detune: 0.24,
    },
    { step: 0.9, hold: 0.88, notes: [57, 71, 50, 66], glide: 0.7, trim: 0.54 },
  ),
  make(
    'engine',
    {
      ...both(SQR),
      cutoff: 0.4,
      resonance: 0.36,
      amount: 0.12,
      attack: 0.02,
      decay: 0.3,
      sustain: 0.8,
      release: 0.16,
      detune: 0.6,
      drive: 0.4,
    },
    { step: 0.16, hold: 0.13, notes: [33, 33, 33, 33, 33, 33, 36, 33], trim: 0.83 },
  ),
  make(
    'copier',
    {
      ...both(SQR),
      cutoff: 0.38,
      resonance: 0.5,
      amount: 0.55,
      attack: 0,
      decay: 0.2,
      sustain: 0.05,
      release: 0.12,
    },
    {
      step: 0.115,
      hold: 0.07,
      notes: [64, 64, 76, 64, 64, 71, 64, 64, 76, 64, 71, 64, 64, 64, 62, 71],
      trim: 1.4,
    },
  ),
  make(
    'argument',
    {
      cutoff: 0.62,
      resonance: 0.2,
      amount: 0.2,
      attack: 0,
      decay: 0.26,
      sustain: 0.4,
      release: 0.24,
      detune: 0.3,
    },
    { step: 0.12, hold: 0.1, notes: [57, 64, 69, 72, 76, 72, 69, 64], turns: true, trim: 1.02 },
  ),
  make(
    'alarm',
    {
      ...both(TRI),
      cutoff: 0.68,
      resonance: 0.05,
      amount: 0,
      attack: 0.12,
      decay: 0.42,
      sustain: 0.3,
      release: 0.58,
      drive: 0,
    },
    { step: 0.8, hold: 0.3, notes: [69, 76, 0, 0], trim: 1.12 },
  ),
  make(
    'cellar',
    {
      ...both(TRI),
      octaveB: 0.75,
      cutoff: 0.27,
      resonance: 0.14,
      amount: 0.1,
      attack: 0.24,
      decay: 0.5,
      sustain: 0.8,
      release: 0.5,
      drive: 0.5,
    },
    { step: 1.1, hold: 0.9, notes: [33, 31, 28, 31], trim: 0.74 },
  ),
  make(
    'choir',
    {
      cutoff: 0.5,
      resonance: 0.72,
      amount: 0.22,
      attack: 0.56,
      decay: 0.6,
      sustain: 0.85,
      release: 0.6,
      detune: 0.36,
      drive: 0.1,
    },
    { step: 1.6, hold: 1.5, notes: [57, 60, 64, 55], trim: 1.15 },
  ),
  make(
    'lights',
    {
      ...both(SQR),
      cutoff: 0.56,
      resonance: 0.2,
      amount: 0,
      attack: 0.18,
      decay: 0.9,
      sustain: 0.9,
      release: 0.45,
      detune: 0.1,
    },
    { step: 9, hold: 8, notes: [69], fall: 0.125, trim: 0.53 },
  ),
];

/** The line the sixteen keys play. Which of the sixteen sound is up to the visitor. */
export const RIFF = [45, 45, 57, 45, 48, 45, 57, 60, 45, 45, 55, 45, 43, 45, 57, 52];
export const RIFF_STEP = 0.136;
/** Computer keys laid out like a piano, from C. */
export const PIANO = [
  'KeyA',
  'KeyW',
  'KeyS',
  'KeyE',
  'KeyD',
  'KeyF',
  'KeyT',
  'KeyG',
  'KeyY',
  'KeyH',
  'KeyU',
  'KeyJ',
  'KeyK',
];

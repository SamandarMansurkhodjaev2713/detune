/** Everything the front panel can do. Knob positions are stored as 0..1, the way a pointer sits. */
export const KNOBS = [
  'waveA',
  'octaveA',
  'levelA',
  'waveB',
  'octaveB',
  'levelB',
  'detune',
  'cutoff',
  'resonance',
  'amount',
  'drive',
  'attack',
  'decay',
  'sustain',
  'release',
] as const;
export type Knob = (typeof KNOBS)[number];
export type Panel = Record<Knob, number>;

/** Knobs with fixed positions and how many they have. */
export const STOPS: Partial<Record<Knob, number>> = {
  waveA: 3,
  waveB: 3,
  octaveA: 5,
  octaveB: 5,
  detune: 51,
};

export const START: Panel = {
  waveA: 0.5,
  octaveA: 0.5,
  levelA: 0.8,
  waveB: 0.5,
  octaveB: 0.5,
  levelB: 0.8,
  detune: 0.14,
  cutoff: 0.56,
  resonance: 0.24,
  amount: 0.4,
  drive: 0.2,
  attack: 0.12,
  decay: 0.42,
  sustain: 0.55,
  release: 0.4,
};
export const START_STEPS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0].map(Boolean);

export const MAX_CENTS = 50;
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));
export const snap = (k: Knob, v: number): number => {
  const n = STOPS[k];
  return n ? Math.round(clamp(v) * (n - 1)) / (n - 1) : clamp(v);
};

export const cents = (p: Panel): number => Math.round(p.detune * MAX_CENTS);
export const octave = (v: number): number => Math.round(v * 4) - 2;
export const WAVES = ['triangle', 'sawtooth', 'square'] as const;
export const wave = (v: number): (typeof WAVES)[number] => WAVES[Math.round(v * 2)] ?? 'sawtooth';
export const cutoffHz = (v: number): number => 60 * 2 ** (v * 8.2);
export const amountCents = (v: number): number => v * 4800;
/** Seconds. Squared, so the short end of the turn has the fine control. */
export const attackS = (v: number): number => 0.001 + v ** 3 * 4;
export const decayS = (v: number): number => 0.005 + v ** 3 * 8;
export const releaseS = decayS;

export const ratio = (c: number): number => 2 ** (c / 1200);
/** How many times a second two notes a few cents apart swell and fade. */
export const beats = (hz: number, c: number): number => hz * (ratio(c) - 1);
/** Nothing on the page may pulse faster than twice a second, so fast beats are drawn slower. */
export const fold = (b: number): { shown: number; by: number } => {
  let by = 1;
  while (b / by > 2) by *= 2;
  return { shown: b / by, by };
};
export const midiHz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

/**
 * Two cascaded low passes make 24 dB per octave. Q in decibels, as BiquadFilterNode takes it.
 * With the resonance knob shut the pair is a fourth order Butterworth, flat up to the corner.
 */
export const stageQ = (res: number): [number, number] => [-5.33 + res * 6, 2.32 + res * 17];

/** Gain of the pair at a frequency; the drawing of the filter and the sound share these numbers. */
export const filterGain = (hz: number, cut: number, res: number): number =>
  stageQ(res).reduce((g, db) => {
    const x = hz / cut;
    const q = 10 ** (db / 20);
    return g / Math.hypot(1 - x * x, x / q);
  }, 1);

import { BEATS, HUSH, swell } from '../motion/moment';

/**
 * The two voices exactly in tune: one wave twice as tall. A ringing filter climbs through its harmonics with
 * every beat and comes down again. Loudness follows the curve that moves the picture. Returns the way to cut it short.
 */
export function unison(
  ctx: BaseAudioContext,
  hz: number,
  at: number,
  to: AudioNode = ctx.destination,
): () => void {
  const start = at + HUSH;
  const long = 4;
  const out = new GainNode(ctx, { gain: 0 });
  const points = Float32Array.from({ length: 256 }, (_, i) => swell((i / 255) * long) * 0.34);
  points[255] = 0;
  out.gain.setValueCurveAtTime(points, start, long);
  const low = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 11, frequency: hz });
  low.frequency.setValueAtTime(hz, start);
  BEATS.forEach(([beat, force], i) => {
    low.frequency.exponentialRampToValueAtTime(hz * 14 * force, start + beat + 0.16);
    const next = BEATS[i + 1]?.[0] ?? long;
    low.frequency.exponentialRampToValueAtTime(hz * 1.5, start + next);
  });
  const press = new DynamicsCompressorNode(ctx, { threshold: -16, ratio: 8, attack: 0.004 });
  low.connect(press).connect(out).connect(to);
  const voice = (type: OscillatorType, f: number, gain: number): void => {
    const o = new OscillatorNode(ctx, { type, frequency: f });
    o.connect(new GainNode(ctx, { gain })).connect(low);
    o.start(start);
    o.stop(start + long + 0.05);
  };
  voice('sawtooth', hz, 0.3);
  voice('sawtooth', hz, 0.3);
  voice('sine', hz / 2, 0.42);
  return () => {
    const t = ctx.currentTime;
    out.gain.cancelScheduledValues(0);
    out.gain.setTargetAtTime(0, t, 0.07);
  };
}

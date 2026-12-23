import { player } from './player';

let noise: AudioBuffer | null = null;

/**
 * The sound of the thing itself, not of its circuit: a plastic key landing in its frame, a switch falling
 * into the next position. Heard only by those who have already asked for sound, and quieter than any note.
 */
export function touch(kind: 'down' | 'up' | 'notch'): void {
  const ctx = player.context;
  if (!ctx || !player.awake) return;
  const t = ctx.currentTime;
  const loud = { down: 0.16, up: 0.07, notch: 0.09 }[kind];
  if (!noise) {
    noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.04), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++)
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length / 7));
  }
  const tick = ctx.createBufferSource();
  tick.buffer = noise;
  // two keys never land quite the same
  tick.playbackRate.value = (kind === 'up' ? 1.25 : 0.85) + Math.random() * 0.14;
  const shell = ctx.createBiquadFilter();
  shell.type = 'bandpass';
  shell.frequency.value = kind === 'notch' ? 3400 : 1900;
  shell.Q.value = 1.1;
  const a = ctx.createGain();
  a.gain.value = loud;
  tick.connect(shell).connect(a).connect(ctx.destination);
  tick.start(t);
  if (kind !== 'down') return;
  const body = ctx.createOscillator();
  body.frequency.setValueAtTime(210, t);
  body.frequency.exponentialRampToValueAtTime(95, t + 0.03);
  const b = ctx.createGain();
  b.gain.setValueAtTime(loud * 0.7, t);
  b.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  body.connect(b).connect(ctx.destination);
  body.start(t);
  body.stop(t + 0.06);
}

/** Every key of the page and of the panel. The two that start a note of their own are left alone. */
export function touches(): void {
  const key = (e: Event): boolean =>
    e.target instanceof Element && e.target.closest('.btn:not(.hold), [data-step]') !== null;
  let held = false;
  addEventListener('pointerdown', (e) => {
    held = key(e);
    if (held) touch('down');
  });
  addEventListener('pointerup', () => {
    if (held) touch('up');
    held = false;
  });
  addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && key(e)) touch('down');
  });
}

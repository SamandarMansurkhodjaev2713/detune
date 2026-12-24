import type { Director } from '../motion/director';
import { calm, loop } from '../motion/loop';
import { firstTime } from '../state/store';

const LENGTH = 2.1;
const FAST = 9;

/**
 * The first screen is printed in front of the visitor: the line drawing is there at once, a roller lays the
 * black plate over it, then the red one slides over it, misses, and beats slower and slower until it is seven
 * cents away. The last frame is the page itself. Any action plays the rest at once.
 */
export function intro(director: Director): { ready: () => void } {
  const root = document.documentElement;
  const whole = root.classList.contains('tuning') && scrollY < 10;
  const first = firstTime('intro');
  if (calm.matches) return { ready: () => undefined };
  if (!document.querySelector('.hero')) {
    if (document.querySelector('.draft')) director.roll = 0;
    return { ready: () => lay(director) };
  }
  if (!whole || !first) {
    root.classList.remove('tuning');
    settle(director);
    return { ready: () => undefined };
  }
  let time = 0;
  let rate = 1;
  let started = false;
  let over = false;
  let beat = 0;
  const lines = document.querySelector<HTMLElement>('.draft');
  director.roll = 0;
  director.red.x = -1.1;
  const start = (): void => {
    if (started) return;
    started = true;
    root.classList.add('inking');
    director.stir();
  };
  const hurry = (): void => {
    rate = FAST;
    start();
  };
  for (const n of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
    addEventListener(n, hurry, { once: true, passive: true });
  // a slow connection gets the lettering first; the model joins when it arrives
  const late = setTimeout(start, 2600);
  loop.add((dt) => {
    if (over || !started) return false;
    time += dt * rate;
    const r = Math.min(1, time / 0.62);
    director.roll = 1 - (1 - r) ** 2.4;
    // the roller lays tone over the line drawing and takes the lines with it
    if (lines && root.classList.contains('gl'))
      lines.style.clipPath = `inset(0 0 0 ${(director.roll * 100).toFixed(1)}%)`;
    const s = time - 0.42;
    const swing = Math.exp(-Math.max(0, s - 0.2) / 0.42);
    beat += dt * rate * 4.6 * Math.exp(-Math.max(0, s) / 0.62);
    director.red.x =
      s < 0 ? -1.1 : -1.1 * Math.exp(-s / 0.105) + 0.021 * swing * Math.sin(beat * 6.283);
    director.rush = 40 * Math.exp(-Math.max(0, s) / 0.4);
    root.classList.toggle('inked', s >= 0);
    over = time >= LENGTH;
    if (over) {
      clearTimeout(late);
      director.roll = 1;
      director.red.x = director.rush = 0;
      root.classList.remove('tuning', 'inking', 'inked');
    }
    director.stir();
    return !over;
  });
  return { ready: start };
}

/** Beside a list: one pass of the roller turns the line drawing into the instrument. */
function lay(director: Director): void {
  const lines = document.querySelector<HTMLElement>('.draft');
  if (!lines || !document.documentElement.classList.contains('gl')) return;
  lines.classList.add('rolling');
  document.documentElement.classList.add('rolling');
  let time = 0;
  loop.add((dt) => {
    if (time > 1) return false;
    time += dt / 0.5;
    const r = Math.min(1, time);
    director.roll = time > 1 ? 1 : 1 - (1 - r) ** 2;
    lines.style.clipPath = `inset(0 0 0 ${(director.roll * 100).toFixed(1)}%)`;
    if (time > 1) {
      lines.classList.remove('rolling');
      document.documentElement.classList.remove('rolling');
    }
    director.stir();
    return true;
  });
}

/** Coming back in the same visit, and when something is stamped: the plates only nudge into place. */
export function settle(director: Director): void {
  let left = 1;
  loop.add((dt) => {
    if (!left) return false;
    left *= Math.exp(-dt / 0.09);
    if (left < 0.01) left = 0;
    director.red.x = 0.014 * left;
    return left > 0;
  });
}

import type { Director } from '../motion/director';
import { calm, loop, smooth } from '../motion/loop';
import { firstTime } from '../state/store';

/** Seconds from the first move of the red plate to its rest. */
const LENGTH = 1.36;
const FAST = 9;
/** Longer than this nobody waits for the model, milliseconds: the photograph takes its place. */
const PATIENCE = 1050;

export interface Opening {
  /** The roller has passed over the drawing: until then the scene stays out of sight. */
  laid: Promise<void>;
  /** The model is there, or will not come. */
  ready: () => void;
  /** Nothing of the opening moves any more. */
  over: Promise<void>;
}

/**
 * The first screen is printed in front of the visitor. The name and the line drawing are there at once and a
 * roller lays the black plate over the drawing: that much is done by the style sheet, without waiting for
 * anything. Then the red plate slides over the black one, misses, and beats slower and slower until it is seven
 * cents away. The last frame is the page itself. Any action plays the rest at once.
 */
export function intro(director: Director): Opening {
  const root = document.documentElement;
  const whole = root.classList.contains('tuning') && scrollY < 10;
  const first = firstTime('intro');
  const over = Promise.resolve();
  const laid = over;
  if (!document.querySelector('.hero')) {
    if (calm.matches) return { ready: () => undefined, laid, over };
    if (document.querySelector('.draft')) director.roll = 0;
    return {
      ready: () => {
        lay(director);
      },
      laid,
      over,
    };
  }
  if (calm.matches || !whole || !first) {
    root.classList.remove('tuning');
    if (!calm.matches) settle(director);
    return { ready: () => undefined, laid, over };
  }
  return print(director);
}

function print(director: Director): Opening {
  const root = document.documentElement;
  let time = 0;
  let rate = 1;
  let started = false;
  let done = false;
  let beat = 0;
  let end = (): void => undefined;
  const over = new Promise<void>((yes) => {
    end = yes;
  });
  // done by the style sheet: the sleeve of the roller and the picture under it
  const roller = [...document.querySelectorAll('.photo, .photo > div')].flatMap((e) =>
    e.getAnimations(),
  );
  const laid = Promise.all(roller.map((a) => a.finished)).then(
    () => undefined,
    () => undefined,
  );
  director.red.x = -1.1;
  const start = (): void => {
    if (started) return;
    started = true;
    root.classList.add('inked');
    director.stir();
  };
  const hurry = (): void => {
    rate = FAST;
    for (const a of roller) a.finish();
    start();
  };
  for (const n of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
    addEventListener(n, hurry, { once: true, passive: true });
  const late = setTimeout(start, PATIENCE);
  loop.add((dt) => {
    if (done || !started) return false;
    time += dt * rate;
    // it swings about its place and comes to rest there before the last frame
    const calms = 1 - smooth((time - 0.96) / 0.4);
    const swing = Math.exp(-Math.max(0, time - 0.2) / 0.42) * calms;
    beat += dt * rate * 2.6 * Math.exp(-time / 0.62);
    director.red.x = -1.1 * Math.exp(-time / 0.105) + 0.021 * swing * Math.sin(beat * 6.283);
    director.rush = 40 * Math.exp(-time / 0.4) * calms;
    done = time >= LENGTH;
    if (done) {
      clearTimeout(late);
      director.red.x = director.rush = 0;
      root.classList.remove('tuning', 'inked');
      end();
    }
    director.stir();
    return !done;
  });
  return { ready: start, laid, over };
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

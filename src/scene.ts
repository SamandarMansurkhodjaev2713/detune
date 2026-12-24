import { bring, first } from './gl/files';
import type { Stage } from './gl/stage';
import type { Director } from './motion/director';
import { tall } from './motion/loop';
import { $ } from './ui/dom';
import type { Opening } from './ui/intro';

/** The page does not wait for the files of the scene longer than this, milliseconds. Then the pictures stay. */
const PATIENCE = 10_000;
/** A graphics card that has been taken away comes back within this time, or the pictures take over. */
const RETURN = 4000;

const root = document.documentElement;
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** A connection may break off for a moment: the same request once more, a little later each time. */
async function insist(ask: () => Promise<void>): Promise<void> {
  for (const wait of [800, 2500])
    try {
      await ask();
      return;
    } catch {
      await pause(wait);
    }
  await ask();
}

/** The page as it stands without WebGL: every section with a picture of its own, and all of it can be played. */
function plain(director: Director): void {
  director.stage = null;
  root.classList.remove('gl');
  root.classList.add('nogl');
  director.measure();
}

/**
 * The model comes after the first picture and the text. First what is seen from above, then the case, and the
 * two boards when somebody has begun to scroll towards them.
 */
export async function scene(
  director: Director,
  base: string,
  opening: Opening,
  dress: (stage: Stage) => void,
): Promise<void> {
  const canvas = $<HTMLCanvasElement>('#stage');
  let s: Stage;
  try {
    if (!canvas || !document.createElement('canvas').getContext('webgl2'))
      throw new Error('no webgl');
    const above = $('.hero') !== null;
    const files = first(base, tall.matches, above).map(bring);
    const late = pause(PATIENCE).then(() => {
      throw new Error('late');
    });
    const { Stage } = await Promise.race([import('./gl/stage'), late]);
    await Promise.race([Promise.all(files), late]);
    s = new Stage(canvas, tall.matches, base);
    await s.load(above);
  } catch {
    plain(director);
    opening.ready();
    return;
  }
  dress(s);
  await opening.laid;
  director.stage = s;
  director.measure();
  requestAnimationFrame(() => {
    root.classList.add('gl');
    opening.ready();
  });
  guard(canvas, s, director);
  await opening.over;
  try {
    await insist(() => s.fill());
    director.touch();
    if (!$('.apart')) return;
    if (scrollY < 10)
      await new Promise((go) => {
        addEventListener('scroll', go, { once: true, passive: true });
      });
    await insist(() => s.open());
    director.touch();
  } catch {
    plain(director);
  }
}

/** A laptop that was shut, a driver that was restarted: the picture is made again where it was. */
function guard(canvas: HTMLCanvasElement, s: Stage, director: Director): void {
  let wait = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    director.stage = null;
    wait = window.setTimeout(() => {
      wait = 0;
      plain(director);
    }, RETURN);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (!wait) return;
    clearTimeout(wait);
    s.revive();
    director.stage = s;
    director.measure();
  });
}

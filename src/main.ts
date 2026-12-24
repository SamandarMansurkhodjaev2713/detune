import { Director } from './motion/director';
import { jumps } from './motion/jump';
import { calm, loop, tall } from './motion/loop';
import { d1 } from './state/instrument';
import { controls } from './ui/controls';
import { desk } from './ui/desk';
import { $ } from './ui/dom';
import { Drawings } from './ui/drawings';
import { echo } from './ui/echo';
import { intro, settle } from './ui/intro';
import { lost } from './ui/lost';
import { menu } from './ui/menu';
import { badge, claim } from './ui/mine';
import { chosenSide, order } from './ui/order';
import { patches } from './ui/patches';
import { sound } from './ui/sound';
import { tongue } from './ui/tongue';
import { word } from './ui/word';
import { zero } from './ui/zero';
import type { Stage } from './gl/stage';
import { player } from './audio/player';
import { touches } from './audio/touch';

declare global {
  interface Window {
    /** The sheet of this page has come over the last one. Set by the script in the head. */
    landed?: Promise<void>;
  }
}

const root = document.documentElement;
const director = new Director(new Drawings());
let stage: Stage | null = null;

controls();
touches();
desk();
menu(director);
word();
echo();
zero(director);
patches();
lost();
claim();
root.classList.add('told');
/** The number of the visitor's own copy is printed on the case, and the sheet jumps as it is stamped. */
const owned = (stamp: boolean): void => {
  stage?.device.mark(badge());
  director.touch();
  if (stamp && badge() && !calm.matches) settle(director);
};
order(
  (side) => {
    stage?.device.dress(side);
    director.touch();
  },
  () => {
    owned(true);
  },
);
// ordered or taken back on another page or in another tab
const again = (): void => {
  claim();
  stage?.device.dress(chosenSide());
  owned(false);
};
addEventListener('pageshow', (e) => {
  if (e.persisted) again();
});
addEventListener('storage', (e) => {
  if (e.key === 'd1-placed') again();
});
tongue(director);
sound(director);
const opening = intro(director);
jumps();
loop.add(() => {
  player.sync();
  return d1.running;
});

const canvas = $<HTMLCanvasElement>('#stage');
// taken once: the address of the page changes together with its language
const base = new URL(root.dataset.root || './', document.baseURI).href;
/** The model comes after the first picture and the text; without WebGL the page has its own pictures. */
async function model(): Promise<void> {
  if (!canvas || !document.createElement('canvas').getContext('webgl2'))
    throw new Error('no webgl');
  const { Stage } = await import('./gl/stage');
  const s = new Stage(canvas, tall.matches);
  await s.load(base, chosenSide());
  s.device.mark(badge());
  stage = s;
  director.stage = s;
  director.measure();
  requestAnimationFrame(() => {
    root.classList.add('gl');
    opening.ready();
  });
  canvas.addEventListener('webglcontextlost', () => {
    director.stage = null;
    root.classList.replace('gl', 'nogl');
  });
}
const start = async (): Promise<void> => {
  // the scene takes the main thread, and the sheet is still being printed over the last page
  await window.landed?.catch(() => undefined);
  await model().catch(() => {
    root.classList.add('nogl');
    director.measure();
    opening.ready();
  });
};
if (document.readyState === 'complete') setTimeout(() => void start(), 60);
else addEventListener('load', () => setTimeout(() => void start(), 60));

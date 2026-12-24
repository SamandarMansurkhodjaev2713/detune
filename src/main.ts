import { Director } from './motion/director';
import { loop } from './motion/loop';
import { d1 } from './state/instrument';
import { controls } from './ui/controls';
import { desk } from './ui/desk';
import { $ } from './ui/dom';
import { Drawings } from './ui/drawings';
import { echo } from './ui/echo';
import { intro } from './ui/intro';
import { lost } from './ui/lost';
import { menu } from './ui/menu';
import { chosenSide, order } from './ui/order';
import { patches } from './ui/patches';
import { sound } from './ui/sound';
import { tongue } from './ui/tongue';
import { word } from './ui/word';
import { zero } from './ui/zero';
import type { Stage } from './gl/stage';
import { player } from './audio/player';
import { touches } from './audio/touch';
import { tall } from './motion/loop';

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
order((side) => {
  stage?.device.dress(side);
  director.touch();
});
tongue(director);
sound(director);
const opening = intro(director);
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
const start = (): void => {
  model().catch(() => {
    root.classList.add('nogl');
    director.measure();
    opening.ready();
  });
};
if (document.readyState === 'complete') setTimeout(start, 60);
else addEventListener('load', () => setTimeout(start, 60));

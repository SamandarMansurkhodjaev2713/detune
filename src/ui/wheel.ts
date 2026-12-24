import { player } from '../audio/player';
import { touch } from '../audio/touch';
import { d1 } from '../state/instrument';
import { type Knob, STOPS } from '../state/params';
import { $, t } from './dom';

/** Pixels of the wheel for the whole way of a knob, and for one position of a switch. */
const WAY = 1700;
const NOTCH = 70;
/** A pause this long is the end of one turn of the wheel, milliseconds. */
const PAUSE = 260;

/**
 * The wheel belongs to the page, over the instrument as well. A click on a knob, without turning it, lends the
 * wheel to that knob until the pointer leaves, Escape, or the next click. At the end of its way the knob keeps
 * what is left of the gesture, and the next gesture is the page's again.
 */
export function wheel(el: HTMLElement, id: Knob): void {
  let from: { x: number; y: number } | null = null;
  let on: AbortController | null = null;
  let last = 0;
  let raw = 0;
  let steps = 0;
  const drop = (): void => {
    on?.abort();
    on = null;
    delete el.dataset.armed;
  };
  const turn = (e: WheelEvent): void => {
    if (e.ctrlKey) return;
    const by = -(e.deltaY || e.deltaX) * (e.deltaMode ? 24 : 1);
    const fresh = performance.now() - last > PAUSE;
    last = performance.now();
    if (fresh) {
      raw = d1.panel[id];
      steps = 0;
      if ((raw >= 1 && by > 0) || (raw <= 0 && by < 0)) {
        drop();
        return;
      }
    }
    e.preventDefault();
    const n = STOPS[id];
    const was = d1.panel[id];
    if (n && id !== 'detune') {
      steps += by / NOTCH;
      const whole = Math.trunc(steps);
      steps -= whole;
      raw += whole / (n - 1);
    } else raw += by / WAY;
    raw = Math.min(1, Math.max(0, raw));
    d1.turn(id, raw);
    if (was === d1.panel[id]) return;
    if (n && id !== 'detune') touch('notch');
    if (!player.busy) player.blip();
  };
  const lend = (): void => {
    on = new AbortController();
    const { signal } = on;
    el.dataset.armed = '';
    const say = $('output', el);
    if (say) say.dataset.say = t.play.lent;
    el.addEventListener('wheel', turn, { passive: false, signal });
    el.addEventListener('pointerleave', drop, { signal });
    el.addEventListener('blur', drop, { signal });
    addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') drop();
      },
      { signal },
    );
  };
  el.addEventListener('pointerdown', (e) => {
    from = e.button || e.pointerType !== 'mouse' ? null : { x: e.clientX, y: e.clientY };
  });
  el.addEventListener('pointerup', (e) => {
    const still = from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4;
    from = null;
    if (on) drop();
    else if (still) lend();
  });
}

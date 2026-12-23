import { calm, loop } from '../motion/loop';
import { d1 } from '../state/instrument';
import { cents } from '../state/params';
import { $ } from './dom';

/** The red voice of the pointer comes later, by as much as the knob says. */
export function echo(): void {
  const el = $('.echo');
  if (!el || calm.matches || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let to = { x: 0, y: 0 };
  let at: { x: number; y: number } | null = null;
  let over = false;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    to = { x: e.clientX, y: e.clientY };
    at ??= { ...to };
    over =
      e.target instanceof Element &&
      e.target.closest('a,button,[role=slider],input,label') !== null;
    el.classList.add('in');
    loop.wake();
  });
  document.documentElement.addEventListener('pointerleave', () => {
    el.classList.remove('in');
    at = null;
  });
  loop.add((dt) => {
    if (!at) return false;
    const c = cents(d1.panel);
    // over something that answers, the two agree
    const late = over ? 0.012 : 0.02 + c * 0.004;
    const k = c ? 1 - Math.exp(-dt / late) : 1;
    at.x += (to.x - at.x) * k;
    at.y += (to.y - at.y) * k;
    el.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px)`;
    return Math.hypot(to.x - at.x, to.y - at.y) > 0.3;
  });
}

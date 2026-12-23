import type { Director } from '../motion/director';
import { calm, loop } from '../motion/loop';
import { firstTime } from '../state/store';
import { $, t } from './dom';

/** Two lines come together from 438 to 440 Hz. Any action skips it; one showing per tab. */
export function intro(director: Director): void {
  const box = $('.intro');
  const number = $('.intro b');
  if (!box || !number || calm.matches || scrollY > 10 || !firstTime('intro')) return;
  const root = document.documentElement;
  root.classList.add('tuning');
  director.arrive = 1;
  let time = 0;
  let over = false;
  const end = (): void => {
    over = true;
    director.arrive = Math.min(director.arrive, 0.2);
    root.classList.remove('tuning');
  };
  for (const n of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
    addEventListener(n, end, { once: true, passive: true });
  loop.add((dt) => {
    if (over) return false;
    time += dt;
    const k = Math.min(1, time / 1.25);
    // the closer the pitch, the slower the beat, so the last cents take the longest
    const left = (1 - k) ** 2;
    box.style.setProperty('--off', (left * Math.cos(time * 9 * left + 0.2)).toFixed(3));
    number.textContent = t.num(440 - 2 * left, 1);
    director.arrive = Math.max(director.arrive, left);
    if (k >= 1) end();
    return !over;
  });
}

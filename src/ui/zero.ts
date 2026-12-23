import type { Director } from '../motion/director';
import { d1 } from '../state/instrument';
import { cents } from '../state/params';
import { $, t } from './dom';

/** When the visitor tunes the voices together the page has a moment of silence. */
export function zero(director: Director): void {
  const done = $('.z-done');
  let was = cents(d1.panel);
  let timer = 0;
  const keys = [
    [$('.to0'), 0],
    [$('.to7'), 7],
  ] as const;
  const show = (): void => {
    const c = cents(d1.panel);
    // the key of the place where the knob already stands stays down
    for (const [el, at] of keys) el?.setAttribute('aria-pressed', String(c === at));
    if (c === was) return;
    was = c;
    clearTimeout(timer);
    if (c) {
      if (done) done.textContent = '';
      return;
    }
    timer = window.setTimeout(() => {
      director.flat();
      if (done) done.textContent = t.zero.done;
    }, 350);
  };
  d1.subscribe(show);
  show();
  document.addEventListener('tongue', () => {
    if (done?.textContent) done.textContent = t.zero.done;
  });
  if (!was && done) done.textContent = t.zero.done;
  const go = (to: number): void => {
    const from = d1.panel.detune;
    const start = performance.now();
    const step = (): void => {
      const k = Math.min(1, (performance.now() - start) / 700);
      d1.turn('detune', from + (to - from) * k * (2 - k));
      if (k < 1) setTimeout(step, 16);
    };
    step();
  };
  $('.to0')?.addEventListener('click', () => {
    go(0);
  });
  $('.to7')?.addEventListener('click', () => {
    go(0.14);
  });
}

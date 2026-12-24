import type { Director } from '../motion/director';
import { calm } from '../motion/loop';
import { touch } from '../audio/touch';
import { still } from '../motion/still';
import { $ } from './dom';

/** The page parts into its two sheets, black and red, and the way out is printed between them. */
export function menu(director: Director): void {
  const box = $<HTMLDialogElement>('#menu');
  const open = $<HTMLButtonElement>('.menu-open');
  if (!box || !open) return;
  const root = document.documentElement;
  let timer = 0;
  const go = (to: 0 | 1): void => {
    clearTimeout(timer);
    root.classList.toggle('parted', to === 1);
    open.setAttribute('aria-expanded', String(to === 1));
    director.partedTo = to;
    director.stir();
    touch(to ? 'open' : 'shut');
  };
  const shut = (): void => {
    if (!director.partedTo) {
      clearTimeout(timer);
      if (box.open) box.close();
      return;
    }
    go(0);
    // the words go back into the sheets first; the dialog itself has nothing to show after that
    timer = window.setTimeout(
      () => {
        box.close();
      },
      calm.matches ? 0 : 200,
    );
  };
  open.addEventListener('click', () => {
    if (!box.open) box.showModal();
    still('menu', true);
    clearTimeout(timer);
    // the words are laid out and painted in their starting place in one frame and sent to the gap in the
    // next, or the two styles of the whole page would be worked out in one long step
    requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        if (box.open) go(1);
      });
    });
  });
  box.addEventListener('cancel', (e) => {
    e.preventDefault();
    shut();
  });
  box.addEventListener('close', () => {
    if (director.partedTo) go(0);
    still('menu', false);
    open.focus({ preventScroll: true });
  });
  $('.menu-shut')?.addEventListener('click', shut);
  box.addEventListener('click', (e) => {
    if (e.target === box) shut();
    // the way to the page one is on already goes to its beginning
    const link = e.target instanceof Element ? e.target.closest('[aria-current]') : null;
    if (!link) return;
    e.preventDefault();
    still('menu', false);
    scrollTo({ top: 0, behavior: 'instant' });
    shut();
  });
  // pushing the sheets back together with a finger
  let from: { x: number; y: number } | null = null;
  box.addEventListener('pointerdown', (e) => {
    from = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY };
  });
  box.addEventListener('pointermove', (e) => {
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < 64) return;
    from = null;
    shut();
  });
}

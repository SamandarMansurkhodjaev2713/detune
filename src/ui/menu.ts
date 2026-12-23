import type { Director } from '../motion/director';
import { calm } from '../motion/loop';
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
  };
  const shut = (): void => {
    if (!director.partedTo) return;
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
    // the words must exist in their starting place before they are sent to the gap
    void box.offsetWidth;
    go(1);
  });
  box.addEventListener('cancel', (e) => {
    e.preventDefault();
    shut();
  });
  box.addEventListener('close', () => {
    if (director.partedTo) go(0);
    open.focus({ preventScroll: true });
  });
  $('.menu-shut')?.addEventListener('click', shut);
  box.addEventListener('click', (e) => {
    if (e.target === box) shut();
  });
}

import type { Director } from '../motion/director';
import { $ } from './dom';

/** The page parts into its two plates; the way out is printed between them. */
export function menu(director: Director): void {
  const box = $<HTMLDialogElement>('#menu');
  const open = $<HTMLButtonElement>('.menu-open');
  if (!box || !open) return;
  const root = document.documentElement;
  open.addEventListener('click', () => {
    box.showModal();
    root.classList.add('parted');
    director.partedTo = 1;
    director.touch();
  });
  box.addEventListener('close', () => {
    root.classList.remove('parted');
    director.partedTo = 0;
    director.touch();
    open.focus({ preventScroll: true });
  });
  $('.menu-shut')?.addEventListener('click', () => {
    box.close();
  });
  box.addEventListener('click', (e) => {
    if (e.target === box) box.close();
  });
}

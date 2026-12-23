import { player } from '../audio/player';
import { $ } from './dom';

/** 404 Hz against 440 Hz, both at once. */
export function lost(): void {
  const b = $<HTMLButtonElement>('.hear');
  b?.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    if (on) player.wrong(404, 440);
    else player.stop();
  });
}

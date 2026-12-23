import { PATCHES } from '../audio/patches';
import { player } from '../audio/player';
import { d1 } from '../state/instrument';
import { $, $$ } from './dom';

export function patches(): void {
  const list = $$<HTMLButtonElement>('[data-patch]');
  if (!list.length) return;
  for (const b of list)
    b.addEventListener('click', () => {
      const p = PATCHES.find((x) => x.id === b.dataset.patch);
      if (!p) return;
      if (player.patch === p.id) player.stop();
      else player.playPatch(p);
    });
  const show = (): void => {
    for (const b of list) {
      const on = player.patch === b.dataset.patch;
      b.setAttribute('aria-pressed', String(on));
      const s = $('.ps', b);
      if (s) s.textContent = (on ? s.dataset.stop : s.dataset.play) ?? '';
    }
  };
  d1.subscribe(show);
}

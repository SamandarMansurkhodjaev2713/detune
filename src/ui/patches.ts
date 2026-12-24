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
  // the page ends where a line of the list begins, so no key is left half under the top row
  const page = $('main');
  const bar = $('.bar');
  let rest = 0;
  const even = (): void => {
    if (!page || !bar) return;
    const end = document.documentElement.scrollHeight - rest - innerHeight + bar.offsetHeight;
    const tops = list.map((b) => b.getBoundingClientRect().top + scrollY);
    const next = end > (tops[0] ?? 0) ? (tops.find((y) => y >= end - 1) ?? end) - end : 0;
    if (Math.abs(next - rest) < 1) return;
    rest = Math.max(0, Math.round(next));
    page.style.setProperty('--rest', `${rest}px`);
  };
  // on the next frame: an observer may not change what it is looking at
  new ResizeObserver(() => requestAnimationFrame(even)).observe(document.body);
  addEventListener('resize', even);
}

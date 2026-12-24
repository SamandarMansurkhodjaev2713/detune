import { player } from '../audio/player';
import { touch } from '../audio/touch';
import type { Director } from '../motion/director';
import { loop } from '../motion/loop';
import { d1 } from '../state/instrument';
import { cents } from '../state/params';
import { $ } from './dom';

/** The switch of the sound. Off it is one flat line, on it is two waves that slowly pass each other. */
export function sound(director: Director): void {
  const key = $<HTMLButtonElement>('[data-sound]');
  if (!key) return;
  const show = (): void => {
    key.setAttribute('aria-pressed', String(player.wish === true));
  };
  key.addEventListener('click', () => {
    const on = player.wish !== true;
    if (!on) touch('up');
    player.turn(on);
    if (on) touch('notch');
  });
  document.addEventListener('sound', () => {
    show();
    loop.wake();
  });
  addEventListener('beforeunload', () => {
    player.leave();
  });
  addEventListener('pageshow', (e) => {
    if (e.persisted) player.back();
  });
  // a knob was turned in silence: the switch shows where the sound is
  document.addEventListener('ask', () => {
    key.classList.remove('ask');
    void key.offsetWidth;
    key.classList.add('ask');
  });
  show();
  // Safari counts the end of a touch and a click, not the press itself
  for (const n of ['pointerup', 'touchend', 'click', 'keydown'])
    addEventListener(
      n,
      () => {
        player.nudge();
      },
      { passive: true },
    );
  // chosen on an earlier page or visit: a browser still wants one press before the first sound
  if (player.wish) {
    const from = new AbortController();
    const wake = (): void => {
      from.abort();
      if (player.wish) player.wake();
    };
    if (navigator.userActivation?.hasBeenActive) wake();
    else
      for (const n of ['pointerup', 'keydown'])
        addEventListener(n, wake, { signal: from.signal, passive: true });
  }
  loop.add(() => {
    const { scene } = director;
    const bright = scene === 'filter' ? 0.25 + 1.7 * d1.panel.cutoff : 1;
    player.ground(scene, cents(d1.panel), scene === 'envelope' ? director.loud : 1, bright);
    return false;
  });
}

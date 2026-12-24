import { player } from '../audio/player';

/** How long a finger may rest on a control before it is not the beginning of a scroll, milliseconds. */
const REST = 110;

/**
 * A control of the instrument is heard while it is held: a note begins with the press and ends with it, and a key
 * of the keyboard gives a short one. A finger wakes the sound only when it is lifted, so its first note comes then.
 */
export function ear(el: HTMLElement): void {
  let wait = 0;
  el.addEventListener('pointerdown', (e) => {
    if (e.button || player.busy) return;
    const asleep = e.pointerType !== 'mouse' && !player.awake;
    clearTimeout(wait);
    if (e.pointerType === 'mouse') player.hear();
    else if (!asleep)
      wait = window.setTimeout(() => {
        player.hear();
      }, REST);
    // the press may end anywhere in the window
    const over = new AbortController();
    const up = (x: PointerEvent): void => {
      if (x.pointerId !== e.pointerId) return;
      over.abort();
      clearTimeout(wait);
      if (player.busy) return;
      if (asleep && x.type === 'pointerup') player.blip();
      else player.release();
    };
    for (const n of ['pointerup', 'pointercancel'] as const)
      addEventListener(n, up, { signal: over.signal });
  });
  el.addEventListener('keydown', (e) => {
    if (/^(Arrow|Page|Home|End)/.test(e.key) && !player.busy) player.blip();
  });
}

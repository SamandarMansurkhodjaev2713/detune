import { BEATS } from '../motion/moment';
import { $ } from './dom';

/** Pixels between the letters and the edge of the window. */
const EDGE = 16;

/**
 * The name over the moment of zero. DETUNE stands where the first screen has it, its plates come together,
 * and when the two voices sound as one the DE leaves: what is left is TUNE, from wall to wall.
 */
export function tunedWord(
  there: boolean,
): { open: () => void; shut: (ms: number, there: boolean) => void } | null {
  const word = $('.hero .word');
  if (!word) return null;
  const box = document.createElement('div');
  box.className = 'tuned';
  box.setAttribute('aria-hidden', 'true');
  const copy = document.createElement('div');
  copy.className = 'word';
  copy.style.cssText = word.style.cssText;
  copy.innerHTML = word.innerHTML;
  // the letters of the page are told where their plates lie, these listen to the word
  for (const l of copy.children) l.removeAttribute('style');
  box.append(copy);
  // beside the body, not in it: a change of language walks through the body of two pages side by side
  document.documentElement.append(box);
  box.animate(
    [
      { opacity: there ? 1 : 0, offset: 0 },
      { opacity: 1, offset: 1 },
    ],
    { duration: 220 },
  );
  // the red plate is far out to one side and slides home
  if (!there) {
    copy.style.setProperty('--dx', '90px');
    void copy.offsetWidth;
  }
  copy.classList.add('landing');
  copy.style.setProperty('--dx', '0px');
  copy.style.setProperty('--dy', '0px');

  const letters = [...copy.children] as HTMLElement[];
  // the word is stretched to the width of the window, its height is its own
  const k = new DOMMatrixReadOnly(getComputedStyle(copy).transform).a || 1;
  const at = letters.map((l) => l.getBoundingClientRect());
  const [first, tee, last] = [at[0], at[2], at[at.length - 1]];
  const size = parseFloat(getComputedStyle(copy).fontSize);
  // the boxes are cut closer than the letters: where the ink of a capital begins and ends inside one
  const pen = document.createElement('canvas').getContext('2d');
  let [top, tall] = [0, 0.74 * size];
  if (pen && first) {
    pen.font = `900 ${size}px ${getComputedStyle(copy).fontFamily}`;
    const e = pen.measureText('E');
    const line = first.height / 2 + (e.fontBoundingBoxAscent - e.fontBoundingBoxDescent) / 2;
    top = line - e.actualBoundingBoxAscent;
    tall = e.actualBoundingBoxAscent;
  }
  const wide =
    tee && last ? (innerWidth - 2 * EDGE) / (last.right + 0.015 * size * k - tee.left) : 1;
  const bar = $('.bar')?.offsetHeight ?? 0;
  let moves: { l: HTMLElement; to: string; a: Animation }[] = [];
  /** The letters grow and come to the middle of the window, over the knob. */
  const grow = (): typeof moves =>
    letters.flatMap((l, i) => {
      const r = at[i];
      if (!r || !first || !tee) return [];
      const height = Math.min(innerHeight * 0.44, innerWidth * 0.66);
      const high = height / tall;
      const up = (innerHeight + bar - height) / 2 - r.top - top * high;
      const to =
        i < 2
          ? `translate(${((first.left - tee.left) * 1.25) / k}px, ${up}px) scaleY(${high})`
          : `translate(${(EDGE + (r.left - tee.left) * wide - r.left) / k}px, ${up}px) scale(${wide}, ${high})`;
      l.style.transformOrigin = '0 0';
      const a = l.animate([{ transform: 'none' }, { transform: to }], {
        duration: 900,
        easing: 'cubic-bezier(0.2,1.25,0.32,1)',
        fill: 'both',
      });
      return [{ l, to, a }];
    });
  // on the first screen the copy stands in for the word itself, so there are never two of them
  const up = there ? word.getBoundingClientRect().top - (first?.top ?? 0) : 0;
  const lift = [{ translate: `0 ${up}px` }, { translate: '0 0' }];
  if (there) word.style.visibility = 'hidden';
  if (up > 1) copy.animate(lift, { duration: 420, easing: 'cubic-bezier(0.3,0,0.1,1)' });
  return {
    open: () => {
      moves = grow();
      // the word takes a breath with every beat
      for (const [at, force] of BEATS)
        box.animate(
          [
            { transform: 'none' },
            { transform: `scale(${1 + 0.03 * force})`, offset: 0.22 },
            { transform: 'none' },
          ],
          { duration: 760, delay: at * 1000, easing: 'ease-out' },
        );
    },
    // `there` when the page still stands where the word was taken from; otherwise it only fades
    shut: (ms, there) => {
      if (there && up > 1)
        copy.animate(lift.reverse(), {
          duration: ms * 0.7,
          easing: 'cubic-bezier(0.45,0,0.1,1)',
          fill: 'both',
        });
      for (const { l, to, a } of moves) {
        a.cancel();
        l.animate([{ transform: to }, { transform: 'none' }], {
          duration: ms * 0.7,
          easing: 'cubic-bezier(0.45,0,0.1,1)',
          fill: 'both',
        });
      }
      const out = box.animate(
        there
          ? [{ opacity: 1 }, { opacity: 1 }]
          : [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }],
        {
          duration: ms,
          fill: 'forwards',
        },
      );
      // an animation in a page that is not drawn does not end, and the word must not stay for that
      const late = new Promise((done) => setTimeout(done, ms + 200));
      void Promise.race([out.finished, late]).then(() => {
        word.style.visibility = '';
        box.remove();
      });
    },
  };
}

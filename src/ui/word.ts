import { $ } from './dom';

/** The name runs from wall to wall. The style sheet does it by the window, this by the page beside a scroll bar. */
export function word(): void {
  const el = $('.word');
  if (!el) return;
  const fit = (): void => {
    const letters = [...el.children].reduce((s, c) => s + (c as HTMLElement).offsetWidth, 0);
    const own = letters + parseFloat(getComputedStyle(el).paddingLeft) * 2;
    // the parent, because the word itself is already stretched on the second call
    const k = letters ? (el.parentElement?.clientWidth ?? own) / own : 1;
    el.style.width = `${(100 / k).toFixed(3)}%`;
    el.style.transform = `scaleX(${k.toFixed(4)})`;
  };
  fit();
  addEventListener('resize', fit);
}

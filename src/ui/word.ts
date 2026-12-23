import { $ } from './dom';

/** The name runs from wall to wall: a low window makes the letters wider, not further apart. */
export function word(): void {
  const el = $('.word');
  if (!el) return;
  const fit = (): void => {
    const letters = [...el.children].reduce((s, c) => s + (c as HTMLElement).offsetWidth, 0);
    // the parent, because the word itself is already stretched on the second call
    const room =
      (el.parentElement?.clientWidth ?? 0) - parseFloat(getComputedStyle(el).paddingLeft) * 2;
    const k = letters ? room / letters : 1;
    el.style.justifyContent = 'flex-start';
    el.style.width = `${(100 / k).toFixed(3)}%`;
    el.style.transform = `scaleX(${k.toFixed(4)})`;
  };
  void document.fonts.ready.then(fit);
  addEventListener('resize', fit);
}

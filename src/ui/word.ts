import { $ } from './dom';

/** The name runs from wall to wall: a low window makes the letters wider, not further apart. */
export function word(): void {
  const el = $('.word');
  if (!el) return;
  const fit = (): void => {
    const letters = [...el.children].reduce((s, c) => s + (c as HTMLElement).offsetWidth, 0);
    const room = el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) * 2;
    const k = letters ? room / letters : 1;
    el.style.justifyContent = 'flex-start';
    el.style.width = `${(100 / k).toFixed(3)}%`;
    el.style.transform = `scaleX(${k.toFixed(4)})`;
  };
  void document.fonts.ready.then(fit);
  addEventListener('resize', fit);
}

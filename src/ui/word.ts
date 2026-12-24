import { $ } from './dom';

/** The name runs from wall to wall: a low window makes the letters wider, not further apart. */
export function word(): void {
  const el = $('.word');
  if (!el) return;
  const fit = (): void => {
    const letters = [...el.children].reduce((s, c) => s + (c as HTMLElement).offsetWidth, 0);
    const { paddingLeft, fontSize } = getComputedStyle(el);
    // the ink of E is a little wider than its box; with that both margins are equal
    const own = letters + parseFloat(paddingLeft) * 2 + parseFloat(fontSize) * 0.03;
    // the parent, because the word itself is already stretched on the second call
    const k = letters ? (el.parentElement?.clientWidth ?? own) / own : 1;
    el.style.justifyContent = 'flex-start';
    el.style.width = `${(100 / k).toFixed(3)}%`;
    el.style.transform = `scaleX(${k.toFixed(4)})`;
  };
  void document.fonts.ready.then(fit);
  addEventListener('resize', fit);
}

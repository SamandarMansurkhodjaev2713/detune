import { $, print, t } from './dom';

let timer = 0;
/** Says something on the hold button for a moment. */
export function hint(text: string): void {
  const el = $('.hold');
  if (!el) return;
  print(el, text);
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    print(el, t.desk.hold);
  }, 2600);
}

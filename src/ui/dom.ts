import { en } from '../content/en';
import { ru } from '../content/ru';

/** The words of the language the page is in now. */
export let t = document.documentElement.lang === 'ru' ? ru : en;
export const speak = (lang: string): void => {
  t = lang === 'ru' ? ru : en;
};
export const $ = <T extends Element = HTMLElement>(
  s: string,
  root: ParentNode = document,
): T | null => root.querySelector<T>(s);
export const $$ = <T extends Element = HTMLElement>(
  s: string,
  root: ParentNode = document,
): T[] => [...root.querySelectorAll<T>(s)];
/** Changes both plates of a printed label. */
export const print = (el: Element | null, text: string): void => {
  const two = el?.matches('.two') ? el : el?.querySelector('.two');
  if (two instanceof HTMLElement) {
    two.textContent = text;
    two.dataset.t = text;
  } else if (el) el.textContent = text;
};

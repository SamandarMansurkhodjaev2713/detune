import type { Copy } from '../content/en';
import type { Side } from '../gl/materials';
import { keep, recall } from '../state/store';
import { $$, print, t } from './dom';

/** What the visitor has ordered. The address they gave is not kept. */
export interface Placed {
  batch: '1' | '2';
  side: Side;
  qty: '1' | '2';
  to: 'eu' | 'uk' | 'us' | 'ot';
  /** Which of the five hundred. */
  no: number;
}

export function placed(): Placed | null {
  const o = recall<Partial<Placed>>('placed');
  if (!o || typeof o.no !== 'number' || !o.side || !o.to) return null;
  return {
    batch: o.batch === '2' ? '2' : '1',
    side: o.side,
    qty: o.qty === '2' ? '2' : '1',
    to: o.to,
    no: o.no,
  };
}
export const place = (o: Placed | null): void => {
  keep('placed', o);
  document.documentElement.classList.toggle('placed', o !== null);
};

/** Printed on the case, the way a print is numbered. */
export const badge = (o = placed()): string => {
  if (o?.batch !== '1') return '';
  return o.qty === '2' ? `${o.no}, ${o.no + 1}/500` : `${o.no}/500`;
};

/**
 * After an order the site belongs to its owner: nothing offers the same thing again. Every line that knows
 * about it is written from the copy in both directions, so an order can also be taken back.
 */
export function claim(root: ParentNode = document, copy: Copy = t): void {
  const o = placed();
  const own = o ? copy.mine(o) : null;
  const plain = {
    go: copy.preorder,
    short: copy.preorderShort,
    nav: copy.nav.order,
    title: copy.order.title,
    lead: copy.hero.lead,
    more: copy.hero.body,
    batch: copy.zero.batch,
  };
  for (const el of $$('[data-own]', root)) {
    const key = el.dataset.own as keyof typeof plain;
    const text = own?.[key] ?? plain[key];
    if (el.textContent !== text) print(el, text);
  }
}

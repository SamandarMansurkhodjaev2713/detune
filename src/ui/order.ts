import type { Side } from '../gl/materials';
import { touch } from '../audio/touch';
import { calm } from '../motion/loop';
import { keep, recall } from '../state/store';
import { $, print, t } from './dom';
import { claim, place, type Placed, placed } from './mine';

const UNIT = 1290;
const DEPOSIT = 200;
const SHIP = { eu: 24, uk: 38, us: 64, ot: 89 };
type Region = keyof typeof SHIP;
interface Order {
  batch: '1' | '2';
  side: Side;
  qty: string;
  to: Region;
}
const FRESH: Order = { batch: '1', side: 'walnut', qty: '1', to: 'eu' };
const BATCHES = ['1', '2'] as const;
const SIDES = ['walnut', 'ash', 'black'] as const;
const pick = <T extends string>(all: readonly T[], v: unknown, or: T): T =>
  all.find((x) => x === v) ?? or;
const clean = (o: Partial<Order>): Order => ({
  batch: pick(BATCHES, o.batch, '1'),
  side: pick(SIDES, o.side, 'walnut'),
  qty: pick(['1', '2'], o.qty, '1'),
  to: pick(['eu', 'uk', 'us', 'ot'] as const, o.to, 'eu'),
});
export const chosenSide = (): Side =>
  placed()?.side ?? clean(recall<Partial<Order>>('order') ?? {}).side;

/** A demo order: it checks, waits, can be refused and can succeed, and sends nothing. */
export function order(dress: (side: Side) => void, owned: () => void): void {
  const form = $<HTMLFormElement>('#order');
  const done = $('.done');
  if (!form || !done) return;
  const mail = $<HTMLInputElement>('#mail', form);
  const button = $<HTMLButtonElement>('.big', form);
  const refuse = $<HTMLInputElement>('.x-dec', form);
  const sold = $<HTMLInputElement>('.x-sold', form);
  let mine = placed();
  const say = (s: string, text: string): void => {
    const e = $(s, form);
    if (e) e.textContent = text;
  };
  const now = (): Order => clean(Object.fromEntries(new FormData(form)) as Partial<Order>);
  const put = (o: Order): void => {
    for (const [name, value] of Object.entries(o)) {
      const f = form.elements.namedItem(name);
      if (f instanceof RadioNodeList || f instanceof HTMLSelectElement) f.value = value;
    }
    bill();
  };
  const bill = (): void => {
    const o = now();
    const n = Number(o.qty);
    const one = o.batch === '1';
    say('[data-s=unit]', t.money(UNIT * n));
    say('[data-s=delivery]', t.money(SHIP[o.to] * n));
    say('[data-s=total]', t.money((UNIT + SHIP[o.to]) * n));
    say('[data-s=now]', t.money(DEPOSIT * n));
    say('[data-s=note]', t.order.notes[o.to]);
    $('.b1', form)?.toggleAttribute('hidden', !one);
    // what has been paid already is not asked for again
    const paid = mine?.batch === '1' ? Number(mine.qty) : 0;
    const same = mine?.batch === o.batch && n <= (paid || n);
    const rest = t.order.pay(t.money(DEPOSIT * Math.max(1, n - paid)));
    print(button, same ? t.order.save : one ? rest : t.order.notify);
    dress(o.side);
    keep('order', o);
  };
  const error = (text: string): void => {
    if (text) touch('no');
    say('#mail-e', text);
    if (text) mail?.setAttribute('aria-invalid', 'true');
    else mail?.removeAttribute('aria-invalid');
  };
  const fault = (): string => {
    const v = mail?.value.trim() ?? '';
    if (!v) return t.order.empty;
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : t.order.bad;
  };
  form.addEventListener('input', (e) => {
    if (e.target === mail) error('');
    bill();
  });
  sold?.addEventListener('change', () => {
    const first = $<HTMLInputElement>('[name=batch][value="1"]', form);
    if (first) first.disabled = sold.checked;
    say('[data-note="1"]', sold.checked ? t.order.oneGone : t.order.oneNote);
    say('.gone', sold.checked ? t.order.gone : '');
    put({ ...now(), batch: sold.checked ? '2' : '1' });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    say('.pay-e', '');
    if (button?.getAttribute('aria-busy') === 'true') return;
    const wrong = fault();
    if (wrong) {
      error(wrong);
      mail?.focus();
      return;
    }
    button?.setAttribute('aria-busy', 'true');
    print(button, t.order.wait);
    setTimeout(
      () => {
        button?.removeAttribute('aria-busy');
        bill();
        const o = now();
        if (refuse?.checked && o.batch === '1') {
          refuse.checked = false;
          say('.pay-e', t.order.declined);
          touch('no');
          button?.focus();
          return;
        }
        finish(o);
      },
      calm.matches ? 300 : 1100,
    );
  });
  const show = (): void => {
    form.hidden = mine !== null;
    done.hidden = mine === null;
  };
  const finish = (o: Order): void => {
    // a change keeps the number; two take two in a row
    const no = mine?.no ?? 37 + Math.floor(Math.random() * 452);
    mine = { ...o, qty: o.qty === '2' ? '2' : '1', no };
    place(mine);
    claim();
    owned();
    receipt(mine);
    touch('done');
    show();
    done.focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: 'instant' });
  };
  const receipt = (o: Placed): void => {
    const n = Number(o.qty);
    const to = mail?.value.trim() || t.order.yourMail;
    const one = o.batch === '1';
    const h = $('h2', done);
    const p = $('p', done);
    // the name of the instrument must not break at its hyphen
    if (h)
      h.innerHTML = (one ? t.order.done1(n, t.order.side[o.side]) : t.order.done2).replace(
        /D-1s?/,
        '<span class="whole">$&</span>',
      );
    if (p)
      p.textContent = one
        ? t.order.text1(
            t.money(DEPOSIT * n),
            t.money((UNIT + SHIP[o.to] - DEPOSIT) * n),
            to,
            n === 2 ? `${o.no}, ${o.no + 1}` : `${o.no}`,
          )
        : t.order.text2(to);
  };
  document.addEventListener('tongue', () => {
    bill();
    if (mail?.hasAttribute('aria-invalid')) say('#mail-e', fault());
    if (mine) receipt(mine);
  });
  const reopen = (): void => {
    done.hidden = true;
    form.hidden = false;
    bill();
    $<HTMLSelectElement>('#qty', form)?.focus();
  };
  $('.d-edit')?.addEventListener('click', reopen);
  $('.d-new')?.addEventListener('click', () => {
    if (mail) mail.value = '';
    mine = null;
    place(null);
    claim();
    owned();
    put(FRESH);
    reopen();
  });
  put(mine ?? clean(recall<Partial<Order>>('order') ?? {}));
  if (mine) receipt(mine);
  show();
}

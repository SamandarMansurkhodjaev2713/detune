import type { Director } from '../motion/director';
import { touch } from '../audio/touch';
import { en } from '../content/en';
import { ru } from '../content/ru';
import { calm, loop } from '../motion/loop';
import { d1 } from '../state/instrument';
import { $, $$, speak, t } from './dom';
import { claim } from './mine';

const HALF = 380;
const WHOLE = 780;
/** Written by the scripts or by the visitor; the other page knows nothing about them. */
const OWN =
  /^(style|class|src|hidden|value|open|disabled|checked|aria-(pressed|expanded|busy|value\w+|invalid))$/;

interface Change {
  node: Text;
  text: string;
}

/**
 * Changes the language without leaving the page. The red plate is printed in the new language first,
 * the black one is still in the old; then they are brought together in the new one.
 */
export function tongue(director: Director): void {
  const link = $<HTMLAnchorElement>('[data-lang]');
  if (!link) return;
  // written relative to the first address, it would be asked for in the wrong folder after the change
  const icon = $<HTMLLinkElement>('link[rel=icon]');
  if (icon) icon.setAttribute('href', icon.href);
  // so are the pictures of the styles that came inside the page: the same sheet as a file knows its own folder
  for (const i of $$<HTMLImageElement>('main img')) i.setAttribute('src', i.src);
  for (const s of $$<HTMLSourceElement>('main source'))
    s.srcset = new URL(s.srcset, location.href).href;
  const inside = $<HTMLStyleElement>('style[data-from]');
  let sheet: Promise<unknown> | undefined;
  const outside = (): Promise<unknown> =>
    (sheet ??= inside
      ? new Promise((done, fail) => {
          const file = document.createElement('link');
          file.rel = 'stylesheet';
          file.href = new URL(inside.dataset.from ?? '', document.baseURI).href;
          file.onload = () => {
            // its letters are the same files, but not a frame may pass without them
            void Promise.allSettled([...document.fonts].map((f) => f.load())).then(() => {
              inside.remove();
              done(0);
            });
          };
          file.onerror = fail;
          inside.before(file);
        })
      : Promise.resolve());
  const known = new Map<string, Promise<Document>>();
  const fetched = (url: string): Promise<Document> => {
    const have = known.get(url);
    if (have) return have;
    const doc = fetch(url).then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      return new DOMParser().parseFromString(await r.text(), 'text/html');
    });
    known.set(url, doc);
    doc.catch(() => known.delete(url));
    return doc;
  };
  const ahead = (): void => {
    fetched(link.href).catch(() => undefined);
    void document.fonts.load('700 17px Anybody', 'Ж').catch(() => []);
    outside().catch(() => undefined);
  };
  for (const n of ['pointerenter', 'focus', 'touchstart'])
    link.addEventListener(n, ahead, { once: true, passive: true });
  setTimeout(ahead, 4000);

  let here = location.pathname;
  let busy = false;
  let again = false;
  const turn = async (url: string, push: boolean): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      const [doc] = await Promise.all([fetched(url), outside()]);
      // an owner reads about their own copy in the other language too
      claim(doc, doc.documentElement.lang === 'ru' ? ru : en);
      if (push) history.pushState(null, '', url + location.hash);
      here = location.pathname;
      await swap(doc, url, director);
    } catch {
      location.href = url;
    } finally {
      busy = false;
    }
    if (again) {
      again = false;
      void turn(link.href, true);
      return;
    }
    // back was pressed while the plates were still moving
    if (here !== location.pathname) void turn(location.href.replace(/#.*/, ''), false);
  };
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    // pressed while the words are still changing: they finish and go back
    if (busy) again = !again;
    else void turn(link.href, true);
  });
  addEventListener('popstate', () => {
    if (location.pathname !== here) void turn(location.href.replace(/#.*/, ''), false);
  });
}

async function swap(doc: Document, url: string, director: Director): Promise<void> {
  const words: Change[] = [];
  const names: (() => void)[] = [];
  compare(document.body, doc.body, url, words, names);
  const lit = calm.matches ? [] : words.filter((w) => seen(w.node.parentElement));
  // the elements, not the nodes: a reading that changes meanwhile gets a new node
  const turned: HTMLElement[] = [];
  const root = document.documentElement;
  for (const { node, text } of lit) {
    const el = node.parentElement;
    if (!el) continue;
    // printed twice already: only its red plate changes now
    if (el.matches('.two')) el.dataset.t = text;
    else if (el.childNodes.length === 1) {
      el.dataset.n = text;
      el.classList.add('turning');
      turned.push(el);
    }
  }
  touch('plug');
  if (lit.length) {
    root.classList.add('retune');
    slip(director);
    await wait(HALF);
  }
  for (const w of words) w.node.data = w.text;
  for (const n of names) n();
  heading(doc, url);
  speak(doc.documentElement.lang);
  root.lang = doc.documentElement.lang;
  root.classList.add('retuned');
  document.dispatchEvent(new Event('tongue'));
  d1.changed();
  const say = $('.say-lang');
  if (say) say.textContent = t.now;
  if (lit.length) await wait(WHOLE - HALF);
  root.classList.remove('retune', 'retuned');
  for (const el of turned) {
    el.classList.remove('turning');
    el.removeAttribute('data-n');
  }
  director.measure();
}

/** Both pages come from one template, so they are walked side by side. */
function compare(
  a: Element,
  b: Element,
  url: string,
  words: Change[],
  names: (() => void)[],
): void {
  for (const { name, value } of b.attributes) {
    if (OWN.test(name)) continue;
    // addresses are written relative to the page they came from
    const place = name === 'srcset' || (name === 'href' && !value.startsWith('#'));
    const v = place ? new URL(value, url).href : value;
    if (a.getAttribute(name) !== v)
      names.push(() => {
        a.setAttribute(name, v);
      });
  }
  if (a.matches('svg,script,output') || a.childNodes.length !== b.childNodes.length) return;
  a.childNodes.forEach((x, i) => {
    const y = b.childNodes[i];
    if (x instanceof Element && y instanceof Element) compare(x, y, url, words, names);
    else if (x instanceof Text && y?.nodeType === Node.TEXT_NODE) {
      const text = y.textContent ?? '';
      if (x.data !== text && text.trim()) words.push({ node: x, text });
    }
  });
}

function heading(doc: Document, url: string): void {
  document.title = doc.title;
  for (const s of [
    'meta[name=description]',
    'meta[property="og:title"]',
    'meta[property="og:description"]',
  ])
    $(s)?.setAttribute('content', $(s, doc)?.getAttribute('content') ?? '');
  for (const s of ['link[hreflang=en]', 'link[hreflang=ru]']) {
    const to = $(s, doc)?.getAttribute('href');
    if (to) $(s)?.setAttribute('href', new URL(to, url).href);
  }
}

function seen(el: Element | null): boolean {
  if (!el?.checkVisibility()) return false;
  const b = el.getBoundingClientRect();
  return b.bottom > 0 && b.top < innerHeight && b.width > 0;
}

/** The whole picture goes out of register and comes back with the words. */
function slip(director: Director): void {
  let time = 0;
  loop.add((dt) => {
    if (time >= WHOLE) return false;
    time = Math.min(WHOLE, time + dt * 1000);
    const k = time / WHOLE;
    director.red.x = 0.022 * Math.sin(Math.PI * k) * (1 - k * 0.4);
    if (time >= WHOLE) director.red.x = 0;
    director.stir();
    return time < WHOLE;
  });
}

const wait = (ms: number): Promise<void> =>
  new Promise((done) => {
    setTimeout(done, ms);
  });

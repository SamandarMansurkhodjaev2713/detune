import type { Copy } from '../content/en';
import { home } from './home';
import { bar, type Ctx, desk, head, type Page, PATHS, two, orderButton } from './parts';
import { lost, order, sound, specs } from './rest';

const BODY: Record<Page, (c: Ctx) => string> = { home, sound, specs, order, lost };

export const fileOf = (page: Page, t: Copy): string => {
  const p = PATHS[page];
  return `${t.lang === 'ru' ? 'ru/' : ''}${p.endsWith('.html') ? p : `${p}index.html`}`;
};

export function render(page: Page, t: Copy): string {
  const depth = fileOf(page, t).split('/').length - 1;
  const root = '../'.repeat(depth);
  const c: Ctx = { t, page, root, base: root + (t.lang === 'ru' ? 'ru/' : '') };
  // an address nobody planned can be any number of folders deep, so the 404 page finds its root itself
  const fix =
    page === 'lost' && t.lang === 'en'
      ? `<script>(function(l){if(/\\/404\\.html$/.test(l.pathname))return;var b=/\\.github\\.io$/.test(l.hostname)?'/'+l.pathname.split('/')[1]+'/':'/';if(l.pathname.indexOf(b+'ru/')===0)l.replace(b+'ru/404.html');else document.write('<base href="'+b+'">')})(location)</script>`
      : '';
  return `<!doctype html><html lang="${t.lang}" data-root="${root}"><head>${fix}${head(c)}</head><body class="p-${page}"><canvas id="stage" aria-hidden="true"></canvas>${bar(c)}${BODY[page](c)}${page === 'home' || page === 'sound' ? desk(c) : ''}${page === 'home' ? `<div class="ways" hidden>${orderButton(c)}<button class="btn out" type="button">${two(t.zero.out)}</button></div>` : ''}<i class="echo" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24"><path fill="#ff3b1f" stroke="#f7f7f6" stroke-width="3" paint-order="stroke" stroke-linejoin="round" d="M3 1l17 12-8 .8L16 22l-3.4 1.4L9 15.500l-6 5z"/></svg></i></body></html>`;
}

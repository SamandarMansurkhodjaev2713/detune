import type { Copy } from '../content/en';
import { KNOBS } from '../state/params';

export const PAGES = ['home', 'sound', 'specs', 'order', 'lost'] as const;
export type Page = (typeof PAGES)[number];
export const PATHS: Record<Page, string> = {
  home: '',
  sound: 'sound/',
  specs: 'specs/',
  order: 'order/',
  lost: '404.html',
};
export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Everything important is printed twice; the second plate is decoration and stays out of the text. */
export const two = (text: string, tag = 'span', cls = '', attrs = ''): string =>
  `<${tag} class="two ${cls}" data-t="${esc(text)}" ${attrs}>${esc(text)}</${tag}>`;

export interface Ctx {
  t: Copy;
  page: Page;
  /** Way back to the site root from this file. */
  root: string;
  /** Way to this language's root. */
  base: string;
}
export const link = (c: Ctx, to: Page): string => c.base + PATHS[to] || './';

export const orderButton = (c: Ctx): string =>
  `<a class="btn go" href="${link(c, 'order')}">${two(c.t.preorder, 'span', '', 'data-own="go"')}</a>`;

export const still = (c: Ctx, name: string, alt: string): string =>
  `<img class="still still-${name}" src="${c.root}stills/${name}.webp" alt="${esc(alt)}" width="1440" height="900" loading="lazy" decoding="async">`;

/** Messengers fetch the picture of a link by itself, so it has a whole address. */
const LIVE = 'https://samandarmansurkhodjaev2713.github.io/detune/';

export function head(c: Ctx): string {
  const { t, page, root } = c;
  const en = root + PATHS[page];
  const ru = `${root}ru/${page === 'lost' ? '404.html' : PATHS[page]}`;
  return `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<script>(function(){var d=document.documentElement;d.className='js';${page === 'home' ? "try{if(!sessionStorage.getItem('d1-intro')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)d.className='js tuning'}catch(e){}" : ''}try{if(/"no"/.test(localStorage.getItem('d1-placed')||''))d.className+=' placed'}catch(e){}addEventListener('pagereveal',function(e){var v=e.viewTransition;if(v){v.ready.catch(function(){});window.landed=v.finished}})})()</script>
<title>${esc(t.titles[page])}</title><meta name="description" content="${esc(t.description)}">
<meta property="og:title" content="${esc(t.titles[page])}"><meta property="og:description" content="${esc(t.description)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Detune"><meta property="og:locale" content="${t.lang === 'ru' ? 'ru_RU' : 'en_US'}">
<meta property="og:image" content="${LIVE}cover.jpg"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(t.titles.home)}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f7f7f6"><meta name="color-scheme" content="light">
<link rel="icon" href="${root}icon.svg" type="image/svg+xml">
${page === 'lost' ? '<meta name="robots" content="noindex">' : `<link rel="alternate" vite-ignore hreflang="en" href="${en || './'}"><link rel="alternate" vite-ignore hreflang="ru" href="${ru}">`}
<link rel="preload" href="${root}fonts/anybody.woff2" as="font" type="font/woff2" crossorigin>
${t.lang === 'ru' ? `<link rel="preload" href="${root}fonts/flex-c.woff2" as="font" type="font/woff2" crossorigin>` : ''}
${['key-white', 'key-red'].map((k) => `<link rel="preload" href="${root}keys/${k}.webp" as="image">`).join('')}
<script type="speculationrules">{"prefetch":[{"where":{"selector_matches":"a[href]:not([data-lang])"},"eagerness":"moderate"}]}</script><link rel="stylesheet" href="/src/styles/main.css"><script type="module" src="/src/main.ts"></script>`;
}

/** Two of them pass each other in the switch of the sound: four periods, one is always out of sight. */
const WAVE = `<svg viewBox="0 0 64 24" width="64" height="24"><path fill="none" stroke-width="2.4" d="M0 12${'q4-13 8 0t8 0'.repeat(4)}"/></svg>`;

export function bar(c: Ctx): string {
  const { t, page, root } = c;
  const twin =
    t.lang === 'en'
      ? `${root}ru/${page === 'lost' ? '404.html' : PATHS[page]}`
      : root + PATHS[page] || './';
  return `${page === 'lost' ? '' : `<a class="skip" href="#main">${t.skip}</a>`}
<header class="bar"><a class="mark" href="${link(c, 'home')}" aria-label="${t.home}">${two('D–1')}</a>
${page === 'order' ? '' : `<a class="btn go" href="${link(c, 'order')}">${two(c.t.preorder, 'span', 'wide-only', 'data-own="go"')}${two(c.t.preorderShort, 'span', 'tall-only', 'data-own="short"')}</a>`}
<button class="cell sound-key" data-sound type="button" aria-pressed="false" aria-label="${t.audio}"><i class="waves" aria-hidden="true">${WAVE}${WAVE}</i><span>${t.audio}</span></button>
<a class="cell tongue" data-lang href="${twin}" hreflang="${t.lang === 'en' ? 'ru' : 'en'}" lang="${t.lang === 'en' ? 'ru' : 'en'}" aria-label="${t.otherShort}, ${t.other}">${t.otherShort}</a>
<button class="cell menu-open" data-menu type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="menu" aria-label="${t.menu}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><g fill="none" stroke-width="1.8"><g class="reg-b" stroke="#ff3b1f"><circle cx="12" cy="12" r="6"/><path d="M12 1v22M1 12h22"/></g><g stroke="#131314"><circle cx="12" cy="12" r="6"/><path d="M12 1v22M1 12h22"/></g></g></svg><span>${t.menu}</span></button></header>
<dialog id="menu" class="menu" aria-label="${t.menu}"><nav>${(
    ['home', 'sound', 'specs', 'order'] as const
  )
    .map(
      (p) =>
        `<a href="${link(c, p)}"${p === page ? ' aria-current="page"' : ''}>${two(t.nav[p], 'span', '', p === 'order' ? 'data-own="nav"' : '')}</a>`,
    )
    .join(
      '',
    )}</nav><button class="cell menu-shut" type="button">${two(t.close)}</button></dialog><p class="vh say-lang" role="status"></p>`;
}

export const desk = (c: Ctx): string => {
  const d = c.t.desk;
  return `<aside class="desk" aria-label="${d.label}"><button class="btn hold" type="button">${two(d.hold, 'span', 'wide-only')}${two(d.holdShort, 'span', 'tall-only')}</button>
<button class="btn run" type="button" aria-pressed="false" data-run="${d.run}" data-stop="${d.stop}">${two(d.run)}</button>
<p class="read"><b class="r-c">${d.cents(7)}</b><span class="r-b"></span></p>
<label class="pull"><span class="vh">${c.t.play.knobs.detune}</span><input id="detune" type="range" min="0" max="50" step="1" value="7"></label></aside>`;
};

export const foot = (c: Ctx): string =>
  `<footer class="foot"><p>${c.t.foot.spec}<br>${c.t.foot.note}</p><nav aria-label="${c.t.menu}, 2">${(
    ['home', 'sound', 'specs', 'order'] as const
  )
    .map(
      (p) => `<a href="${link(c, p)}"${p === 'order' ? ' data-own="nav"' : ''}>${c.t.nav[p]}</a>`,
    )
    .join('')}</nav></footer>`;

/** Every control of the front panel. Over the model they are transparent; without it they are the panel. */
export const panel = (c: Ctx): string => {
  const t = c.t;
  const k = t.play.knobs;
  return `<div class="panel" role="group" aria-label="${t.play.panel}">
<div class="knobs">${KNOBS.map((id) => `<div class="ctl" role="slider" tabindex="0" data-ctl="${id}" aria-label="${esc(k[id])}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><span>${k[id]}</span><output></output></div>`).join('')}</div>
<div class="keys" role="group" aria-label="${t.play.steps}">${Array.from({ length: 16 }, (_, i) => `<button type="button" data-step="${i}" aria-pressed="false" aria-label="${t.play.step(i + 1)}">${i + 1}</button>`).join('')}</div></div>`;
};

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { en } from './src/content/en';
import { ru } from './src/content/ru';
import { PAGES } from './src/pages/parts';
import { fileOf, render } from './src/pages/render';

const here = import.meta.dirname;
const files = new Map(
  PAGES.flatMap((page) =>
    [en, ru].map((t) => [resolve(here, fileOf(page, t)), { page, t }] as const),
  ),
);
const asked = (url = '/'): string => (url.split('?')[0] ?? '/').replace(/\/$/, '/index.html');

/** Every page is a real HTML file with its whole text inside. The files exist only in the build. */
const pages = (): Plugin => ({
  name: 'pages',
  enforce: 'pre',
  resolveId: (id) => (files.has(resolve(here, id)) ? resolve(here, id) : null),
  load(id) {
    const f = files.get(id);
    return f ? render(f.page, f.t) : null;
  },
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const f = files.get(join(here, asked(req.originalUrl)));
      if (!f) next();
      else {
        res.setHeader('Content-Type', 'text/html');
        void server
          .transformIndexHtml(req.originalUrl ?? '/', render(f.page, f.t))
          .then((h) => res.end(h));
      }
    });
  },
  // answers the way static hosting does: an unknown address gets 404.html
  configurePreviewServer(server) {
    return () => {
      server.middlewares.use((req, res) => {
        const out = join(here, server.config.build.outDir);
        const file = join(out, asked(req.originalUrl));
        const ok = file.endsWith('.html') && existsSync(file);
        res.statusCode = ok ? 200 : 404;
        res.setHeader('Content-Type', 'text/html');
        res.end(readFileSync(ok ? file : join(out, '404.html')));
      });
    };
  },
});

/** The styles go inside the page: the first picture does not wait for one more answer of the server. */
const inside = (): Plugin => ({
  name: 'inside',
  apply: 'build',
  enforce: 'post',
  generateBundle(_, bundle) {
    for (const f of Object.values(bundle)) {
      if (f.type !== 'asset' || !f.fileName.endsWith('.html')) continue;
      f.source = String(f.source).replace(
        /<link rel="stylesheet"[^>]* href="([^"]*)(assets\/[^"]+\.css)">/,
        (_line, root: string, name: string) => {
          const css = bundle[name];
          if (css?.type !== 'asset') throw new Error(`${name} is not in the bundle`);
          const text = String(css.source)
            // a cap of a slider is asked for again whenever its look changes, so the three small pictures are inside
            .replace(
              /url\((["']?)[^()"']*\/(keys\/fader-\w+\.webp)\1\)/g,
              (_url, _q, file: string) => {
                const data = readFileSync(resolve(here, 'public', file)).toString('base64');
                return `url(data:image/webp;base64,${data})`;
              },
            )
            .replace(/url\((["']?)\.\.\//g, `url($1${root}`);
          return `<style data-from="${root}${name}">${text.trim()}</style>`;
        },
      );
    }
  },
});

export default defineConfig({
  base: './',
  appType: 'mpa',
  plugins: [pages(), inside()],
  server: { port: 5102, strictPort: true },
  preview: { port: 5202, strictPort: true },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: Object.fromEntries(
        [...files.keys()].map((f) => [f.slice(here.length + 1).replace(/\W+/g, '-'), f]),
      ),
    },
  },
});

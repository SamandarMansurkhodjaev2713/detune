// The front panel print and the packing of everything the page loads.
//   node art/print.mjs     reads .work/raw.glb and .work/ao-*.pgm made by d1_real.py
//   node art/print.mjs ao  packs the occlusion maps only
//   node art/pack.mjs      packs the model only
// Ink is stored by plate, not by colour: red channel is the black plate, green is the red plate.
// Two channels take half the video memory and the site can still ink the panel as it likes.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const { K, S } = JSON.parse(readFileSync(new URL('d1.json', import.meta.url), 'utf8'));
const font = readFileSync('public/fonts/anybody.woff2').toString('base64');
const SPAN = { WAVE: 100, OCTAVE: 180 };
const COUNT = { WAVE: 3, OCTAVE: 5, DETUNE: 51 };
const line = (cx, cy, r, len, deg, w) => {
  const a = ((deg - 90) * Math.PI) / 180;
  const p = (q) => `${cx + q * Math.cos(a)} ${cy + q * Math.sin(a)}`;
  return `<path d="M${p(r)}L${p(r + len)}" stroke-width="${w}"/>`;
};
const at = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const GLYPH = ['M-1.6 .8L0-.9L1.6 .8', 'M-1.6 .9L1.4-.9V.9', 'M-1.6 .9V-.9H.1V.9H1.6'];
let ticks = '';
let words = '';
for (const q of K) {
  const big = q.r > 20;
  const n = COUNT[q.n] ?? 11;
  const span = SPAN[q.n] ?? 270;
  for (let i = 0; i < n; i++) {
    const deg = -span / 2 + (span * i) / (n - 1);
    const long = big ? (i % 10 === 0 ? 4.4 : i % 5 === 0 ? 3.2 : 1.8) : 1.7;
    ticks += line(q.x, q.y, q.r + (big ? 2.6 : 2), long, deg, big && i % 10 === 0 ? 0.55 : 0.32);
    const [x, y] = at(q.x, q.y, q.r + (big ? 11 : 6.2), deg);
    if (q.n === 'WAVE')
      ticks += `<path d="${GLYPH[i]}" transform="translate(${x} ${y})" stroke-width=".42"/>`;
    if (q.n === 'OCTAVE')
      words += `<text x="${x}" y="${y + 1.1}" font-size="3.3">${['−2', '−1', '0', '1', '2'][i]}</text>`;
    if (big && i % 10 === 0)
      words += `<text x="${x}" y="${y + 1.7}" font-size="5.2" font-weight="650">${i}</text>`;
  }
  const y = q.y + (big ? 49 : 17.2);
  words += big
    ? `<text x="${q.x}" y="${y}" font-size="6" font-weight="800" style="font-stretch:140%">DETUNE</text>`
    : `<text x="${q.x}" y="${y + 0.6}" font-size="4.3" font-weight="600">${q.n[0] + q.n.slice(1).toLowerCase()}</text>`;
}
const steps = S.map(
  (k, i) => `<text x="${k.x}" y="${k.y + 13.2}" font-size="3.9" font-weight="600">${i + 1}</text>`,
).join('');
const head = (x, y, t) =>
  `<text x="${x}" y="${y}" font-size="5.8" font-weight="800" text-anchor="start" style="font-stretch:130%">${t}</text>`;
const rules = '<path d="M16 21.5H101M200 21.5H322M16 73.5H101M200 73.5H322M16 131H322" stroke-width=".55"/>';
const logo = (dx) =>
  `<text x="${150 + dx}" y="${15.4 + dx * 0.2}" font-size="13" font-weight="900" style="font-stretch:150%">D–1</text>`;
const plate = (fill, inner) => `<g fill="${fill}" stroke="none" text-anchor="middle">${inner}</g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="2115" viewBox="2 1.25 336 173.5" style="font-family:P;isolation:isolate">
<g stroke="#f00" fill="none" stroke-linecap="butt">${ticks}${rules}</g>
${plate('#f00', words + steps + logo(0) + head(16, 18.4, 'Voice A') + head(200, 18.4, 'Filter') + head(200, 70.4, 'Envelope') + head(16, 128, 'Sequence'))}
<g style="mix-blend-mode:screen">${plate('#0f0', logo(1.5) + head(16, 70.4, 'Voice B'))}</g></svg>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 4096, height: 2115 } });
await page.setContent(
  `<style>@font-face{font-family:P;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:50% 150%}body{margin:0;background:#000}</style>${svg}`,
);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
const png = (await page.screenshot({ type: 'png' })).toString('base64');
const webp = (src, w, h, quality) =>
  page.evaluate(
    async ([src, w, h, quality]) => {
      const i = new Image();
      i.src = src;
      await i.decode();
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(i, 0, 0, w, h);
      const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
      let s = '';
      for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode(...b.subarray(k, k + 8192));
      return btoa(s);
    },
    [src, w, h, quality],
  );
const save = (name, b64) => {
  writeFileSync(`public/models/${name}`, Buffer.from(b64, 'base64'));
  console.log(name, Math.round((b64.length * 0.75) / 1024), 'KB');
};
const onlyAo = process.argv[2] === 'ao';
if (!onlyAo) {
  save('print.webp', await webp(`data:image/png;base64,${png}`, 4096, 2115, 1));
  save('print-s.webp', await webp(`data:image/png;base64,${png}`, 2048, 1058, 1));
}
// The bake is a third of a millimetre a pixel, and the last half millimetre is what makes a knob stand on the
// panel and not over it. So the line of contact is worked out from the drawing and laid over the bake twice as fine.
const touch = (d) => (d <= 0 ? 0.3 : 1 - 0.52 * Math.exp(-d / 0.5) - 0.16 * Math.exp(-d / 2.4));
const contact = (x, y) => {
  let v = 1;
  for (const k of K) v = Math.min(v, touch(Math.hypot(x - k.x, y - k.y) - k.r * (k.r > 20 ? 1 : 1.07)));
  for (const k of S) {
    const [a, b] = [Math.abs(x - k.x) - 6.2, Math.abs(y - k.y) - 6.2];
    v = Math.min(v, touch(Math.hypot(Math.max(a, 0), Math.max(b, 0)) - 1.15));
  }
  for (const a of [10, 330]) for (const b of [8, 168]) v = Math.min(v, touch(Math.hypot(x - a, y - b) - 3.6));
  return v;
};
for (const n of ['panel', 'floor', 'board']) {
  const f = readFileSync(`.work/ao-${n}.pgm`);
  const m = /^P5 (\d+) (\d+) 255\n/.exec(f.subarray(0, 32).toString('latin1'));
  const [w0, h0] = [Number(m[1]), Number(m[2])];
  const fine = n === 'panel' ? 2 : 1;
  const [w, h] = [w0 * fine, h0 * fine];
  const was = (x, y) => f[m[0].length + Math.min(h0 - 1, Math.max(0, y)) * w0 + Math.min(w0 - 1, Math.max(0, x))];
  const value = (x, y) => {
    if (fine === 1) return was(x, y);
    const [u, v] = [(x + 0.5) / 2 - 0.5, (y + 0.5) / 2 - 0.5];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j];
    const soft = (was(i, j) * (1 - s) + was(i + 1, j) * s) * (1 - t) + (was(i, j + 1) * (1 - s) + was(i + 1, j + 1) * s) * t;
    // the map covers 340 by 176 mm, the drawing starts in the same corner
    return Math.round(soft * contact(((x + 0.5) / w) * 340, ((y + 0.5) / h) * 176));
  };
  // a bitmap header is all it takes to make the grey map readable by an image element
  const row = (w * 3 + 3) & ~3;
  const bmp = Buffer.alloc(54 + row * h);
  bmp.write('BM');
  bmp.writeUInt32LE(bmp.length, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(w, 18);
  bmp.writeInt32LE(-h, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) bmp.fill(value(x, y), 54 + y * row + x * 3, 57 + y * row + x * 3);
  save(`ao-${n}.webp`, await webp(`data:image/bmp;base64,${bmp.toString('base64')}`, w, h, 0.9));
}
await browser.close();
if (!onlyAo) await import('./pack.mjs');

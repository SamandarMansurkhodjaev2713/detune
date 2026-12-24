/* global document, innerHeight, scrollTo, sessionStorage, Image */
// The first screen before the scene has loaded: the instrument from straight above, one picture for each plate.
//   npm run build && npx vite preview --port 5202     in one terminal
//   node scripts/poster.mjs                           in another
// The page lays them where the camera will show the model: see .photo in main.css and hero in gl/shots.ts.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const W = 2600;
const H = 1625;
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, locale: 'en-US' });
await page.addInitScript(() => sessionStorage.setItem('d1-intro', '1'));
await page.goto('http://127.0.0.1:5202/');
await page.waitForSelector('html.gl', { state: 'attached', timeout: 60_000 });
await page.addStyleTag({
  content: '.bar,.desk,main,main *,.echo{visibility:hidden!important}*{transition:none!important}',
});
await page.waitForTimeout(4000);
const top = (await page.screenshot({ type: 'png' })).toString('base64');
// the row of keys lies under the edge of the window, so the sheet is moved by a third of it; the camera goes along
const by = Math.round(H * 0.28);
await page.evaluate((y) => scrollTo({ top: innerHeight * 0.62 + y, behavior: 'instant' }), by);
await page.waitForTimeout(2500);
const low = (await page.screenshot({ type: 'png' })).toString('base64');

const files = await page.evaluate(
  async ({ top, low, W, H, by }) => {
    const load = async (d) => {
      const i = new Image();
      i.src = `data:image/png;base64,${d}`;
      await i.decode();
      return i;
    };
    const [a, b] = [await load(top), await load(low)];
    // pixels in a metre at the height of the panel, and where the middle of the panel is
    const paper = Math.min(H / 0.284, W / 0.4);
    const m = paper * 1.0465;
    const mid = { x: W / 2, y: H / 2 + 0.0784 * m };
    const all = document.createElement('canvas');
    [all.width, all.height] = [W, Math.round(mid.y + 0.13 * m)];
    const g = all.getContext('2d', { willReadFrequently: true });
    const seam = Math.round(mid.y + 0.046 * m);
    const shift = Math.round((by / paper) * m);
    g.drawImage(a, 0, 0);
    g.drawImage(b, 0, seam - shift, W, H - seam + shift, 0, seam, W, H - seam + shift);
    const out = {};
    const one = async (name, x0, x1, width, qualities) => {
      const [y0, y1] = [-0.1, 0.115];
      const [sx, sy, sw, sh] = [mid.x + x0 * m, mid.y + y0 * m, (x1 - x0) * m, (y1 - y0) * m];
      const height = Math.round((width * (y1 - y0)) / (x1 - x0));
      const c = document.createElement('canvas');
      [c.width, c.height] = [width, height];
      const q = c.getContext('2d', { willReadFrequently: true });
      q.imageSmoothingQuality = 'high';
      q.drawImage(all, sx, sy, sw, sh, 0, 0, width, height);
      const src = q.getImageData(0, 0, width, height).data;
      // the sheet of the page and the sheet of the scene are two different whites
      const sheet = [];
      for (let x = 0; x < width; x += 7) sheet.push(src[(4 + x) * 4 + width * 4 * 3]);
      const white = sheet.sort((p, r) => p - r)[Math.floor(sheet.length * 0.6)];
      for (const [k, ink] of ['black', 'red'].entries()) {
        const d = q.createImageData(width, height);
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            // both fade into the clean sheet at the border of the picture
            const edge = Math.min(x, width - 1 - x, height - 1 - y, y) / (width * 0.02);
            const f = Math.min(1, edge);
            const [r, gr, bl] = [src[i], src[i + 1], src[i + 2]];
            if (k === 0) {
              const v = Math.min(247, (r * 247) / white);
              d.data[i] = d.data[i + 1] = d.data[i + 2] = 247 + (v - 247) * f;
            } else {
              // what the other two channels lack against the red one; the darkest places say nothing about it
              const sure = Math.min(1, Math.max(0, (r - 5) / 46)) * f;
              d.data[i] = 255;
              d.data[i + 1] = 255 * (1 + (Math.min(1, gr / Math.max(r, 1)) - 1) * sure);
              d.data[i + 2] = 255 * (1 + (Math.min(1, bl / Math.max(r, 1)) - 1) * sure);
            }
            d.data[i + 3] = 255;
          }
        q.putImageData(d, 0, 0);
        const scale = k ? 0.6 : 1;
        const s = document.createElement('canvas');
        [s.width, s.height] = [Math.round(width * scale), Math.round(height * scale)];
        const t = s.getContext('2d');
        t.imageSmoothingQuality = 'high';
        t.drawImage(c, 0, 0, s.width, s.height);
        out[`${name}-${ink}.webp`] = s.toDataURL('image/webp', qualities[k]).split(',')[1];
        out[`${name}-${ink}.png`] = s.toDataURL('image/png').split(',')[1];
      }
    };
    await one('hero', -0.21, 0.21, 1680, [0.62, 0.6]);
    // an upright window is close to the big knob
    await one('hero-tall', -0.115, 0.075, 1040, [0.62, 0.6]);
    return out;
  },
  { top, low, W, H, by },
);
mkdirSync('public/stills', { recursive: true });
mkdirSync('.work/poster', { recursive: true });
for (const [name, data] of Object.entries(files)) {
  const b = Buffer.from(data, 'base64');
  writeFileSync(`${name.endsWith('.png') ? '.work/poster' : 'public/stills'}/${name}`, b);
  console.log(name, Math.round(b.length / 1024), 'KB');
}
await browser.close();

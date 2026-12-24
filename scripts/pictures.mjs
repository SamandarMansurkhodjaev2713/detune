/* global document, getComputedStyle, innerHeight, scrollTo, Image, Event, setTimeout */
// Pictures the site makes of itself: stills for browsers without WebGL, the cover and the frame sheets.
//   npm run build && npx vite preview --port 5202     in one terminal
//   node scripts/pictures.mjs                         in another
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const HOME = 'http://127.0.0.1:5202/';
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const paper = await browser.newPage();

const open = async (path, width, height) => {
  const phone = width < 700;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: phone ? 2 : 1,
    isMobile: phone,
    hasTouch: phone,
    locale: 'en-US',
  });
  const page = await context.newPage();
  await page.goto(HOME + path);
  // the model has arrived and the roller has passed
  await page.waitForSelector('html.gl', { state: 'attached', timeout: 60_000 });
  await page.waitForTimeout(3000);
  return page;
};
/** `y` is a part of the page: a section and how far through it, or a number of windows. */
const at = async (page, y) => {
  await page.evaluate((v) => {
    const [name, part] = String(v).split(' ');
    const el = document.querySelector(`[data-shot='${name}']`);
    if (!el || !part) return scrollTo({ top: Number(v) * innerHeight, behavior: 'instant' });
    const s = getComputedStyle(el);
    const early = Math.min(0, parseFloat(s.marginTop));
    const late = Math.min(0, parseFloat(s.marginBottom));
    const way = el.offsetHeight + early + late - innerHeight;
    scrollTo({ top: el.offsetTop - early + way * Number(part), behavior: 'instant' });
  }, y);
  await page.waitForTimeout(1500);
  return page.screenshot({ type: 'png' });
};
/** The moment at zero: `after` seconds from the last step of the knob. */
const tuned = async (page, after) => {
  await at(page, 0);
  await page.evaluate(async () => {
    const knob = document.querySelector('#detune');
    for (let v = 6; v >= 0; v--) {
      knob.value = v;
      knob.dispatchEvent(new Event('input'));
      await new Promise((r) => setTimeout(r, 110));
    }
  });
  await page.waitForTimeout(after * 1000);
  const shot = await page.screenshot({ type: 'png' });
  await page.waitForTimeout(5000);
  await page.evaluate(() => {
    const knob = document.querySelector('#detune');
    knob.value = 7;
    knob.dispatchEvent(new Event('input'));
  });
  await page.waitForTimeout(600);
  return shot;
};
/** One picture, or several side by side. */
const save = async (file, shots, columns, width, type) => {
  const url = await paper.evaluate(
    async ({ list, columns, width, type }) => {
      const all = await Promise.all(
        list.map(async (d) => {
          const i = new Image();
          i.src = `data:image/png;base64,${d}`;
          await i.decode();
          return i;
        }),
      );
      const first = all[0];
      const h = Math.round((width * first.height) / first.width);
      const gap = all.length > 1 ? 8 : 0;
      const c = document.createElement('canvas');
      c.width = columns * (width + gap) + gap;
      c.height = Math.ceil(all.length / columns) * (h + gap) + gap;
      const g = c.getContext('2d');
      g.fillStyle = '#8a8a8a';
      g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = 'high';
      all.forEach((i, n) => {
        const x = gap + (n % columns) * (width + gap);
        g.drawImage(i, x, gap + Math.floor(n / columns) * (h + gap), width, h);
      });
      return c.toDataURL(`image/${type}`, 0.84);
    },
    { list: shots.map((s) => s.toString('base64')), columns, width, type },
  );
  const data = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(file, data);
  console.log(file, Math.round(data.length / 1024), 'KB');
};

mkdirSync('public/stills', { recursive: true });
mkdirSync('docs/media', { recursive: true });

const home = await open('', 1440, 900);
const frames = [];
for (const y of [
  0,
  'play 0.1',
  'filter 0.5',
  'envelope 0',
  'sequence 0.4',
  'apart 0.6',
  'back 0.5',
  'zero 0',
])
  frames.push(await at(home, y));
frames.push(await tuned(home, 2.9));
await save('docs/media/cover.jpg', [frames[0]], 1, 1440, 'jpeg');
const bare = '.bar,.desk,main,main *,.echo{visibility:hidden!important}';
await home.addStyleTag({ content: bare });
await save('public/stills/play.webp', [await at(home, 'play 0.1')], 1, 1440, 'webp');
await save('public/stills/apart.webp', [await at(home, 'apart 0.6')], 1, 1440, 'webp');
await save('public/stills/back.webp', [await at(home, 'back 0.5')], 1, 1440, 'webp');

for (const path of ['sound/', 'order/', 'nowhere']) {
  const page = await open(path, 1440, 900);
  frames.push(await at(page, 0));
  if (path !== 'order/') continue;
  await page.addStyleTag({ content: bare });
  await save('public/stills/order.webp', [await at(page, 0)], 1, 1440, 'webp');
}
await save('docs/media/desktop.jpg', frames, 3, 640, 'jpeg');

const phone = await open('', 390, 844);
const small = [];
for (const y of [0, 'play 0.1', 'filter 0.5', 'sequence 0.5', 'apart 0.6', 'back 0.5', 'zero 0'])
  small.push(await at(phone, y));
small.splice(1, 0, await tuned(phone, 2.9));
await save('docs/media/phone.jpg', small, 8, 300, 'jpeg');
await browser.close();

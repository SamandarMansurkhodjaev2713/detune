/* global document, sessionStorage */
// The picture messengers show beside a link: the first screen without its small print.
//   npm run build && npx vite preview --port 5202     in one terminal
//   node scripts/cover.mjs                            in another
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const [W, H] = [1200, 630];
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: 2,
  locale: 'en-US',
});
await page.addInitScript(() => sessionStorage.setItem('d1-intro', '1'));
await page.goto('http://127.0.0.1:5202/');
await page.waitForSelector('html.gl', { state: 'attached', timeout: 60_000 });
await page.addStyleTag({
  content: '.bar,.desk,.under,.aim,.panel,.hunt{visibility:hidden!important}',
});
await page.waitForTimeout(4000);
const shot = (await page.screenshot({ type: 'png' })).toString('base64');
const jpg = await page.evaluate(
  async ({ shot, W, H }) => {
    const i = document.createElement('img');
    i.src = `data:image/png;base64,${shot}`;
    await i.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [W, H];
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(i, 0, 0, W, H);
    return c.toDataURL('image/jpeg', 0.86).split(',')[1];
  },
  { shot, W, H },
);
const file = Buffer.from(jpg, 'base64');
writeFileSync('public/cover.jpg', file);
console.log(`cover.jpg ${Math.round(file.length / 1024)} KB`);
await browser.close();

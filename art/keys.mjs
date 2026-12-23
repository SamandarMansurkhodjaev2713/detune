// Writes the pictures of keys and slider caps for the page.
//   npx vite            in one terminal
//   node art/keys.mjs   in another
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log(e.message));
page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await page.goto('http://localhost:5102/specs/');
const draw = () => page.evaluate(async () => (await import('/art/keys.ts')).pictures);
// the dev server reloads the page once, when it meets a module for the first time
const pictures = await draw().catch(async () => {
  await page.waitForTimeout(1500);
  return draw();
});
mkdirSync('public/keys', { recursive: true });
for (const [name, url] of Object.entries(pictures)) {
  const data = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(`public/keys/${name}.webp`, data);
  console.log(name, data.length);
}
await browser.close();

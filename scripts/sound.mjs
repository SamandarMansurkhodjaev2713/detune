// Bundles the sound engine, renders it offline in Chromium and prints the numbers.
import { chromium } from '@playwright/test';
import { rolldown } from 'rolldown';

const bundle = await rolldown({ input: 'src/audio/measure.ts' });
const { output } = await bundle.generate({ format: 'iife', name: 'Sound' });
const browser = await chromium.launch();
const page = await browser.newPage();
await page.addScriptTag({ content: output[0].code });
const r = await page.evaluate(async () => ({
  all: await Sound.all(),
  around: await Sound.around(),
  beats: [await Sound.beatRate(7), await Sound.beatRate(20)],
  slope: await Sound.slope(),
}));
await browser.close();
const target = -26;
console.log(
  'name                          peak   loud     dc       click   rest   trim to',
  target,
);
for (const q of [...r.all, ...r.around])
  console.log(
    q.name.padEnd(28),
    q.peak.toFixed(3).padStart(6),
    q.loud.toFixed(1).padStart(6),
    q.dc.toExponential(1).padStart(9),
    q.click.toFixed(1).padStart(6),
    q.rest.toFixed(0).padStart(6),
    (10 ** ((target - q.loud) / 20)).toFixed(2).padStart(7),
  );
console.log(
  'beats at 7 and 20 cents, A 440:',
  r.beats.map((b) => b.toFixed(2)).join(', '),
  '(expected 1.78, 5.11)',
);
console.log('filter slope, dB per octave:', r.slope.toFixed(1));

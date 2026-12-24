import { expect, test } from '@playwright/test';
import { rolldown } from 'rolldown';
import type * as Measure from '../src/audio/measure';

/** The engine the page plays, rendered offline and read as numbers. */
test('level, clicks, beat rate and filter slope', async ({ page }, info) => {
  test.skip(info.project.name !== 'chromium', 'one renderer is enough for arithmetic');
  test.setTimeout(120_000);
  const bundle = await rolldown({ input: 'src/audio/measure.ts' });
  const { output } = await bundle.generate({ format: 'iife', name: 'Sound' });
  await page.addScriptTag({ content: output[0].code });
  const r = await page.evaluate(async () => {
    const s = (window as unknown as { Sound: typeof Measure }).Sound;
    return {
      all: await s.all(),
      around: await s.around(),
      seven: await s.beatRate(7),
      twenty: await s.beatRate(20),
      slope: await s.slope(),
    };
  });
  expect(r.seven).toBeCloseTo(1.78, 1);
  expect(r.twenty).toBeCloseTo(5.11, 1);
  expect(r.slope).toBeGreaterThan(22);
  // −9 dB is the ceiling of the page, whatever sounds together
  for (const q of r.around) expect(q.peak, q.name).toBeLessThan(0.355);
  for (const q of r.all) {
    expect(q.peak, q.name).toBeLessThan(0.355);
    expect(q.dc, q.name).toBeLessThan(0.001);
    expect(q.click, q.name).toBeLessThan(3);
    expect(q.rest, q.name).toBeLessThan(-90);
  }
  const loud = r.all.slice(0, 12).map((q) => q.loud);
  expect(Math.max(...loud) - Math.min(...loud)).toBeLessThan(1.5);
});

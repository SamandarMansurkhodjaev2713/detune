import AxeBuilder from '@axe-core/playwright';
import { type BrowserContext, expect, type Page, test } from '@playwright/test';

const SIZES = [
  [1920, 1080],
  [1440, 900],
  [1280, 720],
  [1200, 550],
  [768, 1024],
  [390, 844],
  [360, 740],
  [320, 640],
] as const;

/** Collects everything the console calls an error. */
const listen = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};
const ready = async (page: Page): Promise<void> => {
  await page.waitForFunction(() => document.documentElement.matches('.gl,.nogl'));
  await page.waitForFunction(() => !document.documentElement.matches('.tuning'));
};
const noStorage = (context: BrowserContext): Promise<unknown> =>
  context.addInitScript(() => {
    for (const k of ['localStorage', 'sessionStorage'])
      Object.defineProperty(window, k, {
        get() {
          throw new DOMException('denied', 'SecurityError');
        },
      });
  });
/**
 * Cameras, sheets and words work as always, only the picture is not drawn. For tests that never look at it:
 * the machine that runs them has no graphics card, and there a picture takes a second.
 */
const light = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    gl.drawElements = gl.drawArrays = gl.drawElementsInstanced = gl.drawArraysInstanced = () => {};
  });
const wide = (page: Page): boolean => (page.viewportSize()?.width ?? 0) > 800;

test('the red knob retunes the page and sounds while it is held', async ({ page }) => {
  const errors = listen(page);
  await page.goto('./');
  await ready(page);
  const knob = page.locator('.panel [data-ctl=detune]');
  await expect(knob).toHaveAttribute('aria-valuetext', '7 cents');
  if (wide(page)) {
    // silent until it is asked to sound
    await expect(page.locator('[data-sound]')).toHaveAttribute('aria-pressed', 'false');
    await page.locator('[data-sound]').click();
    const b = await knob.boundingBox();
    if (!b) throw new Error('the knob is not on screen');
    const x = b.x + b.width / 2;
    await page.mouse.move(x - b.width * 0.3, b.y + b.height * 0.25);
    await page.mouse.down();
    await expect(page.locator('.hold')).toHaveAttribute('data-on', '');
    await page.mouse.move(x, b.y + b.height * 0.12, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.hold')).not.toHaveAttribute('data-on', '');
    await expect(knob).not.toHaveAttribute('aria-valuetext', '7 cents');
  }
  await knob.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.r-c')).toHaveText('0 cents');
  await expect(page.locator('.r-b')).toHaveText('No beats');
  expect(errors).toEqual([]);
});

test('at zero the page becomes one word, waits and gives everything back', async ({ page }) => {
  await page.goto('./');
  await ready(page);
  const knob = page.locator('.panel [data-ctl=detune]');
  await knob.focus();
  await page.keyboard.press('Home');
  await expect(page.locator('.tuned')).toHaveCount(1);
  // any key brings the page back at once
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await expect(page.locator('.tuned')).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator('.z-done')).toHaveText(/One|one/);
  await expect(knob).toHaveAttribute('aria-valuetext', '0 cents');
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
});

test('the end of the page brings the voices to zero by itself, and leaving gives them back', async ({
  page,
}) => {
  await page.goto('./');
  await page.waitForFunction(() => document.documentElement.matches('.gl:not(.tuning)'));
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  await expect(page.locator('.tuned')).toHaveCount(1);
  await expect(page.locator('.tuned')).toHaveCount(0, { timeout: 12_000 });
  await expect(page.locator('.r-c')).toContainText('0');
  await expect(page.locator('.z-done')).not.toBeEmpty();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect(page.locator('.r-c')).toContainText('7');
  // the first screen takes the same knob: it goes up under the scroll and comes home, not to zero
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo({ top: innerHeight * 0.55, behavior: 'instant' }));
  await expect(page.locator('.r-c')).toContainText('28');
  await page.evaluate(() => scrollTo({ top: innerHeight * 2.2, behavior: 'instant' }));
  await expect(page.locator('.r-c')).toHaveText(/^7/);
  await expect(page.locator('.tuned')).toHaveCount(0);
});

test('zero does not hold the page: a wheel that goes back ends the moment at once', async ({
  page,
}) => {
  test.skip(!wide(page) || test.info().project.name !== 'chromium', 'needs a wheel');
  await light(page);
  await page.goto('./');
  await ready(page);
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  await expect(page.locator('.tuned')).toHaveCount(1);
  await page.waitForTimeout(900);
  const y = await page.evaluate(() => scrollY);
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, -400);
  await expect(page.locator('.tuned')).toHaveCount(0, { timeout: 2500 });
  // the page went exactly as far as the wheel, and the words are back
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(y - 400);
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
  // far from there the knob goes home by itself, and that starts nothing
  await page.evaluate(() => scrollTo({ top: innerHeight * 3, behavior: 'instant' }));
  await expect(page.locator('.r-c')).toContainText('7');
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(1500);
  await expect(page.locator('.tuned')).toHaveCount(0);
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
});

test('the first press on the instrument sounds, and a sound switched off stays off', async ({
  page,
}) => {
  await page.goto('./');
  await ready(page);
  const key = page.locator('[data-sound]');
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  const knob = page.locator('.panel [data-ctl=detune]');
  await expect(knob).toBeVisible();
  const press = async (): Promise<void> => {
    if (wide(page)) await knob.click();
    else await knob.tap();
  };
  await press();
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  // a quick press is still a note, and it ends
  await expect(page.locator('.hold')).not.toHaveAttribute('data-on', '', { timeout: 3000 });
  await key.click();
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  await press();
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.hold')).not.toHaveAttribute('data-on', '');
});

test('the wheel is the page’s until a knob is clicked', async ({ page }) => {
  test.skip(!wide(page) || test.info().project.name === 'phone', 'needs a wheel');
  await light(page);
  await page.goto('./');
  await ready(page);
  const knob = page.locator('.panel [data-ctl=cutoff]');
  await expect(knob).toBeVisible();
  const b = await knob.boundingBox();
  if (!b) throw new Error('no knob');
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(60);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(500);
  const was = Number(await knob.getAttribute('aria-valuenow'));
  await page.mouse.click(x, y);
  await expect(knob).toHaveAttribute('data-armed', '');
  await page.mouse.wheel(0, -340);
  await expect
    .poll(async () => Number(await knob.getAttribute('aria-valuenow')))
    .toBeGreaterThan(was);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.mouse.move(x, 20);
  await expect(knob).not.toHaveAttribute('data-armed', '');
});

test('what can be seen can be pressed: nothing on the instrument lies under a row or a sheet', async ({
  page,
}) => {
  await light(page);
  await page.goto('./');
  await ready(page);
  for (const place of [0, 1.9, 3.2]) {
    await page.evaluate((v) => scrollTo({ top: v * innerHeight, behavior: 'instant' }), place);
    await page.waitForTimeout(900);
    const covered = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.panel [data-ctl], .panel [data-step]')]
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return !hit?.closest('.panel');
        })
        .map((el) => el.getAttribute('aria-label')),
    );
    expect(covered).toEqual([]);
  }
});

test('every patch of the list can be pressed, down to the last', async ({ page }) => {
  await light(page);
  await page.goto('sound/');
  await ready(page);
  for (const patch of await page.locator('[data-patch]').all()) {
    await patch.click();
    await expect(patch).toHaveAttribute('aria-pressed', 'true');
  }
});

test('the menu covers a long page from any place of it', async ({ page }) => {
  await light(page);
  await page.goto('order/');
  await ready(page);
  for (const place of [0, 120, 420]) {
    await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), place);
    await page.locator('.menu-open').click();
    await expect(page.locator('html')).toHaveClass(/parted/);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const page = document.querySelector('main');
          const words = document.querySelector('#menu nav');
          if (!page || !words) return 'nothing';
          const m = page.getBoundingClientRect();
          const cut = (/inset\((.*)\)/.exec(getComputedStyle(page).clipPath)?.[1] ?? '0').split(
            ' ',
          );
          const [top = 0, , bottom = 0] = cut.map(parseFloat);
          // the part of the page that is left, as it stands in the window
          const n = words.getBoundingClientRect();
          const x = Math.min(m.right, n.right) - Math.max(m.left, n.left);
          const y = Math.min(m.bottom - bottom, n.bottom) - Math.max(m.top + top, n.top);
          return x > 4 && y > 4 ? `${Math.round(x)} by ${Math.round(y)}` : '';
        }),
      )
      .toBe('');
    // and nothing of the page is left beside it
    for (const part of ['main', '.bar']) await expect(page.locator(part)).toHaveCSS('opacity', '0');
    await page.keyboard.press('Escape');
    await expect(page.locator('#menu')).toBeHidden();
    await expect(page.locator('html')).not.toHaveClass(/parted/);
    for (const part of ['main', '.bar']) await expect(page.locator(part)).toHaveCSS('opacity', '1');
  }
});

/** What a finger in the middle of this would really touch: itself, or the thing that lies over it. */
const touched = (page: Page, what: string): Promise<string> =>
  page.evaluate((what) => {
    const el = document.querySelector(what);
    if (!el?.checkVisibility({ visibilityProperty: true })) return 'out of sight';
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return top && el.contains(top) ? 'itself' : (top?.className.toString() ?? 'nothing');
  }, what);

test('the last screen: the top row and the knob work, and there is a way out', async ({ page }) => {
  await light(page);
  await page.goto('./');
  await ready(page);
  const end = (): Promise<void> => page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  const word = page.locator('.tuned');
  await end();
  await expect(word).toHaveCount(1);
  await expect(word).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('.to0')).toBeHidden();
  // nothing lies over what can be pressed, and what is out of sight is not in the way
  for (const what of [
    '.bar .btn.go',
    '.menu-open',
    '[data-sound]',
    '.out',
    '.panel [data-ctl=detune]',
  ])
    await expect.poll(() => touched(page, what)).toBe('itself');
  await page.locator('.out').click();
  await expect(word).toHaveCount(0, { timeout: 3000 });
  await expect(page.locator('.out')).toBeHidden();
  for (const what of ['.to0', '.to7', '.zero .btn.go'])
    await expect.poll(() => touched(page, what)).toBe('itself');
  // once more by its key, and the menu opens over it
  await page.locator('.to0').click();
  await expect(word).toHaveCount(1);
  await page.locator('.menu-open').click();
  await expect(page.locator('#menu nav')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  await expect(word).toHaveCount(0);
  await expect(page.locator('main')).toHaveCSS('opacity', '1');
  // and once more, straight to the order, by the red key that stands beside the way back
  await page.locator('.to0').click();
  await expect(word).toHaveCount(1);
  await expect.poll(() => touched(page, '.ways .btn.go')).toBe('itself');
  await page.locator('.ways .btn.go').click();
  await expect(page).toHaveURL(/order\/$/);
});

test('no address breaks while the language changes, on any page', async ({ page }) => {
  await light(page);
  const lost: string[] = [];
  page.on('response', (r) => void (r.status() >= 400 && lost.push(`${r.status()} ${r.url()}`)));
  page.on('requestfailed', (r) => {
    if (!/ABORTED|cancelled/i.test(r.failure()?.errorText ?? '')) lost.push(r.url());
  });
  for (const path of ['./', 'sound/', 'specs/', 'order/']) {
    await page.goto(path);
    await ready(page);
    const all = (): Promise<string[]> =>
      page.evaluate(() =>
        [...document.querySelectorAll('main img, main source')].map(
          (e) =>
            new URL(e.getAttribute('srcset') ?? e.getAttribute('src') ?? '', location.href).href,
        ),
      );
    const pictures = await all();
    for (const lang of ['ru', 'en']) {
      await page.locator('.bar [data-lang]').click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).not.toHaveClass(/retune/);
      expect(await all()).toEqual(pictures);
    }
  }
  // a window of another shape asks for the other picture, from the new address too
  await page.goto('./');
  await ready(page);
  await page.locator('.bar [data-lang]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await page.setViewportSize(
    wide(page) ? { width: 420, height: 800 } : { width: 1000, height: 640 },
  );
  await page.waitForTimeout(500);
  expect(lost).toEqual([]);
});

test('whatever can be pressed is never under something else, on any page', async ({ page }) => {
  await light(page);
  const covered: string[] = [];
  for (const [path, stops] of [
    ['./', 7],
    ['sound/', 3],
    ['specs/', 3],
    ['order/', 3],
  ] as const) {
    await page.goto(path);
    await ready(page);
    for (let i = 0; i < stops; i++) {
      await page.evaluate(
        (part) =>
          scrollTo({
            top: (document.documentElement.scrollHeight - innerHeight) * part,
            behavior: 'instant',
          }),
        i / (stops - 1),
      );
      const under = (): Promise<string[]> =>
        page.evaluate(() =>
          [...document.querySelectorAll('a[href], button, summary, input, select')].flatMap((e) => {
            const r = e.getBoundingClientRect();
            const look = getComputedStyle(e);
            const x = r.x + r.width / 2;
            const y = r.y + r.height / 2;
            if (r.width < 2 || look.visibility === 'hidden' || look.pointerEvents === 'none')
              return [];
            if (x < 3 || y < 3 || x > innerWidth - 3 || y > innerHeight - 3) return [];
            if (e.closest('[inert], [aria-hidden=true]') || !e.checkVisibility()) return [];
            const top = document.elementFromPoint(x, y);
            // the page slides under the top row, as pages do
            if (top?.closest('.bar') && e.closest('main')) return [];
            if (top && (e.contains(top) || top.contains(e) || top.closest('label')?.contains(e)))
              return [];
            const name = (e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 24);
            return [`${name} under ${top?.className.toString() ?? 'nothing'}`];
          }),
        );
      // the camera comes to rest first, and here that takes its time
      let left = await under();
      for (let n = 0; n < 12 && left.length; n++) {
        await page.waitForTimeout(500);
        left = await under();
      }
      covered.push(...left.map((u) => `${path} ${i + 1} of ${stops}: ${u}`));
    }
  }
  expect(covered).toEqual([]);
});

test('at the end of the list no line stands half under the top row', async ({ page }) => {
  await light(page);
  await page.goto('sound/');
  await ready(page);
  await page.evaluate(() => scrollTo({ top: 1e6, behavior: 'instant' }));
  await expect
    .poll(() =>
      page.evaluate(() => {
        const row = document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0;
        return [...document.querySelectorAll('[data-patch]')]
          .filter((e) => {
            const r = e.getBoundingClientRect();
            return r.top < row - 2 && r.bottom > row + 2;
          })
          .map((e) => e.getAttribute('data-patch'));
      }),
    )
    .toEqual([]);
});

test('on an upright window the lower half is never bare paper', async ({ page }) => {
  test.skip(wide(page) && test.info().project.name !== 'chromium');
  if (wide(page)) await page.setViewportSize({ width: 390, height: 844 });
  await light(page);
  await page.goto('ru/');
  await ready(page);
  const bare = await page.evaluate(async () => {
    const out: string[] = [];
    const low = document.querySelector('.desk')?.getBoundingClientRect().top ?? innerHeight;
    const end = document.documentElement.scrollHeight - innerHeight;
    const words = [...document.querySelectorAll('main :is(h2, p, label, output, .wires span)')];
    for (let y = innerHeight; y < end; y += innerHeight * 0.15) {
      scrollTo({ top: y, behavior: 'instant' });
      if (document.querySelector('.tuned')) break;
      const look = (): boolean =>
        words.some((el) => {
          const r = el.getBoundingClientRect();
          if (!r.width || r.bottom < innerHeight / 2 || r.top > low - 8) return false;
          let dim = 1;
          for (let e: Element | null = el; e; e = e.parentElement)
            dim *= Number(getComputedStyle(e).opacity);
          return dim > 0.5 && el.checkVisibility({ visibilityProperty: true });
        });
      // the words need a third of a second to come; a machine without a graphics card needs longer
      let seen = false;
      for (let i = 0; i < 5 && !seen; i++) {
        await new Promise((r) => setTimeout(r, i ? 200 : 420));
        seen = look();
      }
      if (!seen) out.push(`${Math.round((100 * y) / end)}%`);
    }
    return out;
  });
  expect(bare).toEqual([]);
});

test('a graphics card that is taken away and given back', async ({ page }) => {
  test.skip(test.info().project.name !== 'chromium', 'the extension is not everywhere');
  const errors = listen(page);
  await page.goto('./');
  await ready(page);
  await page.evaluate(async () => {
    const gl = document.querySelector<HTMLCanvasElement>('#stage')?.getContext('webgl2');
    const card = gl?.getExtension('WEBGL_lose_context');
    card?.loseContext();
    await new Promise((r) => setTimeout(r, 700));
    card?.restoreContext();
    await new Promise((r) => setTimeout(r, 1500));
  });
  await expect(page.locator('html')).toHaveClass(/(^| )gl( |$)/);
  const knob = page.locator('.panel [data-ctl=detune]');
  await knob.focus();
  await page.keyboard.press('ArrowRight');
  await expect(knob).toHaveAttribute('aria-valuetext', '8 cents');
  expect(errors.filter((e) => !/context/i.test(e))).toEqual([]);
});

test('the sound is asked for, remembered and switched off with one press', async ({ page }) => {
  await page.goto('order/');
  await ready(page);
  const key = page.locator('[data-sound]');
  await expect(key).toBeInViewport();
  await expect(key).toHaveAttribute('aria-pressed', 'false');
  await key.click();
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  await page.goto('specs/');
  await expect(page.locator('[data-sound]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-sound]').click();
  await expect(page.locator('[data-sound]')).toHaveAttribute('aria-pressed', 'false');
  await page.goto('./');
  await expect(page.locator('[data-sound]')).toHaveAttribute('aria-pressed', 'false');
});

test('keys, sequencer and piano keys play', async ({ page }) => {
  await light(page);
  await page.goto('./');
  await ready(page);
  // the row of keys comes out from under the bottom of the window with the next picture
  await page.evaluate(() => scrollTo({ top: innerHeight * 1.8, behavior: 'instant' }));
  const key = page.locator('.panel [data-step="1"]');
  await expect(key).toBeVisible();
  await key.focus();
  await page.keyboard.press('Enter');
  await expect(key).toHaveAttribute('aria-pressed', 'true');
  const run = page.locator('.desk .run');
  await run.click();
  await expect(run).toHaveText('Stop');
  await run.click();
  await expect(run).toHaveText('Run');
  if (wide(page)) {
    await page.keyboard.down('KeyD');
    await expect(page.locator('.hold')).toHaveAttribute('data-on', '');
    await page.keyboard.up('KeyD');
    await expect(page.locator('.hold')).not.toHaveAttribute('data-on', '');
  }
});

test('a patch turns the knobs', async ({ page }) => {
  await light(page);
  await page.goto('sound/');
  await ready(page);
  const patch = page.locator('[data-patch=engine]');
  await patch.click();
  await expect(patch).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.r-c')).toHaveText('30 cents');
  await patch.click();
  await expect(patch).toHaveAttribute('aria-pressed', 'false');
});

test('the order: a mistake, a refusal, a success', async ({ page }) => {
  await light(page);
  await page.goto('./');
  await page.locator('.bar .btn').click();
  await expect(page).toHaveURL(/order\/$/);
  const pay = page.locator('.big');
  const high = (): Promise<number> =>
    pay.evaluate((e) => Math.round(e.getBoundingClientRect().top + scrollY));
  await page.waitForTimeout(600);
  const before = await high();
  await pay.click();
  await expect(page.locator('#mail-e')).toContainText('The email is empty');
  // the complaint has its own place: the button is where it was
  expect(await high()).toBe(before);
  await expect(page.locator('#mail')).toBeFocused();
  await page.keyboard.type('ada@');
  await pay.click();
  await expect(page.locator('#mail-e')).toContainText('doesn’t look like an email');
  await page.locator('#mail').fill('ada@example.com');
  await page.locator('details').click();
  await page.locator('.x-dec').check();
  await pay.click();
  await expect(page.locator('.pay-e')).toContainText('nothing was charged');
  await page.locator('[name=side][value=ash]').check();
  await page.locator('#qty').selectOption('2');
  await expect(page.locator('[data-s=now]')).toHaveText('€400');
  await pay.press('Enter');
  await expect(page.locator('.done h2')).toHaveText('Two D-1s, ash sides');
  await expect(page.locator('.done p').first()).toContainText('ada@example.com');
});

test('after the order the site is the owner’s: reloaded, in Russian and until it is taken back', async ({
  page,
}) => {
  await light(page);
  await page.goto('order/');
  await ready(page);
  await page.locator('[name=side][value=black]').check();
  await page.locator('#mail').fill('ada@example.com');
  await page.locator('.big').click();
  await expect(page.locator('.done h2')).toHaveText('One D-1, black sides');
  const no = /, (\d+) of 500/.exec(
    (await page.locator('.done p').first().textContent()) ?? '',
  )?.[1];
  expect(no).toBeTruthy();
  // the address is not kept anywhere
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('ada@');

  await page.reload();
  await expect(page.locator('.done h2')).toHaveText('One D-1, black sides');
  await expect(page.locator('#order')).toBeHidden();

  await page.goto('./');
  await expect(page.locator('.hero .lead')).toContainText(`No. ${no} of 500 is yours`);
  await expect(page.locator('body')).not.toContainText('Pre-order, €1,290');
  await page.goto('ru/');
  await ready(page);
  await expect(page.locator('.hero .lead')).toContainText(`№ ${no} из 500 ваш`);
  await expect(page.locator('body')).not.toContainText('Предзаказ, 1290');
  await page.locator('[data-lang]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.hero .lead')).toContainText(`No. ${no} of 500 is yours`);

  await page.goto('order/');
  await page.locator('.d-edit').click();
  await expect(page.locator('.big')).toHaveText('Save the change');
  await page.locator('#mail').fill('ada@example.com');
  await page.locator('.big').click();
  await expect(page.locator('.done p').first()).toContainText(`${no} of 500`);
  await page.locator('.d-new').click();
  await expect(page.locator('.big')).toContainText('200');
  await page.goto('./');
  await expect(page.locator('.hero .lead')).toContainText('One of them slightly wrong');
});

test('menu holds the focus and gives it back', async ({ page }) => {
  await light(page);
  await page.goto('specs/');
  await ready(page);
  const open = page.locator('.menu-open');
  await open.click();
  await expect(page.locator('#menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  await expect(open).toBeFocused();
});

test('the menu keeps the place, and the page one is on goes to its beginning', async ({ page }) => {
  await light(page);
  await page.goto('./');
  await ready(page);
  await page.evaluate(() => scrollTo({ top: innerHeight * 3, behavior: 'instant' }));
  await page.waitForTimeout(400);
  const y = await page.evaluate(() => scrollY);
  await page.locator('.menu-open').click();
  await expect(page.locator('#menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await page.locator('.menu-open').click();
  await page.locator('#menu [aria-current]').click();
  await expect(page.locator('#menu')).toBeHidden();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('the language pressed twice comes back to where it was, whole', async ({ page }) => {
  await light(page);
  await page.goto('./');
  await ready(page);
  const key = page.locator('.bar [data-lang]');
  await key.hover();
  await key.click();
  await key.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).not.toHaveClass(/retune/);
  await expect(page.locator('.turning')).toHaveCount(0);
  await expect(page.locator('.menu-open')).toHaveAttribute('aria-label', 'Menu');
});

test('languages', async ({ browser, page }) => {
  await light(page);
  await page.goto('specs/');
  await page.locator('.bar [hreflang=ru]').click();
  await expect(page).toHaveURL(/ru\/specs\/$/);
  await expect(page.locator('h1')).toHaveText('Характеристики');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await page.goBack();
  await expect(page.locator('h1')).toHaveText('Specs');
  await page.goForward();
  await expect(page.locator('h1')).toHaveText('Характеристики');
  // a link that was sent opens what was sent, whatever the browser speaks
  const c = await browser.newContext({ locale: 'ru-RU' });
  const first = await c.newPage();
  await first.goto(new URL('../../', page.url()).href);
  await expect(first.locator('html')).toHaveAttribute('lang', 'en');
  await first.waitForTimeout(400);
  await expect(first).not.toHaveURL(/\/ru\//);
  await c.close();
});

for (const [w, h, path] of [
  [1440, 780, './'],
  [1440, 780, 'ru/'],
  [1200, 550, 'ru/'],
  // a laptop with the page enlarged to 150 %
  [1008, 553, 'ru/'],
  [960, 520, './'],
  [844, 390, 'ru/'],
  [768, 1024, 'ru/'],
  [768, 1024, './'],
  [390, 664, './'],
  [390, 844, 'ru/'],
  [360, 740, 'ru/'],
] as const)
  test(`the words: every heading has its time, nothing is cut or covered: ${w} by ${h}, ${path}`, async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'chromium');
    await page.setViewportSize({ width: w, height: h });
    await light(page);
    await page.addInitScript(() => {
      sessionStorage.setItem('d1-intro', '1');
    });
    await page.goto(path);
    await ready(page);
    // the settled state of every step, not the way to it
    await page.addStyleTag({
      content:
        '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important}',
    });
    const { heads, faults } = await page.evaluate(async () => {
      const best = new Map<string, number>();
      const run = new Map<string, number>();
      const faults = new Set<string>();
      const list = [...document.querySelectorAll('main :is(h1, h2)')];
      const words = [
        ...document.querySelectorAll(
          'main :is(h1, h2, h3, p, button, a, label, output, .wires span)',
        ),
      ].filter((e) => !e.closest('.panel, .vh, noscript') && e.textContent.trim());
      const top = document.querySelector('.bar')?.getBoundingClientRect().bottom ?? 0;
      const low = document.querySelector('.desk')?.getBoundingClientRect().top ?? innerHeight;
      const lit = (el: Element): boolean => {
        let dim = 1;
        for (let e: Element | null = el; e; e = e.parentElement)
          dim *= Number(getComputedStyle(e).opacity);
        return dim > 0.95 && el.checkVisibility({ visibilityProperty: true });
      };
      const name = (el: Element): string =>
        (el.getAttribute('aria-label') ?? el.textContent).trim().slice(0, 30);
      const end = document.documentElement.scrollHeight - innerHeight;
      for (let y = 0; y <= end; y += innerHeight * 0.2) {
        scrollTo({ top: y, behavior: 'instant' });
        for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
        // zero takes the window for itself, and that is the end of the page
        if (document.querySelector('.tuned')) break;
        for (const el of list) {
          const r = el.getBoundingClientRect();
          const whole =
            r.top >= top - 3 && r.bottom <= low + 3 && r.left >= -1 && r.right <= innerWidth + 1;
          const now = whole && lit(el) ? (run.get(name(el)) ?? 0) + 0.2 : 0;
          run.set(name(el), now);
          best.set(name(el), Math.max(best.get(name(el)) ?? 0, now));
        }
        const at = `at ${(y / innerHeight).toFixed(1)}`;
        const seen = words
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(({ el, r }) => r.width && r.bottom > 0 && r.top < innerHeight && lit(el));
        for (const [i, { el, r }] of seen.entries()) {
          if (r.right > innerWidth + 1 || r.left < -1) faults.add(`${name(el)} is cut ${at}`);
          // what is pinned has to stay between the two rows; the rest of the page slides under them
          if (el.closest('.pin') && (r.top < top - 3 || (r.bottom > low + 2 && r.top < low)))
            faults.add(`${name(el)} is under a row ${at}`);
          for (const { el: other, r: q } of seen.slice(i + 1)) {
            if (el.contains(other) || other.contains(el)) continue;
            const x = Math.min(r.right, q.right) - Math.max(r.left, q.left);
            const z = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
            if (x > 3 && z > 4) faults.add(`${name(el)} touches ${name(other)} ${at}`);
          }
        }
      }
      return { heads: [...best], faults: [...faults] };
    });
    expect(faults).toEqual([]);
    expect(heads.length).toBe(8);
    for (const [name, screens] of heads)
      expect(screens, `${name} is whole for ${screens.toFixed(1)}`).toBeGreaterThan(0.59);
  });

test('an unknown address', async ({ page }) => {
  const r = await page.goto('no/such/page');
  expect(r?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Out of tune');
  await page.locator('.hear').click();
  await expect(page.locator('.hear')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('a.btn', { hasText: 'Back to A' }).click();
  await expect(page.locator('h1')).toHaveAttribute('aria-label', 'Detune');
});

test('an unknown address deep in the Russian part answers in Russian', async ({ page }) => {
  const r = await page.goto('ru/nope/deep');
  expect(r?.status()).toBe(404);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('h1')).toHaveText('Фальшь');
  await page.locator('a.btn', { hasText: 'Вернуться' }).click();
  await expect(page).toHaveURL(/\/ru\/$/);
});

test('without storage', async ({ context, page }) => {
  await noStorage(context);
  const errors = listen(page);
  await page.goto('order/');
  await ready(page);
  await page.locator('#mail').fill('ada@example.com');
  await page.locator('.big').click();
  await expect(page.locator('.done h2')).toContainText('One D-1');
  expect(errors).toEqual([]);
});

test('without WebGL the panel and the pictures stay', async ({ context, page }) => {
  await context.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...a: unknown[]
    ) {
      return type.startsWith('webgl')
        ? null
        : (get.call(this, type as '2d', ...(a as [])) as never);
    } as typeof get;
  });
  await page.goto('./');
  await ready(page);
  const knob = page.locator('.panel [data-ctl=cutoff]');
  await knob.focus();
  await page.keyboard.press('ArrowUp');
  await expect(knob).toHaveAttribute('aria-valuenow', '58');
  await page.locator('.still-apart').scrollIntoViewIfNeeded();
  await expect
    .poll(() => page.locator('.still-apart').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(600);
});

test('reduced motion keeps the order and the meaning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await ready(page);
  await page.locator('section.apart').evaluate((e) => {
    scrollTo({ top: (e as HTMLElement).offsetTop + innerHeight + 200, behavior: 'instant' });
  });
  await expect(page.locator('.apart h2')).toBeInViewport();
  await expect(page.locator('.va path')).toHaveAttribute('d', /^M/);
});

test('without scripts the text and the way to the order are there', async ({
  browser,
  baseURL,
}) => {
  const c = await browser.newContext({ javaScriptEnabled: false });
  const p = await c.newPage();
  await p.goto(baseURL ?? '');
  await expect(p.locator('.lead').first()).toBeVisible();
  await expect(p.locator('.bar .btn')).toBeVisible();
  await expect(p.locator('.still-apart')).toHaveCount(1);
  await c.close();
});

for (const path of ['./', 'sound/', 'specs/', 'order/', 'ru/', 'ru/order/'])
  test(`accessibility and width: ${path}`, async ({ page }, info) => {
    const errors = listen(page);
    await page.goto(path);
    await ready(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ') ?? ''}`)).toEqual([]);
    if (info.project.name !== 'phone')
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(120);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        expect(over, `${width}×${height}`).toBeLessThanOrEqual(0);
      }
    expect(errors).toEqual([]);
  });

test('the name is on the page before any typeface has come, and its letters differ in every browser', async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem('d1-intro', '1'));
  await page.route(/\.woff2|\.webp|\.glb/, () => undefined);
  await page.goto('./', { waitUntil: 'commit' });
  // the text is set in a face of the system that takes the same room
  await expect(page.locator('.lead')).toBeVisible();
  const letters = await page.locator('.word .k path').evaluateAll((all) =>
    all.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, wide: r.width, high: r.height };
    }),
  );
  expect(letters).toHaveLength(6);
  const [d, , , u] = letters;
  if (!d || !u) throw new Error('no letters');
  expect(u.wide / d.wide).toBeGreaterThan(1.8);
  letters.forEach((l, i) => {
    expect(l.high).toBeGreaterThan(40);
    const next = letters[i + 1];
    if (next) expect(next.left - l.right).toBeGreaterThan(l.high * 0.04);
  });
  const inside = await page.evaluate(() => innerWidth);
  const e = letters[5];
  if (e) expect(Math.abs(d.left - (inside - e.right))).toBeLessThan(4);
});

test('the first screen of a phone says what this is', async ({ page }) => {
  await light(page);
  for (const [w, h] of [
    [390, 844],
    [320, 640],
  ] as const)
    for (const path of ['./', 'ru/']) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(path);
      await ready(page);
      const kind = page.locator('.under .kind');
      await expect(kind).toBeVisible();
      await expect(kind).toHaveText(/synthesiser|синтезатор/);
    }
});

test('a link to any page brings a picture and its words', async ({ request }) => {
  for (const path of [
    '',
    'sound/',
    'specs/',
    'order/',
    'ru/',
    'ru/sound/',
    'ru/order/',
    '404.html',
  ]) {
    const html = await (await request.get(path || './')).text();
    const of = (name: string): string =>
      new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1] ?? '';
    expect(of('og:image')).toMatch(/^https:\/\/.*\/detune\/cover\.jpg$/);
    expect(of('twitter:card')).toBe('summary_large_image');
    expect(of('og:title').length).toBeGreaterThan(8);
    expect(/[а-я]/i.test(of('og:description'))).toBe(path.startsWith('ru/'));
  }
  const picture = await request.get('cover.jpg');
  expect(picture.headers()['content-type']).toContain('image/jpeg');
  expect((await picture.body()).length).toBeLessThan(300_000);
});

test('a finger on the edge of a key presses the nearest one', async ({ page }) => {
  await light(page);
  await page.goto('./');
  await ready(page);
  await page.evaluate(() => scrollTo({ top: innerHeight * 1.8, behavior: 'instant' }));
  const keys = page.locator('.panel [data-step]');
  const read = (): Promise<{ n: number; x: number; y: number; w: number; h: number }[]> =>
    keys.evaluateAll((all) =>
      all
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .map((el) => {
          const { x, y, width: w, height: h } = el.getBoundingClientRect();
          return { n: Number((el as HTMLElement).dataset.step), x, y, w, h };
        }),
    );
  // the camera arrives a little later than the page, on a slow machine much later
  let boxes = await read();
  for (let was = ''; was !== JSON.stringify(boxes) || boxes.length < 2;) {
    was = JSON.stringify(boxes);
    await page.waitForTimeout(700);
    boxes = await read();
  }
  const [a, b] = boxes;
  if (!a || !b) throw new Error('two keys should be in the window');
  if (!wide(page)) expect(Math.min(a.w, a.h)).toBeGreaterThanOrEqual(39.5);
  const middle = (r: typeof a): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];
  const [p, q] = [middle(a), middle(b)];
  // a little on the side of the first one, where the second may lie on top
  const at = (k: number): [number, number] => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const pressed = (n: number): Promise<string | null> =>
    page.locator(`.panel [data-step="${n}"]`).getAttribute('aria-pressed');
  const was = [await pressed(a.n), await pressed(b.n)];
  await page.mouse.click(...at(0.46));
  expect(await pressed(a.n)).not.toBe(was[0]);
  expect(await pressed(b.n)).toBe(was[1]);
  await page.mouse.click(...at(0.54));
  expect(await pressed(b.n)).not.toBe(was[1]);
});

test('at rest only the sheet is drawn again, not the instrument that stands on it', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    const w = window as unknown as { drawn: number };
    w.drawn = 0;
    gl.drawElements = gl.drawArrays = () => {
      w.drawn++;
    };
  });
  await page.goto('./');
  await ready(page);
  await page.waitForTimeout(1500);
  const each = await page.evaluate(
    () =>
      new Promise<number[]>((done) => {
        const w = window as unknown as { drawn: number };
        const out: number[] = [];
        let last = w.drawn;
        const step = (): void => {
          out.push(w.drawn - last);
          last = w.drawn;
          if (out.length < 30) requestAnimationFrame(step);
          else done(out.slice(2));
        };
        requestAnimationFrame(step);
      }),
  );
  // the lines go on moving, and that takes two calls: the sheet and what is laid over it
  expect(Math.max(...each)).toBeGreaterThan(0);
  expect(Math.max(...each)).toBeLessThanOrEqual(3);
});

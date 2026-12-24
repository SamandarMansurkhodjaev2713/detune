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

test('zero holds the page still: a wheel that goes on turning saves nothing up', async ({
  page,
}) => {
  test.skip(!wide(page) || test.info().project.name !== 'chromium', 'needs a wheel');
  await page.goto('./');
  await ready(page);
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-shot=back]');
    scrollTo({ top: (el?.offsetTop ?? 0) + innerHeight, behavior: 'instant' });
  });
  await page.waitForTimeout(600);
  await page.locator('.panel [data-ctl=detune]').focus();
  await page.keyboard.press('Home');
  // Home on the knob is zero cents, not the top of the page
  await expect(page.locator('.tuned')).toHaveCount(1);
  const y = await page.evaluate(() => scrollY);
  await page.mouse.move(700, 400);
  while (await page.evaluate(() => document.documentElement.matches('.fixed')))
    await page.mouse.wheel(0, 120);
  await page.waitForTimeout(700);
  expect(Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(260);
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
  await page.goto('./');
  await ready(page);
  const key = page.locator('.panel [data-step="1"]');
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
  await pay.click();
  await expect(page.locator('#mail-e')).toContainText('The email is empty');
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
  const c = await browser.newContext({ locale: 'ru-RU' });
  const first = await c.newPage();
  const root = new URL('../../', page.url()).href;
  await first.goto(root);
  await expect(first).toHaveURL(/\/ru\/$/);
  await first.goto(root);
  await expect(first).not.toHaveURL(/\/ru\/$/);
  await c.close();
});

for (const [w, h, path] of [
  [1440, 780, './'],
  [1440, 780, 'ru/'],
  [1200, 550, 'ru/'],
  [844, 390, 'ru/'],
  [768, 1024, 'ru/'],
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
        if (document.documentElement.classList.contains('fixed')) break;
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

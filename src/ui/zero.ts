import type { Director } from '../motion/director';
import { player } from '../audio/player';
import { touch } from '../audio/touch';
import { calm, loop } from '../motion/loop';
import { BACK, HUSH, LEAVE } from '../motion/moment';
import { still } from '../motion/still';
import { d1 } from '../state/instrument';
import { cents } from '../state/params';
import { tunedWord } from './tuned';
import { $, t } from './dom';

const touched = (e: Event): boolean => e instanceof PointerEvent && e.pointerType === 'touch';

/** When the visitor tunes the voices together the page has a moment of silence. */
export function zero(director: Director): void {
  const done = $('.z-done');
  let was = cents(d1.panel);
  let timer = 0;
  const m = director.moment;
  const say = (): void => {
    if (done) done.textContent = t.zero.done;
  };
  const keys = [
    [$('.to0'), 0],
    [$('.to7'), 7],
  ] as const;
  const show = (): void => {
    const c = cents(d1.panel);
    // the key of the place where the knob already stands stays down
    for (const [el, at] of keys) el?.setAttribute('aria-pressed', String(c === at));
    if (c === was) return;
    was = c;
    clearTimeout(timer);
    if (c) {
      if (done) done.textContent = '';
      return;
    }
    if (whole()) begin();
    else
      timer = window.setTimeout(() => {
        director.flat();
        say();
      }, 350);
  };
  /** The moment needs the whole window, the model and nobody who asked for less motion. */
  const whole = (): boolean =>
    !m.on &&
    !calm.matches &&
    director.stage !== null &&
    director.partedTo === 0 &&
    $('.hero') !== null &&
    !document.documentElement.classList.contains('tuning');

  const begin = (): void => {
    m.start();
    still('zero', true);
    touch('notch');
    d1.seated = true;
    player.tuned();
    navigator.vibrate?.(12);
    // the word of the first screen, if it stands where the page puts it
    const first = $('.stand')?.getBoundingClientRect().top ?? -1;
    const word = tunedWord(Math.abs(first) < 40);
    const away = (['.bar', '.desk', 'main'] as const).map((s) =>
      $(s)?.animate(
        s === 'main'
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [{ transform: 'none' }, { transform: `translateY(${s === '.bar' ? -110 : 110}%)` }],
        { duration: 340, easing: 'cubic-bezier(0.5,0,0.2,1)', fill: 'forwards' },
      ),
    );
    let stage = 0;
    let flick = performance.now();
    const hurry = (e: Event): void => {
      if (e instanceof KeyboardEvent && e.key.startsWith('Arrow')) return;
      // a key that moves the page has to find it free
      if (e instanceof KeyboardEvent) still('zero', false);
      if (m.t < 0.25) return;
      // the end of a flick that brought the page here is not a wish to leave
      const fresh = e.timeStamp - flick > 260;
      if (e.type === 'wheel') flick = e.timeStamp;
      if (e.type === 'wheel' || e.type === 'touchstart' || touched(e)) {
        if (m.t < HUSH + 0.9 || !fresh) return;
      }
      m.hurry();
      player.untuned();
    };
    const events = ['wheel', 'pointerdown', 'keydown', 'touchstart'];
    for (const n of events) addEventListener(n, hurry, { passive: true });
    loop.add(() => {
      if (stage > 2) return false;
      if (stage === 0 && m.t >= HUSH) {
        stage = 1;
        word?.open();
        navigator.vibrate?.(35);
      }
      if (stage < 2 && (m.t >= LEAVE || !m.on)) {
        stage = 2;
        word?.shut(BACK * 1000);
        for (const a of away) a?.reverse();
        d1.seated = false;
        d1.changed();
        say();
      }
      if (!m.on) {
        stage = 3;
        still('zero', false);
        for (const n of events) removeEventListener(n, hurry);
        setTimeout(() => {
          for (const a of away) a?.cancel();
        }, 60);
      }
      return stage < 3;
    });
  };
  d1.subscribe(show);
  show();
  document.addEventListener('tongue', () => {
    if (done?.textContent) say();
  });
  if (!was) say();
  // the hint belongs to the knob under it and goes when the knob leaves
  const hint = $('.aim');
  if (hint)
    addEventListener('scroll', () => hint.classList.toggle('gone', scrollY > 30), {
      passive: true,
    });
  const go = (to: number): void => {
    const from = d1.panel.detune;
    const start = performance.now();
    const step = (): void => {
      const k = Math.min(1, (performance.now() - start) / 700);
      d1.turn('detune', from + (to - from) * k * (2 - k));
      if (k < 1) setTimeout(step, 16);
    };
    step();
  };
  $('.to0')?.addEventListener('click', () => {
    go(0);
  });
  $('.to7')?.addEventListener('click', () => {
    go(0.14);
  });
}

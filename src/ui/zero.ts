import type { Director } from '../motion/director';
import { player } from '../audio/player';
import { touch } from '../audio/touch';
import { calm, loop } from '../motion/loop';
import { BACK, HUSH, LEAVE } from '../motion/moment';
import { d1 } from '../state/instrument';
import { cents } from '../state/params';
import { settle } from './intro';
import { tunedWord } from './tuned';
import { $, t } from './dom';

/** Pixels of scroll that mean the visitor is leaving. */
const AWAY = 24;
/** Milliseconds for the words to leave. */
const FADE = 340;

/** A phone answers in the hand, once it has been touched: before that the browser would only complain. */
const tremble = (ms: number): void => {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
};

/** When the visitor tunes the voices together the page has a moment of silence. */
export function zero(director: Director): void {
  const done = $('.z-done');
  const ways = $('.ways');
  const out = $('.out');
  let was = cents(d1.panel);
  let timer = 0;
  let leaving = (): void => undefined;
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
    // brought there by the scroll on the way back from somewhere: nobody has tuned anything
    const asked = d1.hand || director.scene === 'zero';
    if (whole()) {
      if (asked) begin();
    } else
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
    touch('notch');
    d1.seated = true;
    player.tuned();
    tremble(12);
    // the word of the first screen, if it stands where the page puts it
    const first = $('.stand')?.getBoundingClientRect().top ?? -1;
    const there = Math.abs(first) < 40;
    const word = tunedWord(there);
    // at the end of the page the scroll itself has brought the voices here, and only going back is leaving
    const last = director.scene === 'zero';
    let from = scrollY;
    // the top row stays where it is, and everything on it works
    const away = (['.desk', 'main'] as const).map((s) =>
      $(s)?.animate(
        s === 'main'
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [{ transform: 'none' }, { transform: 'translateY(110%)' }],
        { duration: FADE, easing: 'cubic-bezier(0.5,0,0.2,1)', fill: 'forwards' },
      ),
    );
    const held = document.activeElement;
    const root = document.documentElement;
    root.classList.add('seated');
    let stage = 0;
    const leave = (): void => {
      if (stage > 1) return;
      m.hurry();
      player.untuned();
    };
    leaving = leave;
    const pressed = (e: Event): void => {
      // the arrows are still turning the knob, and the key that brought it here may still be down
      if (
        e instanceof KeyboardEvent &&
        (e.repeat || /^(Arrow|Tab|Shift|Control|Alt|Meta)/.test(e.key))
      )
        return;
      const at = e.target instanceof Element ? e.target : null;
      // the sound may be asked for in the middle of it, and the way to the order must not go from under the finger
      if (at?.closest('[data-sound], .ways a')) return;
      // the press that has brought it here is not a press to leave, one on the top row always is
      if (m.t >= 0.25 || at?.closest('.bar')) leave();
    };
    if (ways) {
      ways.hidden = false;
      ways.animate(
        [
          { opacity: 0, translate: '-50% 24px' },
          { opacity: 1, translate: '-50% 0' },
        ],
        {
          duration: 380,
          delay: 420,
          easing: 'cubic-bezier(0.2,0.8,0.3,1)',
          fill: 'backwards',
        },
      );
    }
    let free = false;
    // what cannot be seen cannot be pressed, and the keyboard does not come to it
    setTimeout(() => root.classList.toggle('bare', !free), FADE + 20);
    /** The page is given back: at the end of the moment, or at once when its sheets are parted for the menu. */
    const release = (): void => {
      if (free) return;
      free = true;
      root.classList.remove('seated', 'bare');
      if (ways) ways.hidden = true;
    };
    const events = ['pointerdown', 'keydown'];
    for (const n of events) addEventListener(n, pressed, { passive: true });
    loop.add(() => {
      if (stage > 2) return false;
      // the page is free all the time: a hand that scrolls away gets it back at once
      const gone = last ? from - scrollY : Math.abs(scrollY - from);
      if (last) from = Math.max(from, scrollY);
      if (gone > AWAY) leave();
      if (stage === 0 && m.t >= HUSH) {
        stage = 1;
        word?.open();
        tremble(35);
      }
      if (stage < 2 && (m.t >= LEAVE || !m.on)) {
        stage = 2;
        word?.shut(BACK * 1000, there && Math.abs(scrollY - from) < 2);
        for (const a of away) a?.reverse();
        release();
        d1.seated = false;
        d1.changed();
        say();
      }
      if (director.partedTo && stage < 3) {
        leave();
        for (const a of away) a?.cancel();
        release();
      }
      if (!m.on) {
        stage = 3;
        for (const n of events) removeEventListener(n, pressed);
        setTimeout(() => {
          for (const a of away) a?.cancel();
          // the keyboard is where it was
          if (document.activeElement === document.body && held instanceof HTMLElement)
            held.focus({ preventScroll: true });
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
  // a screen reader presses it without a pointer or a key
  out?.addEventListener('click', () => {
    leaving();
  });
  $('.to0')?.addEventListener('click', () => {
    // already there: the voices meet once more
    if (!cents(d1.panel) && whole()) begin();
    else go(0);
  });
  $('.to7')?.addEventListener('click', () => {
    if (cents(d1.panel) !== 7) {
      go(0.14);
      return;
    }
    // already there: the red plate nudges and the two voices are heard
    if (!calm.matches) settle(director);
    player.blip(0.9);
  });
}

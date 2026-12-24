import { PIANO } from '../audio/patches';
import { player } from '../audio/player';
import { d1 } from '../state/instrument';
import { beats, cents, fold, octave } from '../state/params';
import { $, $$, print, t } from './dom';
import { ear } from './ear';
import { hint } from './hint';

/** The row that stays on every screen: hold, run, and what the ear should be hearing. */
export function desk(): void {
  const hold = $<HTMLButtonElement>('.hold');
  const pull = $<HTMLInputElement>('#detune');
  const runs = $$<HTMLButtonElement>('.run, .run2');
  if (hold) holding(hold);
  for (const b of runs)
    b.addEventListener('click', () => {
      if (player.patch) player.stop();
      else player.run();
    });
  pull?.addEventListener('input', () => {
    d1.turn('detune', pull.valueAsNumber / 50);
  });
  if (pull) ear(pull);
  piano();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && d1.sounding) player.stop();
    player.away(document.hidden);
  });

  let was = '';
  const show = (): void => {
    const c = cents(d1.panel);
    const { hz: note, sounding, running, panel } = d1;
    const now = [t.lang, c, panel.octaveA, note, sounding, running, player.patch].join();
    if (now === was) return;
    was = now;
    const hz = d1.hz * 2 ** octave(d1.panel.octaveA);
    const { shown, by } = fold(beats(hz, c));
    const b = t.num(shown * by, 1);
    const at = t.num(hz, hz % 1 > 0.05 ? 1 : 0);
    print($('.r-c'), t.desk.cents(c));
    print($('.r-b'), !c ? t.desk.none : by > 1 ? t.desk.folded(b, at, by) : t.desk.beats(b, at));
    if (pull) {
      pull.value = String(c);
      pull.setAttribute('aria-valuetext', t.desk.cents(c));
    }
    hold?.toggleAttribute('data-on', d1.sounding && !d1.running && !player.patch);
    const busy = d1.running || player.patch !== '';
    for (const r of runs) {
      r.setAttribute('aria-pressed', String(busy));
      print(r, (busy ? r.dataset.stop : r.dataset.run) ?? '');
    }
  };
  d1.subscribe(show);
  show();
}

function holding(hold: HTMLButtonElement): void {
  let asleep = false;
  let pressed = false;
  hold.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    hold.setPointerCapture(e.pointerId);
    pressed = true;
    asleep = e.pointerType !== 'mouse' && !player.awake;
    if (!asleep) player.hold();
  });
  hold.addEventListener('pointerup', () => {
    if (!pressed) return;
    pressed = false;
    if (!asleep) {
      player.release();
      return;
    }
    // a phone lets the page sound only when the finger is lifted: the first note comes then, and the key says so
    player.turn(true);
    player.blip(0.9);
    if (player.engine) hint(t.desk.unlocked);
  });
  for (const n of ['pointercancel', 'lostpointercapture', 'blur', 'keyup'])
    hold.addEventListener(n, () => {
      if (pressed) player.release();
      pressed = false;
    });
  hold.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
  hold.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    pressed = true;
    player.hold();
  });
  // a screen reader presses the key without a pointer
  hold.addEventListener('click', (e) => {
    if (e.detail === 0 && !pressed) player.blip(0.9);
  });
  if (!('AudioContext' in window)) hold.title = t.desk.mute;
}

function piano(): void {
  const down = new Set<string>();
  addEventListener('keydown', (e) => {
    const i = PIANO.indexOf(e.code);
    const typing = e.target instanceof Element && e.target.matches('input[type=email],select');
    if (i < 0 || typing || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    down.add(e.code);
    player.keyDown(48 + i);
  });
  addEventListener('keyup', (e) => {
    const i = PIANO.indexOf(e.code);
    if (i >= 0 && down.delete(e.code)) player.keyUp(48 + i);
  });
  addEventListener('blur', () => {
    down.clear();
    player.release();
  });
}

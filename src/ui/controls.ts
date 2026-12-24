import { player } from '../audio/player';
import { touch } from '../audio/touch';
import { d1 } from '../state/instrument';
import { SPOTS } from '../state/layout';
import { type Knob, KNOBS, START, STOPS } from '../state/params';
import { $, $$, t } from './dom';
import { valueText } from './values';

const isKnob = (s: string | undefined): s is Knob => KNOBS.includes(s as Knob);
const wrap = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180;

/** Knobs and keys as real sliders and buttons. Where they sit is decided by the camera, not here. */
export function controls(): void {
  for (const el of $$('[data-ctl]')) {
    const id = el.dataset.ctl;
    if (isKnob(id)) knob(el, id);
  }
  for (const b of $$<HTMLButtonElement>('[data-step]')) {
    const i = Number(b.dataset.step);
    b.addEventListener('click', () => {
      d1.press(i);
    });
    // the drawn key goes down under the finger, not after it
    b.addEventListener('pointerdown', () => {
      d1.finger = i;
      d1.changed();
    });
    for (const n of ['pointerup', 'pointerleave', 'pointercancel'])
      b.addEventListener(n, () => {
        if (d1.finger !== i) return;
        d1.finger = -1;
        d1.changed();
      });
  }
  for (const r of $$<HTMLInputElement>('[data-knob]')) {
    const id = r.dataset.knob;
    if (isKnob(id))
      r.addEventListener('input', () => {
        d1.turn(id, r.valueAsNumber / 100);
      });
  }
  d1.subscribe(show);
  show();
}

let tongue = '';
let was: Partial<Record<Knob, number>> = {};
let row = '';
/** Only what has turned is written: the scroll turns knobs too, and it does so in every frame. */
function show(): void {
  if (tongue !== t.lang) was = {};
  tongue = t.lang;
  const turned = new Set(KNOBS.filter((k) => was[k] !== d1.panel[k]));
  was = { ...d1.panel };
  const steps = d1.steps.join();
  if (steps !== row)
    for (const b of $$('[data-step]'))
      b.setAttribute('aria-pressed', String(d1.steps[Number(b.dataset.step)] ?? false));
  row = steps;
  if (!turned.size) return;
  for (const el of $$('[data-ctl]')) {
    const id = el.dataset.ctl;
    if (!isKnob(id) || !turned.has(id)) continue;
    const text = valueText(id, d1.panel);
    el.setAttribute('aria-valuenow', String(Math.round(d1.panel[id] * 100)));
    el.setAttribute('aria-valuetext', text);
    el.style.setProperty('--v', d1.panel[id].toFixed(3));
    const o = $('output', el);
    if (o) o.textContent = text;
  }
  for (const r of $$<HTMLInputElement>('[data-knob]')) {
    const id = r.dataset.knob;
    if (!isKnob(id) || !turned.has(id)) continue;
    r.value = String(Math.round(d1.panel[id] * 100));
    const text = valueText(id, d1.panel);
    r.setAttribute('aria-valuetext', text);
    const o = $(`#o-${id}`);
    if (o) o.textContent = text;
  }
}

function knob(el: HTMLElement, id: Knob): void {
  const span = SPOTS.find((s) => s.id === id)?.span ?? 270;
  const big = id === 'detune';
  let last: { x: number; y: number; a: number } | null = null;
  let raw = 0;
  let wait = 0;
  const angleAt = (e: PointerEvent): number => {
    const b = el.getBoundingClientRect();
    const y = e.clientY - b.top - b.height / 2;
    return (Math.atan2(y, e.clientX - b.left - b.width / 2) * 180) / Math.PI;
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    el.setPointerCapture(e.pointerId);
    el.focus({ preventScroll: true });
    el.dataset.held = '';
    last = { x: e.clientX, y: e.clientY, a: angleAt(e) };
    raw = d1.panel[id];
    if (!big || d1.running || player.patch) return;
    // a finger may be about to scroll, so the note waits a moment to see which it is
    // the page is silent until the visitor asks for sound; the switch shows where it is
    if (!player.wish) document.dispatchEvent(new Event('ask'));
    if (!player.awake) return;
    if (e.pointerType === 'mouse') player.hold();
    else
      wait = window.setTimeout(() => {
        player.hold();
      }, 110);
  });
  el.addEventListener('pointermove', (e) => {
    if (!last) return;
    const a = angleAt(e);
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    if (e.pointerType !== 'mouse') raw += dx / Math.max(150, innerWidth * (big ? 0.8 : 0.5));
    else if (big) raw += wrap(a - last.a) / span;
    else raw += (dx - dy) / 190;
    // the hand may go on while the knob sits in its zero; it takes over again from there
    if (big && d1.seated) raw = d1.panel[id];
    raw = Math.min(1, Math.max(0, raw));
    last = { x: e.clientX, y: e.clientY, a };
    const was = d1.panel[id];
    d1.turn(id, raw);
    // a switch falls from one place into the next, a knob only glides
    if (was !== d1.panel[id] && !big && STOPS[id]) touch('notch');
  });
  const end = (): void => {
    if (!last) return;
    last = null;
    delete el.dataset.held;
    clearTimeout(wait);
    if (!big) return;
    player.release();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
  el.addEventListener('dblclick', () => {
    d1.turn(id, START[id]);
  });
  el.addEventListener('keydown', (e) => {
    const n = STOPS[id];
    const step = n ? 1 / (n - 1) : 0.02;
    const page = n && n < 10 ? step : 0.1;
    const by: Record<string, number> = {
      ArrowUp: step,
      ArrowRight: step,
      ArrowDown: -step,
      ArrowLeft: -step,
      PageUp: page,
      PageDown: -page,
      Home: -2,
      End: 2,
    };
    const d = by[e.key];
    if (d === undefined) return;
    e.preventDefault();
    d1.turn(id, d1.panel[id] + d);
  });
}

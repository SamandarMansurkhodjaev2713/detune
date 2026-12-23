/** Where the camera stands. Lengths in metres, angles in degrees; azimuth 0 is the player's side. */
export interface Shot {
  at: [number, number, number];
  az: number;
  el: number;
  /** The width and height that must fit in the window at the target. */
  w: number;
  h: number;
  /** Shift of the picture, in parts of the window. */
  sx: number;
  sy: number;
  /** 0 assembled, 1 apart. */
  apart: number;
  /** Printed area on the paper: x0, z0, x1, z1. */
  rect: [number, number, number, number];
  /** Width of a printed line, 0 is clean paper. */
  ink: number;
  /** 0 upright lines, 1 rings, 2 level lines. */
  mode: number;
}
const FAR = 3;
const base: Shot = {
  at: [0, 0.015, 0],
  az: 0,
  el: 45,
  w: 0.46,
  h: 0.3,
  sx: 0,
  sy: 0,
  apart: 0,
  rect: [-FAR, -FAR, FAR, -0.18],
  ink: 0.5,
  mode: 0,
};
const s = (o: Partial<Shot>): Shot => ({ ...base, ...o });

export type ShotName =
  | 'hero'
  | 'play'
  | 'filter'
  | 'envelope'
  | 'sequence'
  | 'apart'
  | 'back'
  | 'zero'
  | 'order'
  | 'patches'
  | 'specs'
  | 'lost';

export const WIDE: Record<ShotName, Shot> = {
  hero: s({ at: [0, 0, -0.0784], el: 90, w: 0.4, h: 0.284, rect: [-FAR, -FAR, FAR, -0.1402] }),
  // high enough for the names above the knobs to be read over them; the same goes for every working view
  play: s({
    at: [0, 0.012, 0],
    az: -21,
    el: 50,
    w: 0.54,
    h: 0.3,
    sx: 0.11,
    sy: 0.06,
    rect: [-0.36, -0.42, 0.62, 0.02],
  }),
  filter: s({
    at: [0.091, 0.028, -0.03],
    az: 12,
    el: 52,
    w: 0.25,
    h: 0.166,
    sx: 0.2,
    sy: 0.02,
    rect: [-FAR, -FAR, FAR, -0.1],
    mode: 1,
  }),
  envelope: s({
    at: [0, 0.03, 0.05],
    el: 58,
    w: 0.4,
    h: 0.2,
    rect: [-FAR, -FAR, FAR, -0.2],
    mode: 2,
  }),
  sequence: s({
    at: [0, 0.02, 0.005],
    el: 54,
    w: 0.44,
    h: 0.17,
    sy: -0.07,
    rect: [-FAR, -FAR, FAR, -0.12],
    mode: 2,
  }),
  apart: s({
    at: [0, 0.085, 0],
    az: -29,
    el: 21,
    w: 0.7,
    h: 0.4,
    sx: 0.19,
    sy: 0.03,
    apart: 1,
    ink: 0,
  }),
  back: s({
    at: [0, 0.012, -0.05],
    az: 158,
    el: 19,
    w: 0.44,
    h: 0.17,
    sx: 0,
    sy: -0.13,
    rect: [-FAR, 0.3, FAR, FAR],
    ink: 0.5,
    mode: 0,
  }),
  zero: s({
    at: [0, 0, 0],
    el: 90,
    w: 0.57,
    h: 0.33,
    sx: -0.155,
    rect: [-FAR, -FAR, FAR, -0.113],
  }),
  order: s({
    at: [0, 0.01, 0],
    az: -26,
    el: 36,
    w: 0.79,
    h: 0.4,
    sx: -0.24,
    rect: [-0.9, -0.7, 0.45, -0.05],
    mode: 0,
  }),
  // half a window is taller than it is wide, so the instrument stands on its side and is seen whole
  patches: s({
    at: [0, 0.01, 0],
    az: -98,
    el: 64,
    w: 0.42,
    h: 0.5,
    sx: 0.27,
    rect: [-FAR, -0.6, FAR, -0.13],
    mode: 2,
  }),
  specs: s({ at: [0, 0, 0], az: -90, el: 90, w: 0.42, h: 0.5, sx: 0.27, ink: 0 }),
  lost: s({ at: [0, 0, -1.2], el: 90, w: 0.4, h: 0.25, rect: [-FAR, -FAR, FAR, -0.3] }),
};
/** On a phone the instrument stands on its side, so it is as tall as the screen. */
export const TALL: Record<ShotName, Shot> = {
  hero: s({ at: [-0.02, 0, -0.05], el: 90, w: 0.086, h: 0.186, rect: [-FAR, -FAR, FAR, -0.117] }),
  play: s({
    at: [0, 0.01, 0],
    az: -90,
    el: 66,
    w: 0.24,
    h: 0.585,
    sy: 0.082,
    rect: [-FAR, -0.3, FAR, -0.106],
    ink: 0.5,
    mode: 2,
  }),
  filter: s({
    at: [0.091, 0.028, -0.03],
    az: 8,
    el: 54,
    w: 0.142,
    h: 0.2,
    sy: 0.24,
    rect: [-FAR, -FAR, FAR, -0.1],
    mode: 1,
  }),
  envelope: s({ at: [0, 0.03, 0.03], el: 60, w: 0.4, h: 0.3, sy: -0.2, ink: 0 }),
  sequence: s({
    at: [0, 0.02, 0.0],
    el: 58,
    w: 0.41,
    h: 0.3,
    sy: -0.235,
    ink: 0,
    rect: [-FAR, -FAR, FAR, -0.12],
    mode: 2,
  }),
  apart: s({ at: [0, 0.085, 0], az: -32, el: 24, w: 0.5, h: 0.62, sy: 0.12, apart: 1, ink: 0 }),
  back: s({
    at: [0, 0.012, -0.06],
    az: 160,
    el: 26,
    w: 0.4,
    h: 0.3,
    sy: -0.13,
    rect: [-FAR, 0.24, FAR, FAR],
    mode: 0,
  }),
  zero: s({ at: [-0.02, 0, -0.086], el: 90, w: 0.12, h: 0.26, rect: [-FAR, -FAR, FAR, -0.093] }),
  order: s({
    at: [0, 0.01, 0],
    az: -26,
    el: 36,
    w: 0.46,
    h: 0.3,
    sy: -0.27,
    rect: [-FAR, -FAR, FAR, -0.12],
    ink: 0,
  }),
  patches: s({ at: [0, 0.01, 0], el: 62, w: 0.42, h: 0.3, sy: -0.27, ink: 0 }),
  specs: s({ at: [0, 0, 0], el: 90, w: 0.41, h: 0.3, sy: -0.27, ink: 0 }),
  lost: s({ at: [0, 0, -1.2], el: 90, w: 0.12, h: 0.26, rect: [-FAR, -FAR, FAR, -0.3] }),
};

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export function mix(a: Shot, b: Shot, k: number): Shot {
  // always a copy: the director adds to the angles
  if (k <= 0) return { ...a, at: [...a.at] };
  if (k >= 1) return { ...b, at: [...b.at] };
  const list = <T extends number[]>(x: T, y: T): T => x.map((v, i) => lerp(v, y[i] ?? v, k)) as T;
  const o = { ...a, at: list(a.at, b.at), rect: list(a.rect, b.rect), mode: a.mode };
  for (const f of ['az', 'el', 'w', 'h', 'sx', 'sy', 'apart', 'ink'] as const)
    o[f] = lerp(a[f], b[f], k);
  return o;
}

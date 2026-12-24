import raw from '../content/layout.json';
import { type Shot, type ShotName, TALL, WIDE } from '../gl/shots';
import { FACE } from '../state/layout';

/**
 * The line plate: the instrument as its panel drawing, millimetres from the middle. It is on the page from
 * the first paint, stands exactly where the model will be, and the roller replaces it with the real thing.
 * On the first screen style sheets know the place; elsewhere it is worked out from the shot of the page.
 * `over` is what lies on the drawing, under the red pointer that looks for the pitch.
 */
export function draft(shot?: ShotName, over = ''): string {
  // the numbers of the camera, for the same picture in CSS: `t` is the phone
  const seen = (o: Shot, t: string): string =>
    Object.entries({
      w: o.w,
      h: o.h,
      sx: o.sx,
      sy: o.sy,
      az: `${o.az}deg`,
      el: `${90 - o.el}deg`,
      up: +(FACE - o.at[1]).toFixed(4),
    })
      .map(([k, v]) => `--${t}${k}:${v}`)
      .join(';');
  const place = shot ? ` far" style="${seen(WIDE[shot], 'w-')};${seen(TALL[shot], 't-')}` : '';
  const box = (x: number, y: number, w: number, h: number, r = 0): string =>
    `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${r}"/>`;
  const round = (x: number, y: number, r: number): string =>
    `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  let hunt = '';
  const knobs = raw.K.map((k) => {
    const [x, y] = [k.x - 170, k.y - 88];
    const a = (k.a * Math.PI) / 180;
    const at = (q: number): string =>
      `${(x + k.r * q * Math.sin(a)).toFixed(1)} ${(y - k.r * q * Math.cos(a)).toFixed(1)}`;
    if (k.n === 'DETUNE') hunt = `<path class="hunt" d="M${at(0.35)}L${at(0.7)}"/>`;
    return `${round(x, y, k.r * 1.07)}${round(x, y, k.r * (k.r > 20 ? 0.9 : 0.72))}<path d="M${at(0.35)}L${at(0.7)}"/>`;
  }).join('');
  const keys = raw.S.map((k) => box(+(k.x - 170).toFixed(1), k.y - 88, 14.5, 14.5, 2.5)).join('');
  const word = (x: number, y: number, size: number, text: string): string =>
    `<text x="${x - 170}" y="${y - 88}" font-size="${size}">${text}</text>`;
  return `<div class="draft${place}" aria-hidden="true"><svg viewBox="-210 -100 420 200"><g fill="none" stroke="currentColor">
${box(-179.5, 0, 17, 190, 2)}${box(179.5, 0, 17, 190, 2)}${box(0, 0, 336, 173.5, 1)}
<path d="M-154-66.5H-69M30-66.5H152M-154-14.5H-69M30-14.5H152M-154 43H152"/>${knobs}${keys}</g>
<g fill="currentColor">${word(133, 15.4, 13, 'D–1')}${word(16, 18.4, 5.8, 'Voice A')}${word(16, 70.4, 5.8, 'Voice B')}${word(200, 18.4, 5.8, 'Filter')}${word(200, 70.4, 5.8, 'Envelope')}</g></svg>${over}<svg viewBox="-210 -100 420 200"><g fill="none">${hunt}</g></svg></div>`;
}

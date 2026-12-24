import { CanvasTexture, LinearFilter, RedFormat } from 'three';

/** The atlas: four figures in a row, four rows, one to sixteen. */
const W = 512;
const H = 256;

/** The numbers of the sixteen steps, drawn once by the type of the page. The paper prints them large. */
export function figures(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = W * 4;
  c.height = H * 4;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fontStretch = 'ultra-expanded';
    g.font = '900 236px Anybody, Arial Black, sans-serif';
    for (let i = 0; i < 16; i++) {
      const text = String(i + 1);
      const m = g.measureText(text);
      const wide = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const high = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      g.save();
      g.translate(W * ((i % 4) + 0.5), H * (Math.floor(i / 4) + 0.5));
      // every number fills its field, the way a stencil is cut
      const k = (H - 28) / high;
      g.scale(Math.min((W - 28) / wide, k * 1.25), k);
      g.fillText(
        text,
        (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
        high / 2 - m.actualBoundingBoxDescent,
      );
      g.restore();
    }
  }
  const t = new CanvasTexture(c);
  t.format = RedFormat;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = LinearFilter;
  return t;
}

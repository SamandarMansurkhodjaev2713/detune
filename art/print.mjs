// The front panel print and the packing of everything the page loads.
//   node art/print.mjs     reads .work/raw.glb and .work/ao-*.pgm made by d1_real.py
//   node art/print.mjs ao  packs the occlusion maps only
// Ink is stored by plate, not by colour: red channel is the black plate, green is the red plate.
// Two channels take half the video memory and the site can still ink the panel as it likes.
import { chromium } from '@playwright/test';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { readFileSync, writeFileSync } from 'node:fs';

const { K, S } = JSON.parse(readFileSync(new URL('d1.json', import.meta.url), 'utf8'));
const font = readFileSync('public/fonts/anybody.woff2').toString('base64');
const SPAN = { WAVE: 100, OCTAVE: 180 };
const COUNT = { WAVE: 3, OCTAVE: 5, DETUNE: 51 };
const line = (cx, cy, r, len, deg, w) => {
  const a = ((deg - 90) * Math.PI) / 180;
  const p = (q) => `${cx + q * Math.cos(a)} ${cy + q * Math.sin(a)}`;
  return `<path d="M${p(r)}L${p(r + len)}" stroke-width="${w}"/>`;
};
const at = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
};
const GLYPH = ['M-1.6 .8L0-.9L1.6 .8', 'M-1.6 .9L1.4-.9V.9', 'M-1.6 .9V-.9H.1V.9H1.6'];
let ticks = '';
let words = '';
for (const q of K) {
  const big = q.r > 20;
  const n = COUNT[q.n] ?? 11;
  const span = SPAN[q.n] ?? 270;
  for (let i = 0; i < n; i++) {
    const deg = -span / 2 + (span * i) / (n - 1);
    const long = big ? (i % 10 === 0 ? 4.4 : i % 5 === 0 ? 3.2 : 1.8) : 1.7;
    ticks += line(q.x, q.y, q.r + (big ? 2.6 : 2), long, deg, big && i % 10 === 0 ? 0.55 : 0.32);
    const [x, y] = at(q.x, q.y, q.r + (big ? 11 : 6.2), deg);
    if (q.n === 'WAVE')
      ticks += `<path d="${GLYPH[i]}" transform="translate(${x} ${y})" stroke-width=".42"/>`;
    if (q.n === 'OCTAVE')
      words += `<text x="${x}" y="${y + 1.1}" font-size="3.3">${['−2', '−1', '0', '1', '2'][i]}</text>`;
    if (big && i % 10 === 0)
      words += `<text x="${x}" y="${y + 1.7}" font-size="5.2" font-weight="650">${i}</text>`;
  }
  const y = q.y + (big ? 49 : 17.2);
  words += big
    ? `<text x="${q.x}" y="${y}" font-size="6" font-weight="800" style="font-stretch:140%">DETUNE</text>`
    : `<text x="${q.x}" y="${y + 0.6}" font-size="4.3" font-weight="600">${q.n[0] + q.n.slice(1).toLowerCase()}</text>`;
}
const steps = S.map(
  (k, i) => `<text x="${k.x}" y="${k.y + 13.2}" font-size="3.9" font-weight="600">${i + 1}</text>`,
).join('');
const head = (x, y, t) =>
  `<text x="${x}" y="${y}" font-size="5.8" font-weight="800" text-anchor="start" style="font-stretch:130%">${t}</text>`;
const rules = '<path d="M16 21.5H101M200 21.5H322M16 73.5H101M200 73.5H322M16 131H322" stroke-width=".55"/>';
const logo = (dx) =>
  `<text x="${150 + dx}" y="${15.4 + dx * 0.2}" font-size="13" font-weight="900" style="font-stretch:150%">D–1</text>`;
const plate = (fill, inner) => `<g fill="${fill}" stroke="none" text-anchor="middle">${inner}</g>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="2115" viewBox="2 1.25 336 173.5" style="font-family:P;isolation:isolate">
<g stroke="#f00" fill="none" stroke-linecap="butt">${ticks}${rules}</g>
${plate('#f00', words + steps + logo(0) + head(16, 18.4, 'Voice A') + head(200, 18.4, 'Filter') + head(200, 70.4, 'Envelope') + head(16, 128, 'Sequence'))}
<g style="mix-blend-mode:screen">${plate('#0f0', logo(1.5) + head(16, 70.4, 'Voice B'))}</g></svg>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 4096, height: 2115 } });
await page.setContent(
  `<style>@font-face{font-family:P;src:url(data:font/woff2;base64,${font});font-weight:100 900;font-stretch:50% 150%}body{margin:0;background:#000}</style>${svg}`,
);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
const png = (await page.screenshot({ type: 'png' })).toString('base64');
const webp = (src, w, h, quality) =>
  page.evaluate(
    async ([src, w, h, quality]) => {
      const i = new Image();
      i.src = src;
      await i.decode();
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(i, 0, 0, w, h);
      const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
      let s = '';
      for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode(...b.subarray(k, k + 8192));
      return btoa(s);
    },
    [src, w, h, quality],
  );
const save = (name, b64) => {
  writeFileSync(`public/models/${name}`, Buffer.from(b64, 'base64'));
  console.log(name, Math.round((b64.length * 0.75) / 1024), 'KB');
};
const onlyAo = process.argv[2] === 'ao';
if (!onlyAo) {
  save('print.webp', await webp(`data:image/png;base64,${png}`, 4096, 2115, 1));
  save('print-s.webp', await webp(`data:image/png;base64,${png}`, 2048, 1058, 1));
}
// The bake is a third of a millimetre a pixel, and the last half millimetre is what makes a knob stand on the
// panel and not over it. So the line of contact is worked out from the drawing and laid over the bake twice as fine.
const touch = (d) => (d <= 0 ? 0.3 : 1 - 0.52 * Math.exp(-d / 0.5) - 0.16 * Math.exp(-d / 2.4));
const contact = (x, y) => {
  let v = 1;
  for (const k of K) v = Math.min(v, touch(Math.hypot(x - k.x, y - k.y) - k.r * (k.r > 20 ? 1 : 1.07)));
  for (const k of S) {
    const [a, b] = [Math.abs(x - k.x) - 6.2, Math.abs(y - k.y) - 6.2];
    v = Math.min(v, touch(Math.hypot(Math.max(a, 0), Math.max(b, 0)) - 1.15));
  }
  for (const a of [10, 330]) for (const b of [8, 168]) v = Math.min(v, touch(Math.hypot(x - a, y - b) - 3.6));
  return v;
};
for (const n of ['panel', 'floor', 'board']) {
  const f = readFileSync(`.work/ao-${n}.pgm`);
  const m = /^P5 (\d+) (\d+) 255\n/.exec(f.subarray(0, 32).toString('latin1'));
  const [w0, h0] = [Number(m[1]), Number(m[2])];
  const fine = n === 'panel' ? 2 : 1;
  const [w, h] = [w0 * fine, h0 * fine];
  const was = (x, y) => f[m[0].length + Math.min(h0 - 1, Math.max(0, y)) * w0 + Math.min(w0 - 1, Math.max(0, x))];
  const value = (x, y) => {
    if (fine === 1) return was(x, y);
    const [u, v] = [(x + 0.5) / 2 - 0.5, (y + 0.5) / 2 - 0.5];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - j];
    const soft = (was(i, j) * (1 - s) + was(i + 1, j) * s) * (1 - t) + (was(i, j + 1) * (1 - s) + was(i + 1, j + 1) * s) * t;
    // the map covers 340 by 176 mm, the drawing starts in the same corner
    return Math.round(soft * contact(((x + 0.5) / w) * 340, ((y + 0.5) / h) * 176));
  };
  // a bitmap header is all it takes to make the grey map readable by an image element
  const row = (w * 3 + 3) & ~3;
  const bmp = Buffer.alloc(54 + row * h);
  bmp.write('BM');
  bmp.writeUInt32LE(bmp.length, 2);
  bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(w, 18);
  bmp.writeInt32LE(-h, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(24, 28);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) bmp.fill(value(x, y), 54 + y * row + x * 3, 57 + y * row + x * 3);
  save(`ao-${n}.webp`, await webp(`data:image/bmp;base64,${bmp.toString('base64')}`, w, h, 0.9));
}
await browser.close();
if (onlyAo) process.exit();

// Geometry: 16 bit positions and normals, meshopt streams
await MeshoptEncoder.ready;
const raw = readFileSync('.work/raw.glb');
const jl = raw.readUInt32LE(12);
const g = JSON.parse(raw.subarray(20, 20 + jl).toString());
const bin = raw.subarray(28 + jl);
const read = (i) => {
  const a = g.accessors[i];
  const v = g.bufferViews[a.bufferView];
  const o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const n = a.count * { SCALAR: 1, VEC3: 3 }[a.type];
  const T = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
  return new T(bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + n * T.BYTES_PER_ELEMENT));
};
const views = [];
const accessors = [];
const chunks = [];
let packed = 0;
let plain = 0;
const push = (data, count, stride, mode, accessor) => {
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const enc = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
  const pad = (4 - (enc.length % 4)) % 4;
  views.push({
    buffer: 1,
    byteOffset: plain,
    byteLength: bytes.length,
    ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }),
    extensions: {
      EXT_meshopt_compression: { buffer: 0, byteOffset: packed, byteLength: enc.length, byteStride: stride, count, mode },
    },
  });
  chunks.push(Buffer.from(enc), Buffer.alloc(pad));
  packed += enc.length + pad;
  plain += (bytes.length + 3) & ~3;
  accessors.push({ bufferView: views.length - 1, count, ...accessor });
  return accessors.length - 1;
};
let faces = 0;
const nodes = [];
const meshes = g.nodes.map((node) => {
  const mesh = g.meshes[node.mesh];
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  for (const p of mesh.primitives) {
    const a = g.accessors[p.attributes.POSITION];
    a.min.forEach((v, i) => (lo[i] = Math.min(lo[i], v)));
    a.max.forEach((v, i) => (hi[i] = Math.max(hi[i], v)));
  }
  const mid = lo.map((v, i) => (v + hi[i]) / 2);
  const half = Math.max(...lo.map((v, i) => (hi[i] - v) / 2));
  nodes.push({ name: node.name, mesh: nodes.length, translation: mid, scale: [half, half, half] });
  return {
    name: node.name,
    primitives: mesh.primitives.map((p) => {
      const idx = new Uint32Array(read(p.indices));
      const pos = read(p.attributes.POSITION);
      const nor = read(p.attributes.NORMAL);
      const [remap, count] = MeshoptEncoder.reorderMesh(idx, true, true);
      const P = new Int16Array(count * 4);
      const N = new Int16Array(count * 4);
      for (let i = 0; i < remap.length; i++) {
        const j = remap[i];
        if (j === 0xffffffff) continue;
        for (let k = 0; k < 3; k++) {
          P[j * 4 + k] = Math.round(((pos[i * 3 + k] - mid[k]) / half) * 32767);
          // ten bits of direction are plenty for this size and pack twice as well
          N[j * 4 + k] = Math.round(nor[i * 3 + k] * 511) * 64;
        }
      }
      faces += idx.length / 3;
      const short = count < 65536;
      return {
        indices: push(short ? new Uint16Array(idx) : idx, idx.length, short ? 2 : 4, 'TRIANGLES', {
          componentType: short ? 5123 : 5125,
          type: 'SCALAR',
        }),
        attributes: {
          POSITION: push(P, count, 8, 'ATTRIBUTES', {
            componentType: 5122,
            normalized: true,
            type: 'VEC3',
            min: [0, 1, 2].map((k) => Math.max(-1, (lo[k] - mid[k]) / half)),
            max: [0, 1, 2].map((k) => Math.min(1, (hi[k] - mid[k]) / half)),
          }),
          NORMAL: push(N, count, 8, 'ATTRIBUTES', { componentType: 5122, normalized: true, type: 'VEC3' }),
        },
        material: p.material,
      };
    }),
  };
});
const ext = ['EXT_meshopt_compression', 'KHR_mesh_quantization'];
const out = {
  asset: { version: '2.0', generator: 'art/print.mjs' },
  extensionsUsed: ext,
  extensionsRequired: ext,
  scene: 0,
  scenes: [{ nodes: nodes.map((_, i) => i) }],
  nodes,
  meshes,
  materials: g.materials.map((m) => ({ name: m.name })),
  accessors,
  bufferViews: views,
  buffers: [
    { byteLength: packed },
    { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } },
  ],
};
let json = Buffer.from(JSON.stringify(out));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const h = Buffer.alloc(20);
h.write('glTF');
h.writeUInt32LE(2, 4);
h.writeUInt32LE(28 + json.length + packed, 8);
h.writeUInt32LE(json.length, 12);
h.write('JSON', 16);
const h2 = Buffer.alloc(8);
h2.writeUInt32LE(packed, 0);
h2.write('BIN\0', 4);
const glb = Buffer.concat([h, json, h2, ...chunks]);
writeFileSync('public/models/d1.glb', glb);
console.log('d1.glb', Math.round(glb.length / 1024), 'KB,', faces, 'triangles');

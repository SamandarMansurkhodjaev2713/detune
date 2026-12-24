// The model, in three files: what the first screen shows, the case under it, and the two boards inside.
//   node art/pack.mjs   reads .work/raw.glb made by d1_real.py
// 16 bit positions and normals, meshopt streams.
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { readFileSync, writeFileSync } from 'node:fs';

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
const pack = (file, names) => {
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
const meshes = g.nodes
  .filter((node) => names.includes(node.name))
  .map((node) => {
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
  asset: { version: '2.0', generator: 'art/pack.mjs' },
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
writeFileSync(`public/models/${file}`, glb);
console.log(file, Math.round(glb.length / 1024), 'KB,', faces, 'triangles');
};
pack('d1.glb', ['panel', 'cheek', 'dial', 'knob', 'key']);
pack('d1-case.glb', ['tray']);
pack('d1-in.glb', ['board']);

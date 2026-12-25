import {
  BufferAttribute,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bring } from './files';

/** One material's share of a part. */
export interface Piece {
  name: string;
  geometry: BufferGeometry;
}
interface Pack {
  nodes: { name: string; mesh: number; translation: [number, number, number]; scale: number[] }[];
  meshes: {
    primitives: {
      indices: number;
      attributes: { POSITION: number; NORMAL: number };
      material: number;
    }[];
  }[];
  materials: { name: string }[];
  accessors: { bufferView: number; count: number; componentType: number }[];
  bufferViews: {
    extensions: {
      EXT_meshopt_compression: {
        byteOffset: number;
        byteLength: number;
        byteStride: number;
        count: number;
        mode: string;
      };
    };
  }[];
}
/** Lets the page answer between two steps of loading. */
export const breath = (): Promise<void> => new Promise((done) => setTimeout(done));
/**
 * The same for work of the graphics card, which would pile up behind the main thread: a frame goes out in between.
 * A tab nobody sees has no frames, so there it goes on by the clock.
 */
export const frame = (): Promise<void> =>
  new Promise((done) => {
    const late = setTimeout(done, 60);
    requestAnimationFrame(() => {
      clearTimeout(late);
      setTimeout(done);
    });
  });

/**
 * Reads the file art/print.mjs has packed: a glTF with one kind of buffer in it. A general loader is ten times
 * longer than the few lines this needs, and would do all of it in one go. Unpacking happens in a worker.
 */
export async function model(url: string): Promise<Map<string, Piece[]>> {
  try {
    MeshoptDecoder.useWorkers(1);
  } catch {
    // no workers here: it unpacks in place
  }
  const data = await (await bring(url)).arrayBuffer();
  const length = new DataView(data).getUint32(12, true);
  const pack = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, length))) as Pack;
  const bytes = new Uint8Array(data, 28 + length);
  const open = async (i: number): Promise<ArrayBuffer> => {
    const view = pack.bufferViews[pack.accessors[i]?.bufferView ?? -1];
    if (!view) throw new Error('model');
    const e = view.extensions.EXT_meshopt_compression;
    const from = bytes.subarray(e.byteOffset, e.byteOffset + e.byteLength);
    const got = await MeshoptDecoder.decodeGltfBufferAsync(e.count, e.byteStride, from, e.mode);
    return got.buffer as ArrayBuffer;
  };
  const parts = new Map<string, Piece[]>();
  for (const { name, mesh, translation: at, scale } of pack.nodes) {
    const list = await Promise.all(
      (pack.meshes[mesh]?.primitives ?? []).map(async (p): Promise<Piece> => {
        const [index, position, normal] = await Promise.all([
          open(p.indices),
          open(p.attributes.POSITION),
          open(p.attributes.NORMAL),
        ]);
        const g = new BufferGeometry();
        // real metres, so the shaders can measure
        const packed = new Int16Array(position);
        const metres = new Float32Array((packed.length / 4) * 3);
        const unit = (scale[0] ?? 1) / 32767;
        for (let i = 0, j = 0; i < packed.length; i += 4) {
          metres[j++] = (packed[i] ?? 0) * unit + at[0];
          metres[j++] = (packed[i + 1] ?? 0) * unit + at[1];
          metres[j++] = (packed[i + 2] ?? 0) * unit + at[2];
        }
        g.setAttribute('position', new BufferAttribute(metres, 3));
        const directions = new InterleavedBuffer(new Int16Array(normal), 4);
        g.setAttribute('normal', new InterleavedBufferAttribute(directions, 3, 0, true));
        const short = pack.accessors[p.indices]?.componentType === 5123;
        g.setIndex(new BufferAttribute(short ? new Uint16Array(index) : new Uint32Array(index), 1));
        g.computeBoundingSphere();
        return { name: pack.materials[p.material]?.name ?? '', geometry: g };
      }),
    );
    parts.set(name, list);
    await breath();
  }
  MeshoptDecoder.useWorkers(0);
  return parts;
}

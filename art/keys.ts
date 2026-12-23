/**
 * The buttons and sliders of the page are parts of the D-1: the same profile, the same plastic, the same
 * window light as the model, looked at from straight above. Drawn once at eight pixels in a millimetre; the
 * page stretches the middle of a key with border-image. Run by art/keys.mjs.
 */
import {
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Mesh,
  NeutralToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  Scene,
  WebGLRenderer,
} from 'three';
import { MOULD, RED, surface, WORN } from '../src/gl/materials';
import { room } from '../src/gl/room';

const PX = 8;
const OVER = 4;
type Ring = [number, number, number][];

function solid(rings: Ring[], close: boolean): BufferGeometry {
  const n = rings[0]?.length ?? 0;
  const at = rings.flat(2);
  const face: number[] = [];
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b] = [k * n, (k + 1) * n];
      face.push(a + i, b + j, a + j, a + i, b + i, b + j);
    }
  if (close) {
    const top = rings.at(-1) ?? [];
    at.push(0, top[0]?.[1] ?? 0, 0);
    const c = rings.length * n;
    for (let i = 0; i < n; i++) face.push((rings.length - 1) * n + i, c, (rings.length - 1) * n + ((i + 1) % n));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.setIndex(face);
  g.computeVertexNormals();
  return g;
}
/** Half width, half depth, corner, height. Millimetres in, metres out. */
const ring = (w: number, h: number, r: number, y: number): Ring => {
  const out: Ring = [];
  for (const [x, z, from] of [
    [w - r, h - r, 0],
    [r - w, h - r, 90],
    [r - w, r - h, 180],
    [w - r, r - h, 270],
  ] as const)
    for (let i = 0; i <= 16; i++) {
      const a = ((from + (90 * i) / 16) * Math.PI) / 180;
      out.push([(x + r * Math.cos(a)) / 1000, y / 1000, (z + r * Math.sin(a)) / 1000]);
    }
  return out;
};
/** The key of the panel, wider: the same rim, the same shallow dish for the finger. */
const key = (w: number, h: number): BufferGeometry =>
  solid(
    (
      [
        [0, -3, 1.9],
        [0, 2.2, 1.9],
        [0.04, 2.8, 1.9],
        [0.12, 3.3, 1.88],
        [0.28, 3.85, 1.82],
        [0.5, 4.25, 1.75],
        [0.85, 4.52, 1.66],
        [1.2, 4.64, 1.55],
        [1.6, 4.66, 1.45],
        [2.1, 4.58, 1.3],
        [2.9, 4.45, 1.2],
        [3.8, 4.36, 1.1],
        [4.9, 4.31, 1],
        [6, 4.3, 0.9],
      ] as const
    ).map(([d, y, r]) => ring(w - d, h - d, r, y)),
    true,
  );
/** A slider cap: high ends to push against, a ribbed saddle between them. */
const cap = (hw: number, hh: number): BufferGeometry => {
  const nx = 220;
  const nz = 120;
  const at: number[] = [];
  const face: number[] = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = -hw + (2 * hw * i) / nx;
      const z = -hh + (2 * hh * j) / nz;
      const t = Math.abs(x) / hw;
      const edge = Math.min(hw - Math.abs(x), hh - Math.abs(z));
      const r = 0.75;
      const round = edge < r ? r - Math.sqrt(Math.max(0, r * r - (r - edge) ** 2)) : 0;
      const rib = t > 0.3 && t < 0.84 ? 0.13 * (0.5 - 0.5 * Math.cos((x * 2 * Math.PI) / 0.62)) : 0;
      at.push(x / 1000, (4.6 + 2.6 * t ** 2.2 - round * 1.5 - rib) / 1000, z / 1000);
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      face.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.setIndex(face);
  g.computeVertexNormals();
  return g;
};

const gl = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
gl.setClearColor(0, 0);
gl.toneMapping = NeutralToneMapping;
// the shader of the site expects a shadow map, and the ribs of a cap do shade each other
gl.shadowMap.enabled = true;
gl.shadowMap.type = PCFShadowMap;
const scene = new Scene();
scene.environment = room(gl);
scene.environmentIntensity = 0.62;
const sun = new DirectionalLight('#fffdfa', 1.7);
sun.position.set(-0.62, 0.78, -0.5);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(2048);
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.0001;
Object.assign(sun.shadow.camera, { left: -0.02, right: 0.02, top: 0.02, bottom: -0.02, near: 0.5, far: 1.6 });
scene.add(sun);

interface Look {
  color: string;
  line?: string;
  /** How far the part has gone down into its hole, millimetres. */
  down?: number;
  /** A pressed red key has its lamp on, as on the panel while the sequencer passes it. */
  lamp?: boolean;
}
function shoot(g: BufferGeometry, w: number, h: number, pad: number, corner: number, o: Look, hole: boolean): string {
  const down = o.down ?? 0;
  const material = surface({
    key: `part${o.line ?? ''}${o.lamp ? 'lit' : ''}`,
    color: new Color(o.color),
    roughness: 0.42,
    rough: WORN,
    bump: MOULD,
    tint: o.line
      ? `float l=1.-smoothstep(.00026,.00032,abs(vL.x));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${o.line}),l);`
      : '',
    glow: o.lamp ? 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.62,.9,.7)*smoothstep(.0072,.002,abs(vL.z));' : '',
    // light has less way in where the rim goes under the panel
    shade: o.line ? 'ao=1.;' : `ao=mix(.3,1.,smoothstep(${(0.0006 + down / 1000).toFixed(4)},${(0.0046 + down / 2600).toFixed(4)},vL.y));`,
  });
  const mesh = new Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  const [fw, fh] = [w + pad, h + pad];
  const camera = new OrthographicCamera(-fw / 1000, fw / 1000, fh / 1000, -fh / 1000, 0.01, 1);
  camera.position.y = 0.1;
  camera.up.set(0, 0, -1);
  camera.lookAt(0, 0, 0);
  gl.setPixelRatio(1);
  gl.setSize(2 * fw * PX * OVER, 2 * fh * PX * OVER, false);
  gl.render(scene, camera);
  const c = document.createElement('canvas');
  c.width = Math.round(2 * fw * PX);
  c.height = Math.round(2 * fh * PX);
  const q = c.getContext('2d');
  if (!q) throw new Error('canvas');
  const box = (grow: number, dx = 0, dy = 0): void => {
    q.beginPath();
    q.roundRect((pad - grow) * PX + dx, (pad - grow) * PX + dy, 2 * (w + grow) * PX, 2 * (h + grow) * PX, (corner + grow) * PX);
  };
  // the shadow falls away from the window, long when the key is up and hardly there when it is down
  const tall = hole ? 1 - down / 4.2 : 1.1;
  for (const [far, blur, dark] of [
    [0.7, 0.55, 0.3],
    [0.3, 0.25, 0.34],
  ] as const) {
    q.save();
    q.shadowColor = `rgba(24,22,20,${dark * tall})`;
    q.shadowBlur = blur * PX * 2;
    // the shape itself is drawn outside of the picture, only its shadow is wanted
    q.shadowOffsetX = 4000 + far * PX * tall;
    q.shadowOffsetY = far * PX * 0.85 * tall;
    q.fillStyle = '#000';
    box(0, -4000);
    q.fill();
    q.restore();
  }
  if (hole) {
    // the gap between the key and the panel
    q.fillStyle = '#0d0d0e';
    box(0.42);
    q.fill();
  }
  q.save();
  box(0.02);
  q.clip();
  q.imageSmoothingQuality = 'high';
  q.drawImage(gl.domElement, 0, 0, c.width, c.height);
  if (down) {
    // the edge of the panel now shades the rim on the window's side
    q.shadowColor = 'rgba(10,8,8,.55)';
    q.shadowBlur = 7;
    q.shadowOffsetX = 3;
    q.shadowOffsetY = 3;
    q.lineWidth = 3;
    q.strokeStyle = '#0d0d0e';
    box(0.16);
    q.stroke();
  }
  q.restore();
  scene.remove(mesh);
  material.dispose();
  return c.toDataURL('image/webp', 0.97);
}

const IVORY = '#f2f1ec';
const wide = key(15, 7.25);
const slider = cap(3.4, 5.5);
export const pictures: Record<string, string> = {};
for (const [name, color] of [
  ['white', IVORY],
  ['red', RED],
] as const) {
  pictures[`key-${name}`] = shoot(wide, 15, 7.25, 2, 1.9, { color }, true);
  pictures[`key-${name}-down`] = shoot(wide, 15, 7.25, 2, 1.9, { color, down: 2.6, lamp: name === 'red' }, true);
}
for (const [name, color, line] of [
  ['black', '#161617', '.86,.85,.82'],
  ['white', IVORY, '.01,.01,.01'],
  ['red', RED, '.86,.85,.82'],
] as const)
  pictures[`fader-${name}`] = shoot(slider, 3.4, 5.5, 2, 0.8, { color, line }, false);

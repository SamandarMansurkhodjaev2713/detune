import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  FloatType,
  Group,
  LinearFilter,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  RedFormat,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { d1 } from '../state/instrument';
import { angle, FACE, SPOTS, STEP_SPOTS } from '../state/layout';
import type { Knob } from '../state/params';
import {
  colour,
  FROM_ABOVE,
  INK,
  RED,
  type Side,
  surface,
  tex,
  wood,
  WOODS,
  type WoodUniforms,
  WORN,
} from './materials';

export interface Maps {
  print: Texture;
  aoPanel: Texture;
  aoBoard: Texture;
}
const WAVE_POINTS = 256;
const BOARD_Y = 0.017;
const TOP_AO = 'step(.6,vUp.y)';
const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** The D-1 itself: twenty kinds of part, placed from the panel drawing. */
export class Device {
  readonly root = new Group();
  private readonly knobs = new Map<Knob, Object3D>();
  private readonly keys: {
    mesh: Mesh;
    lit: number;
    down: number;
    glow: { value: number };
    body: Color;
  }[] = [];
  private readonly boards: Group[] = [];
  private readonly panel = new Group();
  private readonly tops = new Group();
  private readonly buttons = new Group();
  private readonly cheeks: Group[] = [];
  private readonly woodU: WoodUniforms = {
    uEarly: { value: new Color() },
    uLate: { value: new Color() },
  };
  private readonly boardShade = { value: 1 };
  private readonly signals: { map: DataTexture; on: { value: number } }[] = [];
  private readonly junk: (BufferGeometry | Material | Texture)[] = [];
  private side: Side | null = null;
  private readonly woodTo = [new Color(), new Color()];

  async load(url: string, maps: Maps): Promise<void> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const file = await loader.loadAsync(url);
    const parts = new Map<string, { geometry: BufferGeometry; name: string }[]>();
    for (const node of file.scene.children) {
      const list: { geometry: BufferGeometry; name: string }[] = [];
      node.traverse((o) => {
        if (o instanceof Mesh) {
          list.push({
            geometry: metres(o.geometry as BufferGeometry, node),
            name: (o.material as Material).name,
          });
        }
      });
      parts.set(node.name, list);
    }
    this.assemble(parts, maps);
    this.dress('walnut', true);
    this.pose(0);
  }

  private assemble(
    parts: Map<string, { geometry: BufferGeometry; name: string }[]>,
    maps: Maps,
  ): void {
    const kit = this.materials(maps);
    const make = (part: string, swap: Record<string, Material> = {}): Group => {
      const g = new Group();
      for (const { geometry, name } of parts.get(part) ?? []) {
        const m = new Mesh(geometry, swap[name] ?? kit[name]);
        m.castShadow = m.receiveShadow = true;
        g.add(m);
        this.junk.push(geometry);
      }
      return g;
    };
    for (const s of SPOTS) {
      const k = make(s.r > 0.02 ? 'dial' : 'knob');
      k.position.set(s.x, FACE, s.z);
      this.knobs.set(s.id, k);
      this.tops.add(k);
    }
    STEP_SPOTS.forEach((s) => {
      const glow = { value: 0 };
      const material = surface({
        key: 'key',
        roughness: 0.4,
        uniforms: { uGlow: glow },
        head: 'uniform float uGlow;',
        rough: WORN,
        shade: 'ao=mix(.3,1.,smoothstep(-.0005,.004,vL.y));',
        glow: 'totalEmissiveRadiance+=diffuseColor.rgb*uGlow*smoothstep(.0075,.001,length(vL.xz));',
      });
      const g = make('key', { key: material });
      g.position.set(s.x, FACE, s.z);
      this.buttons.add(g);
      const mesh = g.children[0] as Mesh;
      this.keys.push({ mesh, lit: 0, down: 0, glow, body: material.color });
      this.junk.push(material);
    });
    this.panel.add(make('panel'));
    for (const red of [false, true]) {
      const map = new DataTexture(
        new Float32Array(WAVE_POINTS),
        WAVE_POINTS,
        1,
        RedFormat,
        FloatType,
      );
      map.magFilter = map.minFilter = LinearFilter;
      map.needsUpdate = true;
      const on = { value: 0 };
      this.signals.push({ map, on });
      const copper = surface({
        key: 'copper',
        color: '#e0a84a',
        metalness: 1,
        roughness: 0.3,
        uniforms: { uWave: tex(map), uOn: on },
        head: 'uniform sampler2D uWave;uniform float uOn;',
        // current runs along the board: the wave itself, laid over the copper from left to right
        tint: `float v=texture2D(uWave,vec2(vL.x/.31+.5,.5)).r*uOn;
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.75*max(-v,0.)),vec3(1.,.97,.9),max(v,0.));`,
        glow: `float v=texture2D(uWave,vec2(vL.x/.31+.5,.5)).r*uOn;
          totalEmissiveRadiance+=vec3(1.,.86,.62)*pow(max(v,0.),1.5)*1.1;`,
      });
      const pcb = surface({
        key: 'pcb',
        color: red ? '#c92a12' : '#1c1d20',
        roughness: 0.4,
        uniforms: { uAo: tex(maps.aoBoard), uShade: this.boardShade },
        head: 'uniform sampler2D uAo;uniform float uShade;',
        rough: 'roughnessFactor+=(fbm(vL*140.)-.5)*.2;',
        shade: `ao=mix(1.,${FROM_ABOVE(0.32, 0.16)},${TOP_AO}*uShade);`,
      });
      this.junk.push(copper, pcb, map);
      this.boards.push(make('board', { gold: copper, pcb }));
    }
    const tray = make('tray');
    tray.add(this.labels());
    this.cheeks.push(make('cheek'), make('cheek'));
    if (this.cheeks[1]) this.cheeks[1].rotation.y = Math.PI;
    this.root.add(this.tops, this.buttons, this.panel, ...this.boards, tray, ...this.cheeks);
  }

  private materials(maps: Maps): Record<string, Material> {
    const plain = (color: string, roughness: number, metalness = 0): MeshStandardMaterial =>
      new MeshStandardMaterial({ color, roughness, metalness });
    const knobShade = 'ao=mix(.28,1.,smoothstep(0.,.0085,vL.y));';
    const kit: Record<string, Material> = {
      panel: surface({
        key: 'panel',
        color: '#e9e8e4',
        roughness: 0.5,
        uniforms: {
          uAo: tex(maps.aoPanel),
          uPrint: tex(maps.print),
          uInkC: { value: colour(INK) },
          uRedC: { value: colour(RED) },
          uShade: this.boardShade,
        },
        head: 'uniform sampler2D uAo,uPrint;uniform vec3 uInkC,uRedC;uniform float uShade;',
        tint: `vec2 i=texture2D(uPrint,vec2(vL.x/.336+.5,.5-vL.z/.1735)).rg*${TOP_AO};
          diffuseColor.rgb=mix(mix(diffuseColor.rgb,uRedC,i.g),uInkC,i.r);`,
        rough: `${WORN}roughnessFactor+=.12*texture2D(uPrint,vec2(vL.x/.336+.5,.5-vL.z/.1735)).r*${TOP_AO};`,
        shade: `ao=mix(1.,${FROM_ABOVE(0.34, 0.176)},${TOP_AO}*uShade);`,
      }),
      body: surface({
        key: 'body',
        color: '#e6e5e0',
        roughness: 0.52,
        rough: WORN,
        shade: `float in1=step(abs(vL.x),.1645)*step(abs(vL.z),.0825)*step(.003,vL.y);
          float wall=min(.164-abs(vL.x),.082-abs(vL.z));
          float inside=mix(.34,.8,smoothstep(0.,.05,wall))*mix(.6,1.,smoothstep(.004,.026,vL.y));
          ao=mix(mix(.5,1.,smoothstep(-.004,.014,vL.y)),inside,in1);`,
      }),
      knob: surface({
        key: 'knob',
        color: '#17171a',
        roughness: 0.46,
        rough: WORN,
        shade: knobShade,
      }),
      red: surface({ key: 'knob', color: RED, roughness: 0.42, rough: WORN, shade: knobShade }),
      white: plain('#f6f5f1', 0.45),
      metal: plain('#cfcdc8', 0.28, 1),
      steel: plain('#9a9ca0', 0.36, 1),
      gold: plain('#e0a84a', 0.3, 1),
      chip: plain('#1b1b1e', 0.55),
      hole: plain('#050505', 0.95),
      cap: plain('#252932', 0.4),
      film: plain('#efece4', 0.5),
      rubber: plain('#1b1b1b', 0.85),
      wood: wood(this.woodU),
    };
    this.junk.push(...Object.values(kit));
    return kit;
  }

  /** Socket names printed on the back. They are drawn here because only the back view shows them. */
  private labels(): Mesh {
    const c = document.createElement('canvas');
    c.width = 4096;
    c.height = 48;
    const g = c.getContext('2d');
    if (g) {
      g.font = '700 40px Anybody, Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = INK;
      const names = ['Audio', 'Phones', 'MIDI in', 'MIDI out', 'Clock', 'CV', 'Gate', 'USB-C'];
      names.forEach((n, i) => {
        const x = i === 7 ? -0.15 : 0.132 - i * 0.04;
        g.fillText(n, (0.5 - x / 0.328) * 4096, 25);
      });
    }
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;
    const m = new MeshStandardMaterial({ map, transparent: true, roughness: 0.6 });
    const mesh = new Mesh(new PlaneGeometry(0.328, 0.00384), m);
    mesh.position.set(0, 0.0022, -0.08812);
    mesh.rotation.y = Math.PI;
    this.junk.push(map, m, mesh.geometry);
    return mesh;
  }

  dress(side: Side, now = false): void {
    this.side = side;
    const [early, late] = WOODS[side];
    this.woodTo[0]?.set(early);
    this.woodTo[1]?.set(late);
    if (now) this.stain(1);
  }

  private stain(k: number): boolean {
    const [a, b] = this.woodTo;
    if (!a || !b) return false;
    this.woodU.uEarly.value.lerp(a, k);
    this.woodU.uLate.value.lerp(b, k);
    const c = this.woodU.uEarly.value;
    return Math.abs(c.r - a.r) + Math.abs(c.g - a.g) > 0.002;
  }

  /** 0 is whole, 1 is laid out in layers. Knobs leave first, the boards last. */
  pose(k: number): void {
    const at = (a: number, b: number): number => smooth(a, b, k);
    this.tops.position.y = 0.176 * at(0.02, 0.8);
    this.buttons.position.y = 0.158 * at(0.08, 0.84);
    this.panel.position.y = 0.128 * at(0.14, 0.88);
    const lift = [0.078 * at(0.28, 0.94), 0.034 * at(0.36, 1)];
    this.boards.forEach((b, i) => {
      b.position.y = BOARD_Y + (lift[i] ?? 0) - (i === 1 ? 0.0002 : 0);
      b.visible = k > 0.12;
    });
    const out = 0.052 * at(0, 0.5);
    this.cheeks[0]?.position.setX(out + 0.0005);
    this.cheeks[1]?.position.setX(-out - 0.0005);
    this.boardShade.value = 1 - 0.85 * at(0.02, 0.3);
  }

  /** Lays the two waves over the copper of the two boards. */
  signal(a: Float32Array, b: Float32Array, on: number): void {
    [a, b].forEach((w, i) => {
      const s = this.signals[i];
      if (!s) return;
      (s.map.image.data as unknown as Float32Array).set(w.subarray(0, WAVE_POINTS));
      s.map.needsUpdate = true;
      s.on.value = on;
    });
  }

  /** Follows the instrument. Returns true while something still moves. */
  update(dt: number): boolean {
    let busy = this.side !== null && this.stain(1 - Math.exp(-dt / 0.12));
    const quick = 1 - Math.exp(-dt / 0.045);
    for (const s of SPOTS) {
      const k = this.knobs.get(s.id);
      if (!k) continue;
      const to = (-angle(s, d1.panel[s.id]) * Math.PI) / 180;
      const d = to - k.rotation.y;
      k.rotation.y = Math.abs(d) < 0.0008 ? to : k.rotation.y + d * quick;
      busy ||= k.rotation.y !== to;
    }
    this.keys.forEach((k, i) => {
      const lit = d1.steps[i] ? 1 : 0;
      const hit = d1.now === i ? 1 : 0;
      const step = (from: number, to: number): number =>
        Math.abs(to - from) < 0.004 ? to : from + (to - from) * quick;
      k.lit = step(k.lit, lit);
      k.down = step(k.down, hit);
      busy ||= k.lit !== lit || k.down !== hit;
      k.body.set('#f2f1ec').lerp(TINT, k.lit);
      k.glow.value = k.down * (lit ? 0.9 : 0.12);
      k.mesh.position.y = -0.0012 * k.down - 0.0006 * k.lit;
    });
    return busy;
  }

  dispose(): void {
    for (const j of this.junk) j.dispose();
  }
}
const TINT = new Color(RED);

/** Undoes the packing: real metres, so the shaders can measure. */
function metres(g: BufferGeometry, node: Object3D): BufferGeometry {
  node.updateMatrix();
  const from = g.getAttribute('position');
  const to = new Float32Array(from.count * 3);
  const { x: sx } = node.scale;
  const p = node.position;
  for (let i = 0; i < from.count; i++) {
    to[i * 3] = from.getX(i) * sx + p.x;
    to[i * 3 + 1] = from.getY(i) * sx + p.y;
    to[i * 3 + 2] = from.getZ(i) * sx + p.z;
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(to, 3));
  const normal = g.getAttribute('normal');
  out.setAttribute('normal', normal);
  out.setIndex(g.getIndex());
  return out;
}

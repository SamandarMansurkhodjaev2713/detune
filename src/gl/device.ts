import {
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
  Vector2,
} from 'three';
import { d1 } from '../state/instrument';
import { angle, FACE, SPOTS, STEP_SPOTS } from '../state/layout';
import type { Knob } from '../state/params';
import {
  colour,
  DUST,
  FADE,
  FROM_ABOVE,
  GRAIN,
  GRIP,
  GROOVE,
  HANDLED,
  INK,
  MOULD,
  POINTER,
  POWDER,
  RED,
  type Side,
  surface,
  tex,
  wood,
  WOODS,
  type WoodUniforms,
  WORN,
} from './materials';
import { model, type Piece } from './model';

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
  /** 1 when the sheet has one ink: the name of voice B is then printed in it. */
  readonly mono = { value: 0 };
  private readonly signals: { map: DataTexture; on: { value: number } }[] = [];
  private readonly junk: (BufferGeometry | Material | Texture)[] = [];
  private kit: Record<string, Material> = {};
  private readonly inside = { value: null as Texture | null };
  /** Where the big knob stands, for the light on its cap. */
  private readonly axis = new Vector2();
  private side: Side | null = null;
  private own: Mesh | null = null;
  private readonly woodTo = [new Color(), new Color()];

  async load(url: string, print: Texture, aoPanel: Texture): Promise<void> {
    const parts = await model(url);
    this.kit = this.materials(print, aoPanel);
    this.assemble(parts);
    this.dress('walnut', true);
    this.pose(0);
  }

  /** The case with the names of its sockets. */
  async box(url: string): Promise<Group> {
    const tray = this.make(await model(url), 'tray');
    tray.add(this.labels());
    return tray;
  }

  private make(
    parts: Map<string, Piece[]>,
    part: string,
    swap: Record<string, Material> = {},
  ): Group {
    const g = new Group();
    for (const { geometry, name } of parts.get(part) ?? []) {
      const m = new Mesh(geometry, swap[name] ?? this.kit[name]);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      this.junk.push(geometry);
    }
    return g;
  }

  private assemble(parts: Map<string, Piece[]>): void {
    const make = (part: string, swap: Record<string, Material> = {}): Group =>
      this.make(parts, part, swap);
    for (const s of SPOTS) {
      const k = make(s.r > 0.02 ? 'dial' : 'knob');
      k.position.set(s.x, FACE, s.z);
      this.knobs.set(s.id, k);
      if (s.id === 'detune') this.axis.set(s.x, s.z);
      this.tops.add(k);
    }
    STEP_SPOTS.forEach((s) => {
      const glow = { value: 0 };
      const material = surface({
        key: 'key',
        roughness: 0.4,
        uniforms: { uGlow: glow },
        head: 'uniform float uGlow;',
        rough: `${WORN}roughnessFactor-=.08*smoothstep(.006,.001,length(vL.xz));`,
        bump: MOULD,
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
    this.cheeks.push(make('cheek'), make('cheek'));
    if (this.cheeks[1]) this.cheeks[1].rotation.y = Math.PI;
    this.root.add(this.tops, this.buttons, this.panel, ...this.cheeks);
  }

  /** The two boards, seen only when the instrument is taken apart. */
  async layers(url: string, ao: Texture): Promise<Group[]> {
    const parts = await model(url);
    this.inside.value = ao;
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
        color: red ? '#b3260f' : '#1c1f22',
        roughness: 0.4,
        uniforms: { uAo: this.inside, uShade: this.boardShade },
        head: 'uniform sampler2D uAo;uniform float uShade;',
        rough: 'roughnessFactor+=(fbm(vL*140.)-.5)*.2;',
        shade: `ao=mix(1.,${FROM_ABOVE(0.32, 0.16)},${TOP_AO}*uShade);`,
      });
      this.junk.push(copper, pcb, map);
      const board = this.make(parts, 'board', { gold: copper, pcb });
      const line = red
        ? 'DETUNE D-1, voice B, rev 3. Same board as A, late on purpose'
        : 'DETUNE D-1, voice A, rev 3';
      const silk = this.words(0.29, 0.003, '#ece9e0', [[line, 0]]);
      silk.rotation.x = -Math.PI / 2;
      silk.position.set(0, 0.00116, 0.0737);
      board.add(silk);
      this.boards.push(board);
    }
    return this.boards;
  }

  private materials(print: Texture, aoPanel: Texture): Record<string, Material> {
    const plain = (color: string, roughness: number, metalness = 0): MeshStandardMaterial =>
      new MeshStandardMaterial({ color, roughness, metalness });
    const knobShade = 'ao=mix(.4,1.,smoothstep(0.,.0085,vL.y));';
    const kit: Record<string, Material> = {
      panel: surface({
        key: 'panel',
        color: '#e9e8e4',
        roughness: 0.5,
        uniforms: {
          uAo: tex(aoPanel),
          uPrint: tex(print),
          uInkC: { value: colour(INK) },
          uRedC: { value: colour(RED) },
          uShade: this.boardShade,
          uMono: this.mono,
        },
        head: 'uniform sampler2D uAo,uPrint;uniform vec3 uInkC,uRedC;uniform float uShade,uMono;',
        tint: `vec2 i=texture2D(uPrint,vec2(vL.x/.336+.5,.5-vL.z/.1735)).rg*${TOP_AO};
          float name=uMono*step(abs(vL.x+.137),.02)*step(abs(vL.z+.0195),.006);
          diffuseColor.rgb=mix(mix(diffuseColor.rgb,mix(uRedC,uInkC,name),i.g),uInkC,i.r);`,
        // baked paint is thinner on the edge of the plate and is polished there by sleeves
        rough: `${WORN}roughnessFactor+=.12*texture2D(uPrint,vec2(vL.x/.336+.5,.5-vL.z/.1735)).r*${TOP_AO};
          roughnessFactor-=.17*(1.-smoothstep(.0002,.0011,min(.168-abs(vL.x),.08675-abs(vL.z))));`,
        bump: POWDER,
        shade: `float under=${FROM_ABOVE(0.34, 0.176)};ao=mix(1.,under*sqrt(under),${TOP_AO}*uShade);`,
      }),
      body: surface({
        key: 'body',
        color: '#e6e5e0',
        roughness: 0.52,
        rough: WORN,
        bump: POWDER,
        shade: `float in1=step(abs(vL.x),.1645)*step(abs(vL.z),.0825)*step(.003,vL.y);
          float wall=min(.164-abs(vL.x),.082-abs(vL.z));
          // the sides hang over the ends of the case and take light away there
          float ends=mix(.52,1.,smoothstep(0.,.022,.1705-abs(vL.x)));
          float lip=mix(.55,1.,smoothstep(0.,.0035,.0325-vL.y));
          float inside=mix(.34,.8,smoothstep(0.,.05,wall))*mix(.6,1.,smoothstep(.004,.026,vL.y));
          ao=mix(mix(.62,1.,smoothstep(-.004,.014,vL.y))*ends*lip,inside,in1);`,
      }),
      knob: surface({
        key: 'knob',
        color: '#2d2d30',
        roughness: 0.52,
        // skin and dust stay in the flutes, the crests are rubbed clean
        // and dust lies in the step above the foot, where no finger gets
        tint: `${GRIP('.00765-.00066*clamp((vL.y-.0045)/.009,0.,1.)', '.00055')}${DUST}
          float foot=smoothstep(.0026,.003,vL.y)*(1.-smoothstep(.0036,.0046,vL.y));
          diffuseColor.rgb+=vec3(.085,.08,.072)*foot*(.35+.65*n3(vL*2600.))*smoothstep(.3,.7,fbm(vL*210.));
          ${POINTER(0.00066, 0.0024, 0.0095, 0.0052)}`,
        rough: `${WORN}${HANDLED}`,
        bump: `${FADE}${GRAIN}return grain${GROOVE(0.00066, 0.0024, 0.0095, 0.0052)};`,
        shade: knobShade,
      }),
      red: surface({
        key: 'red',
        // moulded colour is a little duller than fresh ink
        color: '#dd3318',
        roughness: 0.42,
        // The cap is turned on a lathe and its edge is cut by a diamond down to the bare metal: a flat ring that
        // takes the window in one place and the dark wall in another, however the knob stands.
        tint: `${GRIP('.0325-.001*clamp((vL.y-.003)/.0082,0.,1.)', '.0009')}
          float ring=n3(vec3(length(vL.xz)*5200.,1.,1.))-.5;
          diffuseColor.rgb*=1.+smoothstep(.9,1.,vUp.y)*ring*.07;
          ${POINTER(0.00085, 0.012, 0.0262, 0.013)}
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.85,.835),bevel(vL));`,
        uniforms: { uAxis: { value: this.axis } },
        head: `uniform vec2 uAxis;uniform mat3 normalMatrix;
          float bevel(vec3 p){float r=length(p.xz),e=fwidth(r)*.6+1e-6;return smoothstep(.0286-e,.0286+e,r)*(1.-smoothstep(.0304-e,.0304+e,r))*step(.0115,p.y);}`,
        rough: `${WORN}${HANDLED}roughnessFactor=mix(roughnessFactor,.2+.1*n3(vec3(length(vL.xz)*9000.,atan(vL.x,vL.z)*3.,1.)),bevel(vL));`,
        metal: 'metalnessFactor=mix(metalnessFactor,1.,bevel(vL));',
        turn: `float cut=bevel(vL);vec2 away=normalize(vL.xz+1e-7);
          normal=normalize(mix(normal,normalize(normalMatrix*vec3(away.x*.64,.768,away.y*.64)),cut));`,
        // the rings of the lathe spread a light across themselves: two opposite fans that stay put while the knob
        // turns and walk when the visitor moves
        glow: `float cap=smoothstep(.93,.99,vUp.y)*(1.-bevel(vL));
          if(cap>0.){
            vec2 q=normalize((vW.xz-uAxis)+1e-6);vec3 along=vec3(-q.y,0.,q.x);
            vec3 eye=normalize(cameraPosition-vW);
            float ring=.72+.56*n3(vec3(length(vL.xz)*5200.,1.,1.));
            float a=dot(along,normalize(eye+vec3(-.556,.7,-.449)));
            float b=dot(along,normalize(eye+vec3(.78,.6,.2)));
            totalEmissiveRadiance+=cap*ring*(vec3(1.,.78,.7)*.3*pow(max(1.-a*a,0.),70.)+vec3(1.,.72,.66)*.09*pow(max(1.-b*b,0.),40.));
          }`,
        bump: `float px=max(length(fwidth(vL)),1e-6);return .000009*n3(vec3(length(p.xz)*3400.,1.,1.))*(1.-smoothstep(.00012,.0004,px))+.00001*n3(p*700.)*(1.-smoothstep(.0003,.001,px))${GROOVE(0.00085, 0.012, 0.0262, 0.013)};`,
        shade: knobShade,
      }),
      metal: plain('#cfcdc8', 0.28, 1),
      // nickel that has met a spanner: bright, with fine scratches
      steel: surface({
        key: 'steel',
        color: '#bdbcb9',
        metalness: 1,
        roughness: 0.26,
        // the four on the panel still carry the rings of the lathe, and the dust that got into their recess
        tint: `diffuseColor.rgb*=.74+.5*fbm(vL*vec3(420.,3800.,420.));
          float rad=length(abs(vL.xz)-vec2(.16,.08));
          float on=(1.-smoothstep(.0036,.0042,rad))*step(.02,vL.y);
          diffuseColor.rgb*=1.+on*.3*(n3(vec3(rad*6200.,2.,2.))-.5);
          float well=on*(1.-smoothstep(.0015,.0018,rad));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.19,.175),well*(.45+.4*fbm(vL*900.)));`,
        rough: `roughnessFactor+=(fbm(vL*900.)-.5)*.34;
          roughnessFactor+=.4*(1.-smoothstep(.0015,.0018,length(abs(vL.xz)-vec2(.16,.08))))*step(.02,vL.y);`,
      }),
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

  /** A line of small print laid on a flat place. These words are too rare to live in the panel texture. */
  private words(width: number, size: number, ink: string, say: [string, number][]): Mesh {
    const c = document.createElement('canvas');
    // sixteen dots a millimetre, but not wider than any phone can hold
    c.width = Math.min(4096, Math.round(width * 16_000));
    c.height = 64;
    const g = c.getContext('2d');
    const px = c.width / width;
    if (g) {
      g.font = `700 ${Math.min(52, size * px)}px Anybody, Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = ink;
      for (const [text, x] of say) g.fillText(text, (x + width / 2) * px, 33);
    }
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const m = new MeshStandardMaterial({ map, transparent: true, roughness: 0.62 });
    const mesh = new Mesh(new PlaneGeometry(width, 64 / px), m);
    this.junk.push(map, m, mesh.geometry);
    return mesh;
  }

  /** The number of the visitor's own copy, in red beside the name. Empty takes it away. */
  mark(text: string): void {
    if (this.own) {
      this.panel.remove(this.own);
      this.own.geometry.dispose();
      const m = this.own.material as MeshStandardMaterial;
      m.map?.dispose();
      m.dispose();
      this.own = null;
    }
    if (!text) return;
    this.own = this.words(0.034, text.length > 8 ? 0.0027 : 0.0036, RED, [[text, 0]]);
    this.own.rotation.x = -Math.PI / 2;
    this.own.position.set(0.0155, FACE + 0.00016, -0.0742);
    this.own.receiveShadow = true;
    this.panel.add(this.own);
  }

  /** Socket names, printed under the sockets. */
  private labels(): Mesh {
    const names = ['Audio', 'Phones', 'MIDI in', 'MIDI out', 'Clock', 'CV', 'Gate', 'USB-C'];
    // seen from behind, left is right
    const mesh = this.words(
      0.328,
      0.0034,
      INK,
      names.map((n, i) => [n, -(i === 7 ? -0.15 : 0.132 - i * 0.04)]),
    );
    mesh.position.set(0, 0.003, -0.08806);
    mesh.rotation.y = Math.PI;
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
  pose(k: number, spread = 1): void {
    const at = (a: number, b: number): number => smooth(a, b, k);
    this.tops.position.y = 0.176 * spread * at(0.02, 0.8);
    this.buttons.position.y = 0.158 * spread * at(0.08, 0.84);
    this.panel.position.y = 0.128 * spread * at(0.14, 0.88);
    const lift = [0.078 * spread * at(0.28, 0.94), 0.034 * spread * at(0.36, 1)];
    this.boards.forEach((b, i) => {
      b.position.y = BOARD_Y + (lift[i] ?? 0) - (i === 1 ? 0.0002 : 0);
      b.visible = k > 0.12;
    });
    const out = (spread > 1 ? 0.03 : 0.052) * at(0, 0.5);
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
      const hit = d1.now === i ? 1 : d1.finger === i ? 1.35 : 0;
      const step = (from: number, to: number): number =>
        Math.abs(to - from) < 0.004 ? to : from + (to - from) * quick;
      k.lit = step(k.lit, lit);
      k.down = step(k.down, hit);
      busy ||= k.lit !== lit || k.down !== hit;
      k.body.set('#f2f1ec').lerp(TINT, k.lit);
      k.glow.value = d1.now === i ? k.down * (lit ? 0.9 : 0.12) : 0;
      k.mesh.position.y = -0.0012 * k.down - 0.0006 * k.lit;
    });
    return busy;
  }

  dispose(): void {
    for (const j of this.junk) j.dispose();
  }
}
const TINT = new Color(RED);

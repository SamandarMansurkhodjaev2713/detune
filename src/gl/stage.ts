import {
  Color,
  DirectionalLight,
  type Group,
  LinearMipmapLinearFilter,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  RGFormat,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Figure } from '../motion/figure';
import type { Field } from '../motion/moment';
import { FACE, SPOTS } from '../state/layout';
import { Device } from './device';
import { figures } from './figures';
import { bring } from './files';
import { breath, frame } from './model';
import { Paper } from './paper';
import { Plates } from './plates';
import { room } from './room';
import type { Shot } from './shots';

export interface Frame {
  shot: Shot;
  /** The height of the window as it is seen now, pixels: a phone hides and shows its bars. */
  high: number;
  /** The drawing the paper is leaving and the one it is taking. */
  modes: [number, number, number];
  /** Rotation by hand, degrees. */
  turn: number;
  tilt: number;
  apart: number;
  /** Enlarged difference of the two pitches. */
  detune: number;
  beat: number;
  /** Where the black and the red plate of the whole picture lie, parts of the window. */
  black: [number, number];
  red: [number, number];
  roll: number;
  mono: number;
  cut: number;
  peak: number;
  /** Rings over the whole picture, on the way to zero and at it. */
  field: Field;
  /** The number of a step on the paper. */
  figure: Figure;
  /** How much further apart the layers go: an upright window has the height for it. */
  spread: number;
}
const BIG = SPOTS.find((s) => s.id === 'detune');
const FOV = 24;
const RAD = Math.PI / 180;
/** One scene, one renderer, one camera for the whole site. */
export class Stage {
  readonly device = new Device();
  /** The boards are in the case. */
  full = false;
  private readonly gl: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 30);
  private readonly plates = new Plates();
  private paper: Paper | null = null;
  private env: Texture | null = null;
  private readonly key = new DirectionalLight('#fffdfa', 1.7);
  private readonly maps: Texture[] = [];
  private w = 0;
  private h = 0;
  private readonly eye = new Vector3();
  private readonly up = new Vector3();
  private readonly right = new Vector3();
  private readonly aim = new Vector3();
  private apart = -1;
  private readonly sharp: number;
  /** The part of the canvas, by side, that the scene is drawn in before it is spread over all of it. */
  private part = 1;
  private fit = 1;
  /** Even at one pixel of the page to one pixel of the scene the frames come far too late. */
  private weak = false;
  private grabbing = false;
  /** What the last drawn scene looked like, and whether its copy is there to be used again. */
  private shown = '';
  private kept = false;
  /** The same without the beat, and whether the instrument has been kept by itself. */
  private still = '';
  private cut = false;
  private readonly ground = new Color('#f4f4f3');

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly small: boolean,
    private readonly base: string,
  ) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = NeutralToneMapping;
    this.gl.toneMappingExposure = 1;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.shadowMap.autoUpdate = false;
    this.sharp = Math.min(devicePixelRatio, small ? 2 : 1.75);
    this.scene.background = this.ground;
    this.key.position.set(-0.62, 0.78, -0.5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(1024);
    this.key.shadow.radius = 2;
    this.key.shadow.bias = -0.0006;
    this.key.shadow.normalBias = 0.0006;
    Object.assign(this.key.shadow.camera, {
      left: -0.34,
      right: 0.34,
      top: 0.3,
      bottom: -0.3,
      near: 0.4,
      far: 1.9,
    });
    this.scene.add(this.key, this.key.target);
  }

  private async map(name: string): Promise<Texture> {
    // unpacked away from the main thread, or the largest one would hold a frame up
    const t = new Texture(
      await createImageBitmap(await bring(`${this.base}models/${name}.webp`), {
        imageOrientation: 'flipY',
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      }),
    );
    t.flipY = false;
    t.needsUpdate = true;
    this.maps.push(t);
    return t;
  }

  /** All of the instrument that is seen while it is shut. */
  async load(): Promise<void> {
    const [print, aoPanel, aoFloor] = await Promise.all([
      this.map(this.small ? 'print-s' : 'print'),
      this.map('ao-panel'),
      this.map('ao-floor'),
      // the socket names are drawn into a texture, which needs the face to be there
      document.fonts.load('700 34px Anybody').catch(() => []),
    ]);
    print.format = RGFormat;
    print.minFilter = LinearMipmapLinearFilter;
    print.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy());
    await frame();
    this.env = room(this.gl);
    await frame();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.62;
    this.paper = new Paper(aoFloor);
    if (document.querySelector('.sequence')) {
      const atlas = figures();
      this.paper.u.uNum.value = atlas;
      this.maps.push(atlas);
    }
    await this.device.load(`${this.base}models/d1.glb`, print, aoPanel);
    this.device.root.add(await this.device.box(`${this.base}models/d1-case.glb`));
    await breath();
    // most of the sheet lies under the instrument: drawn last, it is worked out only where it is seen
    this.paper.mesh.renderOrder = 1;
    this.scene.add(this.paper.mesh, this.device.root);
    // compile everything before the first visible frame
    this.resize();
    await this.gl.compileAsync(this.scene, this.camera);
    await this.plates.prepare(this.gl);
    for (const t of this.maps) {
      await frame();
      this.gl.initTexture(t);
    }
    // the parts go to the graphics card one at a time, in a corner nobody sees
    this.gl.setViewport(0, 0, 8, 8);
    const parts = this.device.root.children.filter((o) => o.visible);
    for (const o of parts) o.visible = false;
    for (const o of parts) {
      await frame();
      o.visible = true;
      this.gl.shadowMap.needsUpdate = true;
      this.gl.render(this.scene, this.camera);
      o.visible = false;
    }
    for (const o of parts) o.visible = true;
    this.gl.setViewport(0, 0, this.w, this.h);
    await frame();
    // one complete frame: shadows, buffers and the plates are ready before anything moves
    this.gl.shadowMap.needsUpdate = true;
    this.gl.render(this.scene, this.camera);
    await frame();
    this.plates.roll = 0;
    this.plates.red.set(2, 0);
    this.plates.draw(this.gl);
  }

  /** What is seen only when the case is opened. */
  async open(): Promise<void> {
    if (this.full) return;
    const ao = await this.map('ao-board');
    this.gl.initTexture(ao);
    await frame();
    for (const board of await this.device.layers(`${this.base}models/d1-in.glb`, ao))
      await this.join(board);
    this.full = true;
  }

  private async join(part: Group): Promise<void> {
    part.visible = true;
    await this.gl.compileAsync(part, this.camera, this.scene);
    await frame();
    this.device.root.add(part);
    this.gl.shadowMap.needsUpdate = true;
    // the pose is taken again, now with this part
    this.apart = -1;
    this.shown = this.still = '';
  }

  /** The graphics card has forgotten everything: the light of the room is worked out again, the rest is sent anew. */
  revive(): void {
    this.env?.dispose();
    this.env = room(this.gl);
    this.scene.environment = this.env;
    this.plates.forget();
    this.shown = this.still = '';
    this.kept = false;
    this.gl.shadowMap.needsUpdate = true;
  }

  /** The canvas changes size only together with the window: every other change would blank it for a frame. */
  resize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.gl.setPixelRatio(this.sharp);
    this.gl.setSize(w, h, false);
    this.shown = this.still = '';
  }

  /** The next drawn frame is kept, to be covered by another picture. */
  grab(): void {
    this.grabbing = true;
  }

  /** The next picture is printed over the kept one; `from` is 1 when it comes from below. */
  cover(from: number): void {
    this.plates.from = from;
    this.plates.wipe = 0;
  }

  /** Moves the roller of a jump. True while it is under way. */
  roll(dt: number): boolean {
    if (this.plates.wipe >= 1) return false;
    this.plates.wipe = Math.min(1, this.plates.wipe + dt / 0.46);
    return true;
  }

  /**
   * Asks for a coarser picture while something moves; `far` when the machine draws without a graphics card.
   * For the hundred and twenty frames of a quick screen less is given up than for the sixty of an ordinary one.
   */
  soften(far: boolean, quick = false): void {
    const least = (quick ? 1.25 : 1) / this.sharp;
    this.weak ||= far && this.fit <= least;
    this.fit = Math.min(
      this.fit,
      Math.max(this.weak ? least / 2 : least, this.fit - (far ? 0.4 : 0.15)),
    );
  }

  /** Goes to the density of motion or of rest gradually, so no frame jumps. True until it is there. */
  settle(awake: boolean, dt: number): boolean {
    const to = awake || this.weak ? this.fit : 1;
    const step = this.weak ? 1 : dt * (awake ? 0.3 : 1.5);
    this.part += Math.min(step, Math.max(-step, to - this.part));
    return this.part !== to;
  }

  /** Points the camera. Separate from drawing, so the controls can be placed in the same frame. */
  look(f: Frame): void {
    const { shot: s } = f;
    const az = (s.az + f.turn) * RAD;
    const el = Math.min(90, Math.max(8, s.el + f.tilt)) * RAD;
    // the canvas is as tall as the window can get; what has to fit has to fit in what is seen of it now
    const seen = f.high || this.h;
    const span = Math.max(s.h, (s.w * seen) / this.w) * (this.h / seen);
    const far = span / 2 / Math.tan((FOV * RAD) / 2);
    this.aim.set(...s.at);
    this.eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.up.set(-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el));
    // turned about its own axis, so a long thing can stand upright in an upright window
    const twist = s.twist * RAD;
    this.right.copy(this.up).cross(this.eye).multiplyScalar(-Math.sin(twist));
    this.camera.up.copy(this.up).multiplyScalar(Math.cos(twist)).add(this.right);
    this.camera.position.copy(this.eye).multiplyScalar(far).add(this.aim);
    this.camera.lookAt(this.aim);
    this.camera.aspect = this.w / this.h;
    this.camera.near = far * 0.3;
    this.camera.far = far + 24;
    const down = (this.h - seen) / 2 - s.sy * seen;
    this.camera.setViewOffset(this.w, this.h, -s.sx * this.w, down, this.w, this.h);
    this.camera.updateMatrixWorld();
  }

  /** Where a point of the instrument is on the screen. */
  point(x: number, y: number, z: number): { x: number; y: number } {
    const p = this.aim.set(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h };
  }

  /** Screen pixels and size of a round part of the panel. */
  spot(x: number, z: number, r: number, rise: number): { x: number; y: number; r: number } {
    const p = this.aim.set(x, FACE + rise, z).project(this.camera);
    const at = { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h, r: 0 };
    const right = this.eye.setFromMatrixColumn(this.camera.matrixWorld, 0).multiplyScalar(r);
    const q = right.add(this.up.set(x, FACE + rise, z)).project(this.camera);
    at.r = Math.hypot(((q.x + 1) / 2) * this.w - at.x, ((1 - q.y) / 2) * this.h - at.y);
    return at;
  }

  draw(f: Frame, moved: boolean): void {
    if (!this.paper) return;
    if (this.apart !== f.apart) {
      this.apart = f.apart;
      this.device.pose(f.apart, f.spread);
      // the sides carry their contact shadows away with them
      this.paper.u.uShade.value = 1 - 0.8 * Math.min(1, f.apart * 3);
      moved = true;
    }
    if (moved) this.gl.shadowMap.needsUpdate = true;
    const u = this.paper.u;
    u.uRect.value.set(...f.shot.rect);
    u.uInk.value = f.shot.ink;
    [u.uFrom.value, u.uTo.value, u.uK.value] = f.modes;
    u.uApart.value = f.detune;
    u.uBeat.value = f.beat;
    u.uCut.value = f.cut;
    u.uPeak.value = f.peak;
    const n = f.figure;
    if (u.uNum.value) {
      u.uNumAt.value.set(...n.at);
      u.uNumOf.value.set(n.is % 4, 3 - Math.floor(n.is / 4));
      u.uNumInk.value.set(n.on, n.loud, n.shift);
    }
    this.plates.part = this.part;
    this.plates.black.set(...f.black);
    this.plates.red.set(...f.red);
    this.plates.roll = f.roll;
    this.plates.mono = f.mono;
    this.device.mono.value = f.mono;
    this.plates.field = f.field;
    this.plates.apart = f.detune * 1.5;
    this.plates.beat = f.beat;
    if (f.field.cover && BIG) {
      const q = this.spot(BIG.x, BIG.z, BIG.r, 0.018);
      this.plates.knob.set(q.x, this.h - q.y, q.r);
    }
    // while only the plates or the rings move the scene under them is not drawn again
    const { elements: e } = this.camera.matrixWorldInverse;
    const { x, y } = u.uRect.value;
    const look = [
      ...e,
      ...this.camera.projectionMatrix.elements,
      ...f.modes,
      x,
      y,
      u.uRect.value.w,
    ];
    const print = n.on ? [n.is, n.loud, n.shift, n.on, n.at[0]] : [];
    const view = [
      ...look,
      ...print,
      u.uInk.value,
      f.detune,
      f.cut,
      f.peak,
      f.mono,
      this.part,
    ].join();
    const now = `${view},${f.beat}`;
    const same = !moved && now === this.shown && this.plates.needed && this.kept;
    // at rest only the lines on the sheet move: the instrument over them is kept, soft edge and all
    const rests = !moved && view === this.still && !this.plates.needed;
    this.shown = now;
    this.still = view;
    this.kept = this.plates.needed;
    if (rests) this.rest();
    else if (!same) {
      this.cut = false;
      this.gl.setViewport(0, 0, this.w * this.part, this.h * this.part);
      this.gl.render(this.scene, this.camera);
      this.gl.setViewport(0, 0, this.w, this.h);
    }
    this.plates.draw(this.gl, same);
    if (this.grabbing) this.plates.grab(this.gl);
    this.grabbing = false;
  }

  /** The sheet is drawn anew and the kept instrument is laid over it. */
  private rest(): void {
    if (!this.paper) return;
    if (!this.cut) {
      this.paper.mesh.visible = false;
      this.scene.background = null;
      this.gl.setClearColor(0, 0);
      this.gl.render(this.scene, this.camera);
      this.plates.hold(this.gl);
      this.paper.mesh.visible = true;
      this.scene.background = this.ground;
      this.cut = true;
    }
    this.device.root.visible = false;
    this.gl.render(this.scene, this.camera);
    this.device.root.visible = true;
    this.plates.lay(this.gl);
  }

  get cost(): { calls: number; triangles: number; textures: number } {
    const i = this.gl.info;
    return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures };
  }

  dispose(): void {
    this.device.dispose();
    this.paper?.dispose();
    this.plates.dispose();
    this.env?.dispose();
    for (const t of this.maps) t.dispose();
    this.gl.dispose();
  }
}

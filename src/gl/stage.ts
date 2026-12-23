import {
  Color,
  DirectionalLight,
  LinearMipmapLinearFilter,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  RGFormat,
  Scene,
  type Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three';
import { FACE } from '../state/layout';
import { Device } from './device';
import type { Side } from './materials';
import { Paper } from './paper';
import { Plates } from './plates';
import { room } from './room';
import type { Shot } from './shots';

export interface Frame {
  shot: Shot;
  /** The drawing the paper is leaving and the one it is taking. */
  modes: [number, number, number];
  /** Rotation by hand, degrees. */
  turn: number;
  tilt: number;
  apart: number;
  /** Enlarged difference of the two pitches. */
  detune: number;
  beat: number;
  /** The plates of the whole picture out of register, parts of the window. */
  shift: [number, number];
  mono: number;
  cut: number;
  peak: number;
}
const FOV = 24;
const RAD = Math.PI / 180;

/** One scene, one renderer, one camera for the whole site. */
export class Stage {
  readonly device = new Device();
  private readonly gl: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 30);
  private readonly plates = new Plates();
  private paper: Paper | null = null;
  private env: Texture | null = null;
  private readonly key = new DirectionalLight('#fffdfa', 1.7);
  private readonly maps: Texture[] = [];
  private w = 1;
  private h = 1;
  private readonly eye = new Vector3();
  private readonly up = new Vector3();
  private readonly aim = new Vector3();
  private apart = -1;
  private sharp: number;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly small: boolean,
  ) {
    this.gl = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = NeutralToneMapping;
    this.gl.toneMappingExposure = 1;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    this.gl.shadowMap.autoUpdate = false;
    this.sharp = Math.min(devicePixelRatio, small ? 2 : 1.75);
    this.scene.background = new Color('#f4f4f3');
    this.key.position.set(-0.62, 0.78, -0.5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(small ? 1024 : 2048);
    this.key.shadow.radius = 5;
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

  async load(base: string, side: Side): Promise<void> {
    const loader = new TextureLoader();
    const get = async (name: string): Promise<Texture> => {
      const t = await loader.loadAsync(`${base}models/${name}.webp`);
      this.maps.push(t);
      return t;
    };
    const [print, aoPanel, aoFloor, aoBoard] = await Promise.all([
      get(this.small ? 'print-s' : 'print'),
      get('ao-panel'),
      get('ao-floor'),
      get('ao-board'),
      // the socket names are drawn into a texture, which needs the face to be there
      document.fonts.load('700 34px Anybody').catch(() => []),
    ]);
    print.format = RGFormat;
    print.minFilter = LinearMipmapLinearFilter;
    print.anisotropy = Math.min(8, this.gl.capabilities.getMaxAnisotropy());
    this.env = room(this.gl);
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.62;
    this.paper = new Paper(aoFloor);
    await this.device.load(`${base}models/d1.glb`, { print, aoPanel, aoBoard });
    this.device.dress(side, true);
    this.scene.add(this.paper.mesh, this.device.root);
    // compile everything, the boards included, before the first visible frame
    this.device.pose(1);
    this.resize();
    await this.gl.compileAsync(this.scene, this.camera);
  }

  resize(): void {
    this.w = this.canvas.clientWidth || 1;
    this.h = this.canvas.clientHeight || 1;
    this.gl.setPixelRatio(this.sharp);
    this.gl.setSize(this.w, this.h, false);
  }

  /** Drops the resolution one step when frames cost too much. */
  soften(): boolean {
    if (this.sharp <= 1) return false;
    this.sharp = Math.max(1, this.sharp - 0.25);
    this.resize();
    return true;
  }

  /** Points the camera. Separate from drawing, so the controls can be placed in the same frame. */
  look(f: Frame): void {
    const { shot: s } = f;
    const az = (s.az + f.turn) * RAD;
    const el = Math.min(90, Math.max(8, s.el + f.tilt)) * RAD;
    const span = Math.max(s.h, (s.w * this.h) / this.w);
    const far = span / 2 / Math.tan((FOV * RAD) / 2);
    this.aim.set(...s.at);
    this.eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.up.set(-Math.sin(az) * Math.sin(el), Math.cos(el), -Math.cos(az) * Math.sin(el));
    this.camera.up.copy(this.up);
    this.camera.position.copy(this.eye).multiplyScalar(far).add(this.aim);
    this.camera.lookAt(this.aim);
    this.camera.aspect = this.w / this.h;
    this.camera.near = far * 0.3;
    this.camera.far = far + 24;
    this.camera.setViewOffset(this.w, this.h, -s.sx * this.w, -s.sy * this.h, this.w, this.h);
    this.camera.updateMatrixWorld();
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
      this.device.pose(f.apart);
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
    this.gl.render(this.scene, this.camera);
    this.plates.shift.set(...f.shift);
    this.plates.mono = f.mono;
    this.plates.draw(this.gl);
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

import type { Field } from '../motion/moment';
import {
  CustomBlending,
  FramebufferTexture,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from 'three';

/**
 * Pulls the finished picture apart into its two printing plates and lays them back out of register.
 * The black plate is the red channel; the red plate is what the other two lack against it.
 * In register the sum is the picture itself, so the pass is skipped.
 */
export class Plates {
  /** Where each plate lies, in parts of the window. */
  readonly black = new Vector2();
  readonly red = new Vector2();
  /** How much of the sheet the roller has passed, 1 when all of it. */
  roll = 1;
  /** The scene fills this part of the canvas, by side, and is spread over all of it here. */
  part = 1;
  /** 1 takes the red ink away. */
  mono = 0;
  /** Rings round the big knob, printed over everything; see motion/moment.ts. */
  field: Field | null = null;
  /** Middle and radius of the knob in pixels of the window, from its lower left corner. */
  readonly knob = new Vector3();
  /** Difference of the two gratings and the beat between them. */
  apart = 0;
  beat = 0;
  /** The picture before a jump, and how far the new one has been printed over it, 1 when all of it. */
  wipe = 1;
  /** 1 when the new picture comes from below, -1 from above. */
  from = 1;
  private old: FramebufferTexture | null = null;
  private copy: FramebufferTexture | null = null;
  private readonly size = new Vector2();
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      t: { value: null },
      b: { value: this.black },
      s: { value: this.red },
      o: { value: 1 },
      m: { value: 0 },
      w: { value: 0.969 },
      q: { value: new Vector3(1, 0, 0) },
      n: { value: new Vector2(1, 1) },
      c: { value: this.knob },
      // how far the rings have come, line width, difference, beat
      z: { value: new Vector4() },
      // how far the red has come, pitch, how much of the knob has become rings
      y: { value: new Vector3() },
      // the waves: how far, how strong
      h: { value: new Vector4() },
      j: { value: new Vector4() },
      // the picture before a jump; how far each ink of the new one has come, and from where
      u: { value: null },
      x: { value: new Vector3(1, 1, 1) },
    },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
uniform sampler2D t,u;uniform vec2 b,s;uniform float m,w,o;uniform vec3 q,c,y,x;uniform vec2 n;uniform vec4 z,h,j;varying vec2 v;
float line(float f,float d){float w=fwidth(f),a=abs(fract(f)-.5)*2.;return clamp((d-a)/(2.*w+1e-5)+.5,0.,1.);}
vec2 tone(vec3 p){return mix(vec2(1.),clamp(p.gb/max(p.r,.004),0.,1.),smoothstep(.02,.2,p.r));}
vec3 at(vec2 p){vec2 i=step(0.,p)*step(p,vec2(1.));return mix(vec3(w),texture2D(t,min(p*q.x,q.x-q.yz)).rgb,i.x*i.y);}
void main(){vec2 g=v*n-c.xy;float l=length(g);
vec3 k=at(v-b),r=at(v-s);
// the roller leaves a slightly uneven edge
float e=o*1.03-.01+.004*sin(v.y*61.)+.003*sin(v.y*173.);k=mix(k,vec3(w),smoothstep(e-.012,e,v.x));
// what is nearly black has no colour of its own to give to the red plate
vec2 red=tone(r);
// red ink never prints bluer than itself: without this a cool grey leaves a violet edge
red.y=min(red.y,red.x);
// apart from the black plate the red one is one ink, so the brown of the wood turns red in it as well
red.y=mix(red.y,max(0.,1.-1.16*(1.-red.x)),smoothstep(.003,.05,distance(b,s)));
vec3 o3=k.r*mix(vec3(1.,red),vec3(1.),m);
if(z.x>0.){
  const vec3 RED=vec3(1.,.231,.122);
  // a wave is a swelling of the lines with a thin place behind it; it pushes them a little outwards
  float W=n.y*.085; vec4 f=(l-h)/W, crest=exp(-f*f)*j, back=exp(-(f+1.7)*(f+1.7))*j;
  float up=dot(crest,vec4(1.)), wave=up-.75*dot(back,vec4(1.));
  float L=l-up*y.y*.45;
  float i=clamp(z.y*(1.+1.7*wave),.03,.92), on=max(y.z,smoothstep(c.z*1.04,c.z*1.04+2.,l))*(1.-smoothstep(z.x-y.y*14.,z.x,l));
  float A=line(L/y.y,i)*on;
  float B=line(length(g-vec2(min(1.,z.z*60.)*y.y*1.5,0.))/y.y*(1.+z.z)-z.w,i)*on*(1.-A);
  // the rings leave nothing of the instrument but the knob and the shadow at its foot
  float red=1.-smoothstep(y.x-1.,y.x+1.,l), rim=max(y.z,smoothstep(c.z*1.03,c.z*1.11,l));
  vec3 bed=vec3(.965,.965,.95)*mix(vec3(1.),RED,max(red,B));
  o3*=mix(vec3(1.),RED,red*smoothstep(c.z*.985,c.z*1.01,l));
  o3=mix(o3,bed,(1.-smoothstep(z.x,z.x+70.,l))*rim); o3=mix(o3,vec3(.075,.07,.072),A);
}
if(x.y<1.){
  // a jump: the red ink of the next picture is laid first and the black one follows it over the old sheet
  float p=x.z>0.?v.y:1.-v.y,e=.004*sin(v.x*71.)+.003*sin(v.x*193.);
  vec3 a=texture2D(u,v).rgb;
  float A=1.-smoothstep(x.x+e-.006,x.x+e+.006,p),B=1.-smoothstep(x.y+e-.006,x.y+e+.006,p);
  o3=mix(a.r,o3.r,B)*vec3(1.,mix(tone(a),tone(o3),A));
}
gl_FragColor=vec4(o3,1.);}`,
  });

  /** The instrument alone, cut out with its own soft edge, for as long as only the print under it moves. */
  private readonly cutout = new Scene();
  private readonly overlay = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    uniforms: { t: { value: null } },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:
      'uniform sampler2D t;void main(){gl_FragColor=texelFetch(t,ivec2(gl_FragCoord.xy),0);}',
  });

  constructor() {
    const cut = new Mesh(new PlaneGeometry(2, 2), this.overlay);
    cut.frustumCulled = false;
    this.cutout.add(cut);
    const quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  /** Compiled ahead with the rest of the scene. */
  async prepare(gl: WebGLRenderer): Promise<void> {
    await gl.compileAsync(this.scene, this.camera);
    await gl.compileAsync(this.cutout, this.camera);
  }

  /** True when the picture cannot go to the window as it is. */
  get needed(): boolean {
    const off = Math.abs(this.red.x - this.black.x) + Math.abs(this.red.y - this.black.y);
    return (
      off + Math.abs(this.black.x) >= 0.0002 ||
      this.mono >= 0.002 ||
      this.roll < 1 ||
      Boolean(this.field?.cover) ||
      this.part !== 1 ||
      this.wipe < 1
    );
  }

  /** Keeps what the window shows now; called right after it has been drawn. */
  grab(gl: WebGLRenderer): void {
    gl.getDrawingBufferSize(this.size);
    this.old = this.sheet(this.old);
    gl.copyFramebufferToTexture(this.old);
  }

  /** Keeps the instrument, drawn over nothing. It lies where the plates keep their picture: they never need both. */
  hold(gl: WebGLRenderer): void {
    gl.getDrawingBufferSize(this.size);
    this.copy = this.sheet(this.copy);
    gl.copyFramebufferToTexture(this.copy);
  }

  /** Lays the kept instrument over the print. */
  lay(gl: WebGLRenderer): void {
    if (this.overlay.uniforms.t) this.overlay.uniforms.t.value = this.copy;
    const clear = gl.autoClear;
    gl.autoClear = false;
    gl.render(this.cutout, this.camera);
    gl.autoClear = clear;
  }

  private sheet(have: FramebufferTexture | null): FramebufferTexture {
    if (have?.image.width === this.size.x && have.image.height === this.size.y) return have;
    have?.dispose();
    const t = new FramebufferTexture(this.size.x, this.size.y);
    t.minFilter = t.magFilter = LinearFilter;
    return t;
  }

  /** `same` when the picture under the plates is the one of the last frame: then only the plates move. */
  draw(gl: WebGLRenderer, same = false): void {
    if (!this.needed) return;
    gl.getDrawingBufferSize(this.size);
    this.copy = this.sheet(this.copy);
    if (!same) gl.copyFramebufferToTexture(this.copy);
    const u = this.material.uniforms;
    if (u.t && u.o && u.m && u.q && u.n && u.y && u.z && u.h && u.j && u.u && u.x) {
      const [w, h] = [innerWidth, this.size.y / (this.size.x / innerWidth)];
      const f = this.field;
      const far = Math.hypot(w, h);
      (u.n.value as Vector2).set(w, h);
      (u.z.value as Vector4).set((f?.cover ?? 0) * far, f?.ink ?? 0, this.apart, this.beat);
      (u.y.value as Vector3).set((f?.flood ?? 0) * far, 9, f?.melt ?? 0);
      if (f) {
        (u.h.value as Vector4).set(...f.fronts).multiplyScalar(far);
        (u.j.value as Vector4).set(...f.forces);
      }
      (u.q.value as Vector3).set(this.part, 0.5 / this.size.x, 0.5 / this.size.y);
      u.t.value = this.copy;
      u.u.value = this.old;
      const k = this.wipe ** 2 * (3 - 2 * this.wipe) * 1.3;
      (u.x.value as Vector3).set(k, this.wipe < 1 ? Math.min(0.999, k - 0.28) : 1, this.from);
      u.o.value = this.roll;
      u.m.value = this.mono;
    }
    const clear = gl.autoClear;
    gl.autoClear = false;
    gl.render(this.scene, this.camera);
    gl.autoClear = clear;
  }

  /** The kept pictures went with the graphics card. */
  forget(): void {
    this.copy?.dispose();
    this.old?.dispose();
    this.copy = this.old = null;
    this.wipe = 1;
  }

  dispose(): void {
    this.copy?.dispose();
    this.old?.dispose();
    this.material.dispose();
    this.overlay.dispose();
  }
}

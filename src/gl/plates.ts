import type { Field } from '../motion/moment';
import {
  FramebufferTexture,
  LinearFilter,
  Mesh,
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
      // how much of the picture outside the knob is gone
      d: { value: 0 },
      // how far the red has come, size and phase of the wave, pitch
      y: { value: new Vector4() },
    },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
uniform sampler2D t;uniform vec2 b,s;uniform float m,w,o,d;uniform vec3 q,c;uniform vec2 n;uniform vec4 z,y;varying vec2 v;
float line(float f,float d){float w=fwidth(f),a=abs(fract(f)-.5)*2.;return clamp((d-a)/(2.*w+1e-5)+.5,0.,1.);}
vec3 at(vec2 p){vec2 i=step(0.,p)*step(p,vec2(1.));return mix(vec3(w),texture2D(t,min(p*q.x,q.x-q.yz)).rgb,i.x*i.y);}
void main(){vec2 g=v*n-c.xy;float l=length(g);
// the sound runs outwards through the sheet and takes the picture with it
float wave=y.y*sin(6.2832*(l/(y.w*26.)-y.z));vec2 p=v-g/max(l,1.)*wave*4.*smoothstep(c.z,c.z*2.,l)/n;
vec3 k=at(p-b),r=at(p-s);
// the roller leaves a slightly uneven edge
float e=o*1.03-.01+.004*sin(v.y*61.)+.003*sin(v.y*173.);k=mix(k,vec3(w),smoothstep(e-.012,e,v.x));
// what is nearly black has no colour of its own to give to the red plate
vec2 red=mix(vec2(1.),clamp(r.gb/max(r.r,.004),0.,1.),smoothstep(.02,.2,r.r));
// red ink never prints bluer than itself: without this a cool grey leaves a violet edge
red.y=min(red.y,red.x);
// apart from the black plate the red one is one ink, so the brown of the wood turns red in it as well
red.y=mix(red.y,max(0.,1.-1.16*(1.-red.x)),smoothstep(.003,.05,distance(b,s)));
vec3 o3=k.r*mix(vec3(1.,red),vec3(1.),m);
if(z.x>0.){
  const vec3 RED=vec3(1.,.231,.122);
  // the shadow at the foot of the knob stays, the rest turns to paper
  o3=mix(o3,vec3(.965,.965,.95),d*smoothstep(c.z*1.03,c.z*1.11,l));
  float i=clamp(z.y*(1.+.8*wave),0.,.9), on=smoothstep(c.z*1.04,c.z*1.04+2.,l)*(1.-smoothstep(z.x-y.w*14.,z.x,l));
  float A=line(l/y.w,i)*on;
  float B=line(length(g-vec2(min(1.,z.z*60.)*y.w*1.5,0.))/y.w*(1.+z.z)-z.w,i)*on*(1.-A);
  float a=atan(g.y,g.x), edge=y.x+3.*sin(a*23.)+2.*sin(a*61.);
  float full=(1.-smoothstep(edge-1.5,edge+1.5,l))*smoothstep(c.z*.985,c.z*1.01,l);
  o3*=mix(vec3(1.),RED,max(full,B)); o3=mix(o3,vec3(.075,.07,.072),A);
}
gl_FragColor=vec4(o3,1.);}`,
  });

  constructor() {
    const quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  /** True when the picture cannot go to the window as it is. */
  get needed(): boolean {
    const off = Math.abs(this.red.x - this.black.x) + Math.abs(this.red.y - this.black.y);
    return (
      off + Math.abs(this.black.x) >= 0.0002 ||
      this.mono >= 0.002 ||
      this.roll < 1 ||
      Boolean(this.field?.cover) ||
      this.part !== 1
    );
  }

  /** `same` when the picture under the plates is the one of the last frame: then only the plates move. */
  draw(gl: WebGLRenderer, same = false): void {
    if (!this.needed) return;
    gl.getDrawingBufferSize(this.size);
    if (this.copy?.image.width !== this.size.x || this.copy.image.height !== this.size.y) {
      this.copy?.dispose();
      this.copy = new FramebufferTexture(this.size.x, this.size.y);
      this.copy.minFilter = this.copy.magFilter = LinearFilter;
    }
    if (!same) gl.copyFramebufferToTexture(this.copy);
    const u = this.material.uniforms;
    if (u.t && u.o && u.m && u.q && u.n && u.y && u.z && u.d) {
      const [w, h] = [innerWidth, this.size.y / (this.size.x / innerWidth)];
      const f = this.field;
      const far = Math.hypot(w, h);
      (u.n.value as Vector2).set(w, h);
      (u.z.value as Vector4).set((f?.cover ?? 0) * far, f?.ink ?? 0, this.apart, this.beat);
      (u.y.value as Vector4).set((f?.flood ?? 0) * far, f?.wave ?? 0, f?.phase ?? 0, 9);
      (u.q.value as Vector3).set(this.part, 0.5 / this.size.x, 0.5 / this.size.y);
      u.t.value = this.copy;
      u.d.value = f?.bare ?? 0;
      u.o.value = this.roll;
      u.m.value = this.mono;
    }
    const clear = gl.autoClear;
    gl.autoClear = false;
    gl.render(this.scene, this.camera);
    gl.autoClear = clear;
  }

  dispose(): void {
    this.copy?.dispose();
    this.material.dispose();
  }
}

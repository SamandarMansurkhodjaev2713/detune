import {
  FramebufferTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
} from 'three';

/**
 * Pulls the finished picture apart into its two printing plates and lays them back out of register.
 * The black plate is the red channel; the red plate is what the other two lack against it.
 * In register the sum is the picture itself, so the pass is skipped.
 */
export class Plates {
  readonly shift = new Vector2();
  /** 1 takes the red ink away. */
  mono = 0;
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
      s: { value: new Vector2() },
      m: { value: 0 },
      w: { value: 0.96 },
    },
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
uniform sampler2D t;uniform vec2 s;uniform float m,w;varying vec2 v;
vec3 at(vec2 p){vec2 i=step(0.,p)*step(p,vec2(1.));return mix(vec3(w),texture2D(t,p).rgb,i.x*i.y);}
void main(){vec3 k=at(v+s),r=at(v-s);vec2 red=clamp(r.gb/max(r.r,.004),0.,1.15);
gl_FragColor=vec4(k.r*mix(vec3(1.,red),vec3(1.),m),1.);}`,
  });

  constructor() {
    const quad = new Mesh(new PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  draw(gl: WebGLRenderer): void {
    if (Math.abs(this.shift.x) + Math.abs(this.shift.y) < 0.0002 && this.mono < 0.002) return;
    gl.getDrawingBufferSize(this.size);
    if (this.copy?.image.width !== this.size.x || this.copy.image.height !== this.size.y) {
      this.copy?.dispose();
      this.copy = new FramebufferTexture(this.size.x, this.size.y);
      this.copy.minFilter = this.copy.magFilter = LinearFilter;
    }
    gl.copyFramebufferToTexture(this.copy);
    const u = this.material.uniforms;
    if (u.t && u.s && u.m) {
      u.t.value = this.copy;
      u.s.value = this.shift;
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

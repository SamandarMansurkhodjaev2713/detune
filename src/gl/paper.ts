import {
  Mesh,
  type MeshStandardMaterial,
  PlaneGeometry,
  type Texture,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { colour, INK, RED, surface, tex } from './materials';

/** The sheet the instrument stands on. Two plates are printed on it, one slightly out of tune. */
export class Paper {
  readonly mesh: Mesh<PlaneGeometry, MeshStandardMaterial>;
  readonly u = {
    uRect: { value: new Vector4(-3, -3, 3, -0.18) },
    uInk: { value: 0.5 },
    uFrom: { value: 0 },
    uTo: { value: 0 },
    uK: { value: 0 },
    /** Difference between the two pitches, already enlarged for the eye. */
    uApart: { value: 0 },
    /** Beats so far: the red plate moves one line per beat. */
    uBeat: { value: 0 },
    uCut: { value: 1 },
    uPeak: { value: 0 },
    uCentre: { value: new Vector2(0.09, -0.2) },
    uPitch: { value: 0.0024 },
    uShade: { value: 1 },
    /** The number of a step: where, which field of the atlas, and how it is printed. */
    uNum: { value: null as Texture | null },
    uNumAt: { value: new Vector4(0, 0, 1, 1) },
    uNumOf: { value: new Vector2() },
    uNumInk: { value: new Vector3() },
  };

  constructor(ao: Texture) {
    const material = surface({
      key: 'paper',
      color: '#ffffff',
      roughness: 0.94,
      // a shadow is sharp where it leaves the instrument and loses its edge on the way
      // (parts lifted off the case throw a wider one)
      soft: 'mix(1.6,11.+17.*(1.-uShade),smoothstep(0.,.075,length(max(abs(vW.xz)-vec2(.186,.094),0.))))',
      // the sun stands at 45 degrees, so a shadow is as long as the instrument is high
      bare: 'length(max(abs(vW.xz)-vec2(.186,.094),0.))>.056+.3*(1.-uShade)',
      uniforms: {
        ...this.u,
        uAo: tex(ao),
        uInkC: { value: colour(INK) },
        uRedC: { value: colour(RED) },
      },
      head: /* glsl */ `
uniform sampler2D uAo,uNum; uniform vec4 uRect,uNumAt; uniform vec2 uNumOf; uniform vec3 uNumInk; uniform vec2 uCentre; uniform vec3 uInkC,uRedC;
uniform float uInk,uFrom,uTo,uK,uApart,uBeat,uCut,uPeak,uPitch,uShade;
float phase(float m,vec2 p,float red){
  float q=1.+uApart*red, on=min(1.,uApart*40.);
  if(m<.5) return (p.x+.02)/uPitch*q+p.y/uPitch*red*on*(.012+uApart*.12)+uBeat*red;
  if(m<1.5) return length(p-uCentre-vec2(red*on*.0035,0.))/uPitch*q-uBeat*red;
  return p.y/uPitch*q+p.x/uPitch*red*on*(.010+uApart*.16)+uBeat*red;
}
float thick(float m,vec2 p){
  if(m<.5||m>1.5) return uInk;
  // rings are harmonics: the outer ones go first when the filter shuts
  float r=length(p-uCentre)/.21;
  return uInk*(1.-smoothstep(uCut-.12,uCut+.05,r))+uPeak*.3*exp(-pow((r-uCut)/.05,2.))*step(.01,uInk);
}
// the atlas is small, so an edge is cut anew at the size it is seen
float digit(vec2 q){
  float s=texture2D(uNum,(uNumOf+.5+.5*clamp(q,-1.,1.))*.25).r, w=max(fwidth(s)*.7,.02);
  return smoothstep(.5-w,.5+w,s)*step(max(abs(q.x),abs(q.y)),1.);
}
float cover(float f,float d,out float far){
  float w=fwidth(f), t=abs(fract(f)-.5)*2.; far=smoothstep(.28,.6,w);
  return clamp((d-t)/(2.*w+1e-5)+.5,0.,1.)*step(.004,d);
}`,
      tint: /* glsl */ `
  vec2 p=vW.xz;
  // on most stops of the page there is one drawing, not two on the way from one to the other
  float a=phase(uFrom,p,0.), b=phase(uFrom,p,1.), d=thick(uFrom,p), fa, fb;
  if(uK>0.){ a=mix(a,phase(uTo,p,0.),uK); b=mix(b,phase(uTo,p,1.),uK); d=mix(d,thick(uTo,p),uK); }
  d=clamp(d,0.,.94);
  float A=cover(a,d,fa), B=cover(b,d,fb), k=max(fa,fb);
  // where lines are finer than a pixel the exact average is used, so the beat stays and the grid does not shimmer
  float open=min(d,1.-d)*abs(fract(a-b+.5)-.5)*2.;
  A=mix(A,d,k); float R=mix(B*(1.-A),open,k);
  vec2 e=fwidth(p)*.7;
  vec2 i=smoothstep(uRect.xy-e,uRect.xy+e,p)*(1.-smoothstep(uRect.zw-e,uRect.zw+e,p));
  float on=i.x*i.y; A*=on; R*=on;
  if(uNumInk.x>.001){
    vec2 q=vec2(p.x-uNumAt.x,uNumAt.y-p.y)/uNumAt.zw; float f1,f2;
    float a1=cover(a,.42,f1), b1=cover(b,.42,f2); a1=mix(a1,.42,f1); b1=mix(b1,.42,f2);
    float NA=digit(q)*mix(a1,1.,uNumInk.y)*uNumInk.x, NB=digit(q-vec2(uNumInk.z,-uNumInk.z*.35))*mix(b1,1.,uNumInk.y)*uNumInk.x;
    A=max(A,NA); R=max(R*(1.-NA),NB*(1.-A));
  }
  // ink soaks in unevenly, so a large black is never quite flat
  if(A+R>0.){ float soak=.93+.07*n3(vec3(p*1500.,5.)); A*=soak; R*=soak; }
  float grain=.985+.03*n3(vec3(p*1900.,1.));
  diffuseColor.rgb=diffuseColor.rgb*grain*(1.-A-R)+uInkC*A+uRedC*R;`,
      shade: /* glsl */ `
  vec2 q=vec2(vW.x/.6+.5,.5-vW.z/.44);
  float in1=step(0.,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));
  // under the edge of a wooden side the shadow map starts a hair too late
  float foot=length(max(abs(vec2(abs(vW.x)-.1795,vW.z))-vec2(.0085,.095),0.));
  ao=mix(1.,mix(1.,texture2D(uAo,q,2.).r,in1)*mix(.3,1.,smoothstep(0.,.0036,foot)),uShade);`,
    });
    this.mesh = new Mesh(new PlaneGeometry(24, 24), material);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = -0.005;
    this.mesh.receiveShadow = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

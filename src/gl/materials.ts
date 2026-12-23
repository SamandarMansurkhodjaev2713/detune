import {
  Color,
  type IUniform,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  type Texture,
} from 'three';

export const RED = '#ea3417';
export const INK = '#131314';

/** Shared by every surface: position in the part's own metres and in the world. */
const HEAD_V = /* glsl */ `
varying vec3 vL; varying vec3 vW; varying vec3 vUp;`;
const BODY_V = /* glsl */ `
vL = position; vW = (modelMatrix * vec4(position, 1.)).xyz; vUp = normal;`;

export const NOISE = /* glsl */ `
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return n3(p)*.5+n3(p*2.1+7.)*.27+n3(p*4.3+3.)*.15+n3(p*8.7)*.08;}`;

export interface Surface extends MeshStandardMaterialParameters {
  uniforms?: Record<string, IUniform>;
  /** Extra declarations for the fragment stage. */
  head?: string;
  /** Changes diffuseColor.rgb. */
  tint?: string;
  /** Changes roughnessFactor. */
  rough?: string;
  /** Sets float ao, 0 shut to 1 open. */
  shade?: string;
  /** Adds to totalEmissiveRadiance. */
  glow?: string;
  key: string;
}

/** A physically based material with room for the few lines each part needs. */
export function surface(o: Surface): MeshStandardMaterial {
  const {
    uniforms = {},
    head = '',
    tint = '',
    rough = '',
    shade = '',
    glow = '',
    key,
    ...rest
  } = o;
  const m = new MeshStandardMaterial(rest);
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>${HEAD_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${BODY_V}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>${HEAD_V}${NOISE}${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{${tint}}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{${rough}}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{${glow}}`)
      .replace(
        '#include <aomap_fragment>',
        `{float ao=1.;${shade}
        reflectedLight.indirectDiffuse*=ao;reflectedLight.directDiffuse*=mix(1.,ao,.55);
        reflectedLight.indirectSpecular*=ao*ao;}`,
      );
  };
  return m;
}

/** Fingers and packing leave plastic a little uneven. */
export const WORN = 'roughnessFactor+=(fbm(vL*85.)-.5)*.16;';

export const WOODS = {
  walnut: ['#6b4327', '#2e1a0e', 0.5],
  ash: ['#d8bf98', '#a98559', 0.52],
  black: ['#232122', '#0c0b0c', 0.46],
} as const;
export type Side = keyof typeof WOODS;

export interface WoodUniforms extends Record<string, IUniform> {
  uEarly: IUniform<Color>;
  uLate: IUniform<Color>;
}
/** Growth rings of a trunk that ran along the side, cut flat; pores follow the grain. */
export function wood(u: WoodUniforms): MeshStandardMaterial {
  return surface({
    key: 'wood',
    roughness: 0.5,
    uniforms: u,
    head: 'uniform vec3 uEarly;uniform vec3 uLate;',
    tint: /* glsl */ `
      vec3 p=vL*vec3(sign(vL.x),1.,1.);
      vec3 q=p+vec3(0.,.004*sin(p.z*21.),0.)+.006*(fbm(vec3(p.xy*30.,p.z*7.))-.5);
      float r=length(vec2(q.x-.150,q.y+.052))*430.;
      float ring=fract(r+.5*n3(vec3(p.xy*20.,p.z*5.)));
      float late=smoothstep(.35,.95,ring)*(1.-smoothstep(.95,1.,ring));
      float fibre=n3(vec3(p.xy*2600.,p.z*70.));
      float pore=smoothstep(.70,.86,n3(vec3(p.xy*1500.,p.z*75.)));
      float broad=fbm(vec3(p.xy*28.,p.z*6.)+4.);
      vec3 c=mix(uEarly,uLate,clamp(late*.62+(broad-.45)*1.1,0.,1.));
      c*=.86+.28*fibre; c=mix(c,uLate*.55,pore*.5);
      diffuseColor.rgb=c;`,
    rough: 'roughnessFactor+=(n3(vec3(vL.xy*1500.,vL.z*75.))-.5)*.22;',
    shade: 'ao=mix(.42,1.,smoothstep(-.008,.016,vL.y));',
  });
}

/** Occlusion baked from above and laid on by position. */
export const FROM_ABOVE = (w: number, d: number): string =>
  `texture2D(uAo,vec2(vL.x/${w.toFixed(4)}+.5,.5-vL.z/${d.toFixed(4)}),1.).r`;
export const colour = (hex: string): Color => new Color(hex);
export const tex = (t: Texture): IUniform<Texture> => ({ value: t });

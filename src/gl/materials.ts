import {
  Color,
  type IUniform,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
  ShaderChunk,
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
  /** Changes metalnessFactor. */
  metal?: string;
  /** Changes the normal after the relief, in view space. */
  turn?: string;
  /** Sets float ao, 0 shut to 1 open. */
  shade?: string;
  /** Height of the surface at p, metres. Relief finer than a pixel fades instead of shimmering. */
  bump?: string;
  /** Softness of the shadow that falls on it, texels of the shadow map. */
  soft?: string;
  /** Where no shadow can fall: most of the sheet, and there nothing is looked up. */
  bare?: string;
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
    metal = '',
    turn = '',
    shade = '',
    glow = '',
    bump = '',
    soft = '1.9',
    bare = '',
    key,
    ...rest
  } = o;
  const m = new MeshStandardMaterial(rest);
  m.defines = { ...m.defines, SHADOW_TAPS: key === 'paper' ? 22 : 9 };
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>${HEAD_V}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${BODY_V}`);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>${HEAD_V}${NOISE}${head}${bump && `float relief(vec3 p){${bump}}`}`,
      )
      .replace(
        '#include <shadowmap_pars_fragment>',
        `#include <shadowmap_pars_fragment>\n${shadow(soft, bare)}`,
      )
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{${tint}}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n{${rough}}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n{${metal}}`)
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>\n${bump && RELIEF}{${turn}}`,
      )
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

/**
 * The stock filter turns its few samples by noise, which shows as grain on white. This one takes more
 * samples in a fixed pattern, and each surface says how soft its shadow is at this point.
 */
const shadow = (soft: string, bare: string): string => /* glsl */ `
float fall(sampler2DShadow map,vec2 size,float strength,float bias,float radius,vec4 c){
  c.xyz/=c.w;c.z+=bias;
  if(min(min(c.x,1.-c.x),min(c.y,1.-c.y))<0.||c.z>1.)return 1.;
  ${bare && `if(${bare})return 1.;`}
  float wide=${soft},sum=0.;
  for(int i=0;i<SHADOW_TAPS;i++)sum+=texture(map,vec3(c.xy+vogelDiskSample(i,SHADOW_TAPS,.7)*wide/size,c.z));
  return mix(1.,sum/float(SHADOW_TAPS),strength);
}`;
const LIGHTS = ShaderChunk.lights_fragment_begin.replaceAll(
  'getShadow( directionalShadowMap',
  'fall( directionalShadowMap',
);

/** The surface gradient method: the height is asked for at this pixel and at its two neighbours. */
const RELIEF = /* glsl */ `{
  vec3 dx=dFdx(vL),dy=dFdy(vL),sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
  float h=relief(vL),hx=relief(vL+dx)-h,hy=relief(vL+dy)-h;
  vec3 r1=cross(sy,normal),r2=cross(normal,sx);
  float det=dot(sx,r1)*faceDirection;
  vec3 g=sign(det)*(hx*r1+hy*r2);
  normal=normalize(abs(det)*normal-g);
}`;
/** How much of a detail of this size, in metres, survives at the present distance. */
export const FADE = 'float px=max(length(fwidth(vL)),1e-6);';
/** Paint baked on steel: a low orange peel with fine grit in it. */
export const POWDER = `${FADE}if(px>.0009)return 0.;return .000034*n3(p*820.)*(1.-smoothstep(.0003,.0009,px))+.000016*n3(p*2600.)*(1.-smoothstep(.0001,.0003,px));`;
/** Spark texture of a mould: finer and sharper than paint. */
export const GRAIN =
  'if(px>.001)return 0.;float grain=.000022*n3(p*2100.)*(1.-smoothstep(.00014,.0004,px))+.000024*n3(p*700.)*(1.-smoothstep(.0003,.001,px));';
export const MOULD = `${FADE}${GRAIN}return grain;`;

/** Fingers and packing leave plastic a little uneven. */
export const WORN = 'roughnessFactor+=(fbm(vL*85.)-.5)*.16;';
/** Skin leaves a thin shine where a part is held: on the rim, in patches. */
export const HANDLED =
  'float hold=smoothstep(.42,.62,fbm(vL*150.+2.));roughnessFactor-=.13*hold*smoothstep(.004,.012,vL.y);';
/** Dirt between the flutes of a grip. The outline of the crests and the depth of a flute, metres. */
export const GRIP = (outline: string, depth: string): string => `
  float side=1.-smoothstep(.35,.6,vUp.y);float in0=(${outline})-length(vL.xz);
  float low=smoothstep(0.,${depth},in0)*step(in0,.002);
  diffuseColor.rgb*=1.-side*.42*low;diffuseColor.rgb+=side*.03*(1.-smoothstep(0.,${depth}*.3,abs(in0)));`;
/** Dust settles on what faces up and is never touched. */
export const DUST =
  'float up=smoothstep(.75,1.,vUp.y);float d=smoothstep(.52,.8,fbm(vL*190.+9.));diffuseColor.rgb+=.05*up*d;';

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
      float r=length(vec2(q.x-.150,q.y+.052))*560.;
      float ring=fract(r+.5*n3(vec3(p.xy*20.,p.z*5.)));
      float late=smoothstep(.35,.95,ring)*(1.-smoothstep(.95,1.,ring));
      float fibre=n3(vec3(p.xy*2600.,p.z*70.));
      float pore=smoothstep(.70,.86,n3(vec3(p.xy*1500.,p.z*75.)));
      float broad=fbm(vec3(p.xy*28.,p.z*6.)+4.);
      vec3 c=mix(uEarly,uLate,clamp(late*.62+(broad-.45)*1.1,0.,1.));
      c*=.86+.28*fibre; c=mix(c,uLate*.55,pore*.5);
      // a cut across the grain drinks more oil and stays darker
      float end=smoothstep(.6,.9,abs(vUp.z));
      float dot0=smoothstep(.62,.85,n3(vec3(p.xy*3600.,1.)))*(1.-smoothstep(.0001,.0004,fwidth(p.y)));
      c=mix(c,mix(uEarly,uLate,clamp(late*.55+(broad-.4)*.8,0.,1.))*vec3(.62,.58,.56)*(1.-.4*dot0),end);
      diffuseColor.rgb=c;`,
    // open pores are cut lines in the relief and have no oil film in them
    rough: 'roughnessFactor+=(n3(vec3(vL.xy*1500.,vL.z*75.))-.5)*.3;',
    bump: `${FADE}return .00006*n3(vec3(p.xy*1500.,p.z*75.))*(1.-smoothstep(.0003,.0012,px))+.00012*fbm(vec3(p.xy*240.,p.z*16.));`,
    shade: 'ao=mix(.42,1.,smoothstep(-.008,.016,vL.y));',
  });
}

/** A line of paint in the moulding, from the middle of the top over the edge. Ends of the line, metres. */
export const POINTER = (half: number, from: number, to: number, low: number): string => {
  const [h, a, b, y] = [half, from, to, low].map((v) => v.toFixed(5));
  return `
  float lw=fwidth(vL.x)*.7+1e-6;float ld=fwidth(vL.z)*.7+1e-6;
  float line=(1.-smoothstep(${h}-lw,${h}+lw,abs(vL.x)))*smoothstep(${a}-ld,${a}+ld,-vL.z)
    *(1.-smoothstep(${b}-ld,${b}+ld,-vL.z))*step(${y},vL.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.85,.82),line);`;
};
/** The same line as a groove: paint lies in the moulding, a sixth of a millimetre deep, and has two edges. */
export const GROOVE = (half: number, from: number, to: number, low: number): string => {
  const [h, a, b, y] = [half, from, to, low].map((v) => v.toFixed(5));
  return `-.00016*(1.-smoothstep(${h}-.00012,${h}+.0001,abs(p.x)))*smoothstep(${a}-.0002,${a}+.0002,-p.z)
    *(1.-smoothstep(${b}-.0002,${b}+.0002,-p.z))*step(${y},p.y)*(1.-smoothstep(.0002,.0007,px))`;
};
/** Occlusion baked from above and laid on by position. */
export const FROM_ABOVE = (w: number, d: number): string =>
  `texture2D(uAo,vec2(vL.x/${w.toFixed(4)}+.5,.5-vL.z/${d.toFixed(4)}),1.).r`;
export const colour = (hex: string): Color => new Color(hex);
export const tex = (t: Texture): IUniform<Texture> => ({ value: t });

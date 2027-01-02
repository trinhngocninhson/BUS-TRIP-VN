import * as THREE from 'three';
import { clamp, fbm, noise, ridged } from './noise.ts';

export const wind = { uTime: { value: 0 }, uWind: { value: 0.5 } };
type RGB = [number, number, number];
interface Tex { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture }
const cache = new Map<string, Tex>();
let maxAniso = 8;
export const setAnisotropy = (n: number): void => { maxAniso = n; };

/** Generates tileable albedo/normal/roughness maps. All surfaces in the game are procedural – no third-party images. */
function make(key: string, size: number, strength: number, f: (u: number, v: number) => { h: number; c: RGB; r: number }): Tex {
  const hit = cache.get(key);
  if (hit) return hit;
  const H = new Float32Array(size * size), C = new Uint8Array(size * size * 4), N = new Uint8Array(size * size * 4), R = new Uint8Array(size * size * 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const p = f(x / size, y / size);
    H[i] = p.h;
    for (let k = 0; k < 3; k++) C[i * 4 + k] = clamp(p.c[k]! * 255, 0, 255);
    C[i * 4 + 3] = 255; R[i * 4 + 1] = clamp(p.r * 255, 0, 255); R[i * 4 + 3] = 255;
  }
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i++) {
    const dx = (H[y * size + ((x + 1) % size)]! - H[y * size + ((x + size - 1) % size)]!) * strength, dy = (H[((y + 1) % size) * size + x]! - H[((y + size - 1) % size) * size + x]!) * strength;
    const l = 1 / Math.hypot(dx, dy, 1);
    N[i * 4] = (-dx * l * 0.5 + 0.5) * 255; N[i * 4 + 1] = (-dy * l * 0.5 + 0.5) * 255; N[i * 4 + 2] = (l * 0.5 + 0.5) * 255; N[i * 4 + 3] = 255;
  }
  const t = (d: Uint8Array, srgb: boolean): THREE.Texture => {
    const x = new THREE.DataTexture(d, size, size); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.anisotropy = maxAniso;
    if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.userData.shared = true; x.needsUpdate = true; return x;
  };
  const out = { map: t(C, true), normalMap: t(N, false), roughnessMap: t(R, false) };
  cache.set(key, out);
  return out;
}
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const TEX = {
  asphalt: () => make('asphalt', 512, 2.2, (u, v) => { const g = noise(u * 170, v * 170, 170), b = fbm(u * 4, v * 4, 4, 4); const k = 0.2 + g * 0.09 + (b - 0.5) * 0.09; return { h: g, c: [k, k, k * 1.02], r: 0.82 + g * 0.12 }; }),
  grass: () => make('grass', 512, 3, (u, v) => { const a = fbm(u * 6, v * 6, 5, 6), b = noise(u * 120, v * 60, 60 * 2), d = fbm(u * 24, v * 24, 3, 24); const c = mix(mix([0.16, 0.22, 0.07], [0.34, 0.37, 0.14], a), [0.42, 0.36, 0.2], Math.max(0, d - 0.62) * 2); return { h: b * 0.6 + d, c: mix(c, [0.08, 0.12, 0.04], b * 0.45), r: 0.95 }; }),
  rock: () => make('rock', 512, 7, (u, v) => {
    const cx = fbm(u * 5, v * 5, 5, 5), st = fbm(u * 3 + cx * 0.4, v * 14, 4, 0), cr = Math.pow(ridged(u * 8 + cx, v * 8 - cx, 3), 6);
    const eu = Math.min(u, 1 - u, 0.06) / 0.06, ev = Math.min(v, 1 - v, 0.06) / 0.06, e = eu * ev, h = cx * (1 - 0.35 * e) + st * 0.35 * e;
    return { h: h - cr * 0.12 * e, c: mix(mix([0.33, 0.33, 0.31], [0.6, 0.59, 0.55], h), [0.17, 0.18, 0.15], cr * 0.5 * e + Math.max(0, 0.42 - cx) * 1.6), r: 0.86 };
  }),
  soil: () => make('soil', 256, 3, (u, v) => { const a = fbm(u * 5, v * 5, 5, 5), g = noise(u * 60, v * 60, 60); return { h: a + g * 0.3, c: mix([0.33, 0.23, 0.14], [0.55, 0.42, 0.28], a * 0.8 + g * 0.2), r: 0.96 }; }),
  bark: () => make('bark', 256, 5, (u, v) => { const a = fbm(u * 18, v * 3, 4, 0), w = Math.min(u, 1 - u, 0.05) / 0.05; return { h: a * w, c: mix([0.2, 0.15, 0.1], [0.47, 0.4, 0.32], a), r: 0.95 }; }),
  plaster: () => make('plaster', 256, 1.2, (u, v) => { const a = fbm(u * 6, v * 6, 5, 6); return { h: a, c: [0.86 + a * 0.12, 0.85 + a * 0.12, 0.82 + a * 0.13], r: 0.9 }; }),
  brick: () => make('brick', 512, 4, (u, v) => { // terracotta paving, brick bond
    const row = Math.floor(v * 8), x = u * 4 + (row % 2) * 0.5, fx = x - Math.floor(x), fy = v * 8 - row, j = fx < 0.02 || fx > 0.98 || fy < 0.035 || fy > 0.965; const id = noise((Math.floor(x) % 4) * 3.7 + 0.5, row * 5.3 + 0.5), n = fbm(u * 20, v * 20, 3, 20);
    return j ? { h: 0, c: [0.72, 0.68, 0.6], r: 0.95 } : { h: 0.6 + n * 0.15, c: mix([0.6, 0.23, 0.14], [0.76, 0.34, 0.22], id * 0.6 + n * 0.4), r: 0.72 }; }),
  slate: () => make('slate', 512, 3, (u, v) => { // grey-blue glazed paving of the terrace
    const fx = (u * 6) % 1, fy = (v * 6) % 1, j = fx < 0.025 || fx > 0.975 || fy < 0.025 || fy > 0.975, id = noise(Math.floor(u * 6) * 2.3 + 0.5, Math.floor(v * 6) * 4.1 + 0.5), n = fbm(u * 24, v * 24, 3, 24);
    return j ? { h: 0, c: [0.5, 0.54, 0.58], r: 0.8 } : { h: 0.5 + n * 0.06, c: mix([0.27, 0.36, 0.46], [0.4, 0.49, 0.58], id * 0.5 + n * 0.5), r: 0.38 + n * 0.15 }; }),
  roof: () => make('roof', 256, 6, (u, v) => { const fx = (u * 8) % 1, fy = (v * 8) % 1, h = Math.sin(fx * Math.PI) * 0.7 + (1 - fy) * 0.4, n = noise(Math.floor(u * 8) + 0.5, Math.floor(v * 8) * 3 + 0.5); return { h, c: [0.78 + n * 0.2, 0.78 + n * 0.2, 0.78 + n * 0.2], r: 0.55 }; }),
  fabric: () => make('fabric', 128, 2.5, (u, v) => { const a = (Math.sin(u * Math.PI * 64) * Math.sin(v * Math.PI * 64) + 1) / 2, n = noise(u * 32, v * 32, 32), k = 0.75 + a * 0.2 + n * 0.05; return { h: a, c: [k, k, k], r: 0.95 }; }),
};
export interface StdOpts { color?: THREE.ColorRepresentation; repeat?: [number, number]; rough?: number; metal?: number; normal?: number; side?: THREE.Side; vertexColors?: boolean }
export function std(tex: Tex | null, o: StdOpts = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? '#fff', roughness: o.rough ?? 1, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, vertexColors: o.vertexColors ?? false });
  if (tex) {
    const c = (t: THREE.Texture): THREE.Texture => { if (!o.repeat) return t; const x = t.clone(); x.repeat.set(...o.repeat); x.userData = {}; return x; };
    m.map = c(tex.map); m.normalMap = c(tex.normalMap); m.roughnessMap = c(tex.roughnessMap); m.normalScale.setScalar(o.normal ?? 1);
  }
  return m;
}
export function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t;
}
const NOISE_GLSL = /* glsl */ `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vfbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+7.1;a*=.5;}return s;}`;

/** Slope- and noise-blended grass/soil/rock with triplanar rock. Attribute aKind: 0 wild, 1 bare soil, 2 rice paddy. */
export function terrainMaterial(rockBias = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const g = TEX.grass(), r = TEX.rock(), s = TEX.soil();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tG: { value: g.map }, tR: { value: r.map }, tS: { value: s.map }, uBias: { value: rockBias } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind;varying float vKind;varying vec3 vWP;varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind=aKind;vWP=(modelMatrix*vec4(position,1.)).xyz;vWN=normalize(mat3(modelMatrix)*normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tG,tR,tS;uniform float uBias;varying float vKind;varying vec3 vWP;varying vec3 vWN;float gH;${NOISE_GLSL}
      vec3 tri(sampler2D t,vec3 p,vec3 n){vec3 w=pow(abs(n),vec3(4.));w/=w.x+w.y+w.z;return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}`)
      .replace('#include <map_fragment>', `
      vec3 wn=normalize(vWN);float macro=vfbm(vWP.xz*.018),mid=vfbm(vWP.xz*.21);
      vec3 cg=mix(texture2D(tG,vWP.xz*.23).rgb,texture2D(tG,vWP.zx*.061).rgb,.45)*mix(vec3(.75,.9,.7),vec3(1.25,1.12,.85),macro);
      vec3 cr=mix(tri(tR,vWP*.11,wn),tri(tR,vWP*.029+3.1,wn),.5)*mix(.75,1.15,mid);
      cr=mix(cr,cr*vec3(.62,.72,.5),smoothstep(.45,.75,macro)*.7);
      vec3 cs=texture2D(tS,vWP.xz*.17).rgb;
      float slope=1.-wn.y;float kr=smoothstep(.3,.52,slope+(mid-.5)*.28+uBias);
      vec3 c=mix(cg,cr,kr);
      float soil=clamp(1.-abs(vKind-1.),0.,1.);c=mix(c,cs*mix(.8,1.1,mid),soil*(.55+.45*mid));
      float rice=clamp(vKind-1.,0.,1.);float rp=vWP.x*18.+sin(vWP.z*2.)*.6;float rows=mix(.5,.5+.5*sin(rp),1.-smoothstep(.25,.9,fwidth(rp)));
      c=mix(c,mix(vec3(.13,.19,.05),vec3(.42,.47,.13),rows*.6+mid*.4),rice);
      gH=dot(c,vec3(.33));diffuseColor.rgb*=c;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {float d=length(vViewPosition);if(d<140.){vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1)*faceDirection;
      vec3 gr=sign(det)*(dFdx(gH)*r1+dFdy(gH)*r2)*.35*(1.-d/140.);normal=normalize(abs(det)*normal-gr);}}`);
  };
  return m;
}
function leafLights(): string {
  const lb = THREE.ShaderChunk.lights_fragment_begin, call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', j = lb.indexOf(call, lb.indexOf('NUM_DIR_LIGHTS > 0'));
  if (j < 0) return lb;
  return lb.slice(0, j + call.length) + `
    { float tr=pow(max(dot(-geometryViewDir,directLight.direction),0.),6.),bk=max(0.,-dot(geometryNormal,directLight.direction));
      reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*vec3(1.1,1.25,.5)*(tr*2.4+bk*.4); }` + lb.slice(j + call.length);
}
/** Wind sway for instanced foliage: amplitude grows with height; phase from world position. */
export function foliage(m: THREE.MeshStandardMaterial, amp: number): THREE.MeshStandardMaterial {
  const patch = (sh: THREE.WebGLProgramParametersWithUniforms): void => {
    sh.uniforms.uTime = wind.uTime; sh.uniforms.uWind = wind.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
      #ifdef USE_INSTANCING
        vec3 o=instanceMatrix[3].xyz;
      #else
        vec3 o=vec3(0.);
      #endif
      float h=max(0.,position.y),ph=o.x*.13+o.z*.17;float gust=.6+.4*sin(uTime*.5+o.x*.02+o.z*.03);
      float k=${amp.toFixed(3)}*(.25+uWind*1.6)*gust*h*h/(h+4.);
      transformed.x+=k*(sin(uTime*1.3+ph)+.35*sin(uTime*3.7+ph*2.+position.z*1.7));transformed.z+=k*.6*cos(uTime*1.1+ph+position.x);}`);
    // Leaf cards: keep crown normals on both faces, undo dark mip bleeding and keep coverage at distance.
    if (m.alphaTest > 0) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
        vec4 lf=texture2D(map,vMapUv);vec2 lx=vMapUv*256.;float lm=max(0.,.5*log2(max(dot(dFdx(lx),dFdx(lx)),dot(dFdy(lx),dFdy(lx)))));
        diffuseColor.rgb*=lf.rgb/max(lf.a,.12);diffuseColor.a=min(1.,lf.a*(1.+lm*.3));
      #endif`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
      // Subsurface look: sunlight passing through the leaf toward the camera (and onto its back face) tints it bright yellow-green.
      .replace('#include <lights_fragment_begin>', leafLights());
  };
  m.onBeforeCompile = patch;
  m.customProgramCacheKey = () => `foliage${amp}`;
  return m;
}
/** Hanging cloth strips: flutter grows with uv.y. */
export function flagCloth(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind.uTime; sh.uniforms.uWind = wind.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {float f=1.-uv.y,p=position.x*3.1+position.z*2.7+position.y*1.9;float k=f*(.06+uWind*.24);transformed+=normal*k*sin(uTime*4.+p)+vec3(.5,.12,.35)*k*sin(uTime*2.3+p*.6);}`);
  };
  return m;
}
export const lib = { shared: new Set<THREE.Material>() };
/** Frees GPU memory of a world; textures flagged `shared` stay cached. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) {
      if (lib.shared.has(mat)) continue;
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && !v.userData.shared) v.dispose();
      mat.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose();
  });
  root.removeFromParent();
}

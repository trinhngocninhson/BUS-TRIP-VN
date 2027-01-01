import * as THREE from 'three';
import { ROUTE } from '../../../Shared/route.ts';
import { canvasTex, disposeTree, lib, std, terrainMaterial, TEX, wind } from './materials.ts';
import { at, Builder, gridGeometry, instanced, mesh } from './geo.ts';
import { clamp, noise, rng, smooth } from './noise.ts';
import { plant, type Species } from './vegetation.ts';
import { fx, fy, ground, HALF, heading, kind, layby, LOOP, pointAt, riverY, STOP, village, worldGround, wrap } from './routePath.ts';
import type { QualityProfile } from '../core/quality.ts';

export interface World { readonly id: string; readonly root: THREE.Group; update(dt: number, focus: THREE.Vector3): void; groundAt(x: number, z: number, y: number): number | null; dispose(): void }
export const CHUNK = 100;
const LAT = [-420, -340, -280, -230, -190, -160, -135, -115, -100, -90, -80, -70, -60, -50, -42, -35, -29, -24, -20, -16, -13, -10.5, -8.5, -7, -HALF, -3, 0, 3, HALF, 7, 8.5, 9.8, 11.2, 12.5, 14, 16, 19, 23, 28, 34, 41, 49, 58, 68, 80, 94, 110, 130, 155, 185, 220, 260, 310, 370, 440];

let roadMat: THREE.MeshStandardMaterial | null = null;
export const laneMode = { value: 0 };
function roadMaterial(): THREE.MeshStandardMaterial {
  if (roadMat) return roadMat;
  const m = std(TEX.asphalt(), { normal: 0.6 }), t = TEX.asphalt();
  m.userData.wet = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOne = laneMode; sh.uniforms.uWet = m.userData.wet as { value: number }; sh.uniforms.tA = { value: t.map };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vR;varying float vK;attribute float aKind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=uv;vK=aKind;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vR;varying float vK;uniform float uOne,uWet;uniform sampler2D tA;float ln(float d,float w){float a=fwidth(vR.x);return 1.-smoothstep(w-a,w+a,abs(d));}
// Procedural road surface in road coordinates (x across in m, y along in m): it is fixed to the road, so it streams past the bus.
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}
vec3 roadNoise(vec3 a,out float rough){
  vec2 r=vR; float px=max(fwidth(r.x),fwidth(r.y));
  // broad discolouration (sun-bleached / darker strips) and blotches
  float big=fb(r*vec2(.18,.035)),mid=fb(r*vec2(.9,.45)+3.7);
  a*=.86+.22*big+.12*(mid-.5);
  // patch repairs: darker rectangles, one in a few cells of 2.6 m x 7 m, with a lighter rim
  vec2 cell=floor(vec2(r.x/2.6,r.y/7.)),fc=fract(vec2(r.x/2.6,r.y/7.)); float hp=h21(cell+.5);
  vec2 lo=vec2(.12,.08)+.2*vec2(h21(cell+3.1),h21(cell+7.3)),hi=lo+vec2(.45,.5)+.25*vec2(h21(cell+9.9),h21(cell+1.7));
  float inP=step(.9,hp)*step(lo.x,fc.x)*step(fc.x,hi.x)*step(lo.y,fc.y)*step(fc.y,hi.y);
  float rim=inP*(1.-step(lo.x+.025,fc.x)*step(fc.x,hi.x-.025)*step(lo.y+.012,fc.y)*step(fc.y,hi.y-.012));
  a=mix(a,a*.84,inP*(1.-rim)); a=mix(a,a*1.12,rim*.6);
  // cracks: thin dark ridges of a warped noise, fading out where they would alias
  float cn=abs(fb(r*vec2(.55,.22)+fb(r*.3)*2.)-.5); float crack=(1.-smoothstep(.0,.012+px*.05,cn))*step(.55,fb(r*vec2(.08,.05)+11.))*(1.-smoothstep(.15,.6,px));
  a*=1.-.55*crack;
  // oil and tyre stains along the middle of each lane, aggregate speckle near the camera
  float lane=exp(-pow((abs(abs(r.x)-2.)),2.)*3.); a*=1.-.18*lane*smoothstep(.45,.75,fb(r*vec2(.6,.12)+5.));
  float sp=h21(floor(r*38.)); a*=1.+(step(.93,sp)*.35-step(sp,.06)*.25)*(1.-smoothstep(.01,.05,px));
  rough=.08*(mid-.5)-.12*lane+.06*inP;
  return a;
}`)
      .replace('#include <map_fragment>', `vec3 a=texture2D(tA,vR*.31).rgb*mix(.8,1.15,texture2D(tA,vR*.043).r*4.);float rN;a=roadNoise(a,rN);
        float trk=exp(-pow((abs(abs(vR.x)-2.)-.85)*2.4,2.));a*=1.-.16*trk;
        float worn=.72+.28*step(.3,texture2D(tA,vR*.7).r*3.8);float dash=step(fract(vR.y/9.),.38);
        float c=ln(vR.x,.075)*mix(max(dash,step(.5,vK)),dash,uOne);a=mix(a,mix(vec3(.72,.52,.08),vec3(.74),uOne),c*worn);
        a=mix(a,vec3(.74),max(ln(vR.x+4.85,.075),ln(vR.x-4.85,.075))*worn*.95);
        float wf=fb(vR*vec2(.21,.07)+40.),wl=clamp(uWet*1.9-(1.-wf)*.95,0.,1.);
        float pud=smoothstep(.6,.68,fb(vR*vec2(.34,.1)+21.)+trk*.1)*smoothstep(.45,1.,uWet);
        diffuseColor.rgb*=a*mix(1.,.55,wl)*mix(1.,.72,pud);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,pud));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+rN,.3,1.);roughnessFactor=mix(roughnessFactor,.2+.25*texture2D(tA,vR*.05).r,wl*.9);roughnessFactor=mix(roughnessFactor,.03,pud);');
  };
  roadMat = m; lib.shared.add(m); return m;
}
let shared: { terrain: THREE.Material; water: THREE.Material; vc: THREE.Material; metal: THREE.Material; rail: THREE.BufferGeometry; post: THREE.BufferGeometry; pole: THREE.BufferGeometry; houses: THREE.BufferGeometry[]; km: Map<string, THREE.Texture>; wire: THREE.Material } | null = null;
function house(i: number): THREE.BufferGeometry {
  const r = rng(i * 31 + 7), b = new Builder(), w = 4.6 + r() * 1.2, fl = 1 + (i % 3), d = 11, wall = ['#d9cfa8', '#c8d3c5', '#e2dcd0', '#cbb58f', '#b9c7d4', '#dcc0a8'][i % 6]!, trim = '#efeae0';
  b.box(w, 0.3, d + 1.6, 0, 0.05, 0.6, '#8f8a80');
  for (let f = 0; f < fl; f++) {
    const y = 0.2 + f * 3.4; b.box(w, 3.4, d, 0, y + 1.7, 0, wall); b.box(w + 0.16, 0.22, d + 0.3, 0, y + 3.36, 0.1, trim);
    if (f === 0) { b.box(w - 0.7, 2.7, 0.06, 0, y + 1.4, d / 2 + 0.02, '#39434a'); for (let k = 0; k < 9; k++) b.box(0.035, 2.7, 0.05, -w / 2 + 0.6 + k * ((w - 1.2) / 8), y + 1.4, d / 2 + 0.07, '#7d868b'); b.box(w + 0.1, 0.07, 2.2, 0, y + 3.0, d / 2 + 1.0, i % 2 ? '#3e6f93' : '#8d3b2f', 0.14); }
    else { b.box(1.3, 1.5, 0.08, -w * 0.22, y + 1.8, d / 2 + 0.02, '#2f3b44'); b.box(1.0, 2.2, 0.08, w * 0.24, y + 1.3, d / 2 + 0.02, '#54402f'); b.box(1.46, 0.1, 0.2, -w * 0.22, y + 1.0, d / 2 + 0.06, trim); b.box(w, 0.14, 1.1, 0, y + 0.05, d / 2 + 0.55, trim); b.box(w, 0.06, 0.06, 0, y + 1.0, d / 2 + 1.06, '#9aa1a3'); for (let k = 0; k < 12; k++) b.box(0.03, 0.95, 0.03, -w / 2 + (k * w) / 11, y + 0.55, d / 2 + 1.06, '#9aa1a3'); }
  }
  const top = 0.2 + fl * 3.4;
  if (i % 2) { b.box(w / 2 + 0.55, 0.1, d + 1, -w / 4 - 0.02, top + 0.62, 0.2, '#93402c', 0, 0, 0.48); b.box(w / 2 + 0.55, 0.1, d + 1, w / 4 + 0.02, top + 0.62, 0.2, '#93402c', 0, 0, -0.48); b.add(new THREE.ConeGeometry(1, 1, 4, 1), wall, at(0, top + 0.5, 0).multiply(new THREE.Matrix4().makeScale(w * 0.62, 1.05, d * 0.66)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4))); }
  else { b.cyl(0.55, 0.55, 1.1, w * 0.2, top + 1.0, -2, '#b9c0c4', 14, Math.PI / 2, Math.PI / 2); b.box(w, 0.7, 0.12, 0, top + 0.35, d / 2, trim); }
  const g = b.geometry(); g.userData.shared = true; return g;
}
function assets(): NonNullable<typeof shared> {
  if (shared) return shared;
  const vc = std(TEX.plaster(), { vertexColors: true, normal: 0.4 }), metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.75 });
  const water = new THREE.MeshStandardMaterial({ color: '#4c5f4e', roughness: 0.07, metalness: 0.25, transparent: true, opacity: 0.9 });
  water.onBeforeCompile = (sh) => { sh.uniforms.uTime = wind.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;varying vec3 vW;float wh(vec2 p){return sin(p.x*1.1+uTime*1.2)*.5+sin(p.x*.6-p.y*1.4+uTime*1.7)*.4+sin(p.y*2.9+p.x*2.1+uTime*2.6)*.2;}')
      .replace('#include <normal_fragment_maps>', 'float e=.06;vec2 q=vW.xz;float k=.035;vec3 wn=normalize(vec3(-(wh(q+vec2(e,0.))-wh(q-vec2(e,0.)))/(2.*e)*k,1.,-(wh(q+vec2(0.,e))-wh(q-vec2(0.,e)))/(2.*e)*k));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);'); };
  const wb = new Builder(); // W-beam guard rail, 4 m
  const prof = [[-0.16, 0], [-0.1, 0.05], [-0.04, 0.05], [0, 0], [0.04, 0.05], [0.1, 0.05], [0.16, 0]];
  for (let i = 0; i < prof.length - 1; i++) { const a = prof[i]!, b = prof[i + 1]!, l = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); wb.box(0.012, l + 0.004, 4.04, (a[1]! + b[1]!) / 2, 0.68 + (a[0]! + b[0]!) / 2, 0, '#c3c9cb', 0, 0, -Math.atan2(b[1]! - a[1]!, b[0]! - a[0]!)); }
  wb.box(0.09, 0.95, 0.12, -0.09, 0.35, 0, '#a5acae');
  const post = new Builder().cyl(0.075, 0.09, 0.95, 0, 0.42, 0, '#e8e6e0', 10).cyl(0.078, 0.078, 0.2, 0, 0.78, 0, '#b3261e', 10).geometry();
  const pole = new Builder().cyl(0.11, 0.18, 8.6, 0, 4.0, 0, '#aaa69c', 10).box(1.7, 0.1, 0.1, 0, 7.7, 0, '#8b8a86').cyl(0.05, 0.06, 0.18, -0.75, 7.85, 0, '#5b3b2c', 8).cyl(0.05, 0.06, 0.18, 0, 7.85, 0, '#5b3b2c', 8).cyl(0.05, 0.06, 0.18, 0.75, 7.85, 0, '#5b3b2c', 8).geometry();
  const rail = wb.geometry(); [rail, post, pole].forEach((g) => { g.userData.shared = true; });
  shared = { terrain: terrainMaterial(), water, vc, metal, rail, post, pole, houses: Array.from({ length: 6 }, (_, i) => house(i)), km: new Map(), wire: new THREE.LineBasicMaterial({ color: '#22252a' }) };
  [shared.terrain, water, vc, metal, shared.wire].forEach((m) => lib.shared.add(m));
  return shared;
}
function signTexture(lines: string[], bg: string, fg: string): THREE.Texture {
  return canvasTex(512, 256, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 512, 256); g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(14, 14, 484, 228); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => { g.font = `bold ${i ? 40 : 54}px "Segoe UI", Arial, sans-serif`; g.fillText(l, 256, 128 + (i - (lines.length - 1) / 2) * 68, 460); }); });
}
/** Text on road signs that depends on settings; set before the road world is (re)built. */
export const roadText = { station: 'Bến xe Thái Nguyên', dest: 'Chùa Thạch Long' };
export function sign(lines: string[], w = 3, h = 1.5, bg = '#0b4fa3', fg = '#fff', legs = 2.2): THREE.Group {
  const g = new THREE.Group(), p = mesh(new THREE.BoxGeometry(w, h, 0.05), new THREE.MeshStandardMaterial({ color: '#c9cdd0', roughness: 0.5, metalness: 0.4 })), f = mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), new THREE.MeshStandardMaterial({ map: signTexture(lines, bg, fg), roughness: 0.45 }), false);
  f.position.z = 0.03; p.position.y = f.position.y = legs + h / 2; g.add(p, f);
  for (const x of [-w * 0.38, w * 0.38]) { const l = mesh(new THREE.CylinderGeometry(0.045, 0.045, legs + h, 8), new THREE.MeshStandardMaterial({ color: '#9aa0a4', metalness: 0.6, roughness: 0.4 })); l.position.set(x, (legs + h) / 2, -0.06); g.add(l); }
  return g;
}

interface Chunk { i: number; root: THREE.Group; grass: THREE.Object3D[]; mid: THREE.Vector3 }
/** Streams 100 m chunks ahead of the bus and frees those behind it. */
export class RoadWorld implements World {
  readonly id = 'road'; readonly root = new THREE.Group();
  private chunks = new Map<number, Chunk>(); private building: Generator<void, Chunk> | null = null;
  stats = { loaded: 0, worstMs: 0 };
  constructor(private q: QualityProfile) { this.root.name = 'RoadWorld'; laneMode.value = 0; }
  setWet(w: number): void { (roadMaterial().userData.wet as { value: number }).value = w; }
  private range(s: number): number[] { const a = Math.floor((s - 220) / CHUNK), b = Math.floor((s + this.q.viewDistance) / CHUNK), out: number[] = []; for (let i = a; i <= b; i++) if (i >= -2 && i <= ROUTE.extent / CHUNK) out.push(i); return out; }
  /** Blocking-free initial load. `progress` receives real counts of finished chunks. */
  async load(s: number, progress: (n: number, total: number) => void, signal: AbortSignal): Promise<void> {
    const want = this.range(s).sort((a, b) => Math.abs(a - s / CHUNK) - Math.abs(b - s / CHUNK));
    for (let k = 0; k < want.length; k++) { if (signal.aborted) throw new Error('Đã huỷ tải'); if (!this.chunks.has(want[k]!)) { const it = this.build(want[k]!); let r = it.next(); while (!r.done) r = it.next(); this.add(r.value); } progress(k + 1, want.length); await new Promise((r) => setTimeout(r, 0)); }
  }
  isReady(s: number): boolean { const i = Math.floor(s / CHUNK); return this.chunks.has(i) && this.chunks.has(i + 1); }
  private add(c: Chunk): void { this.chunks.set(c.i, c); this.root.add(c.root); this.stats.loaded = this.chunks.size; }
  update(_dt: number, focus: THREE.Vector3): void {
    const s = -focus.z, want = this.range(s);
    for (const [i, c] of this.chunks) { if (i < want[0]! || i > want.at(-1)! + 1) { disposeTree(c.root); this.chunks.delete(i); continue; } const near = c.mid.distanceTo(focus) < this.q.grassDistance + 60; for (const g of c.grass) g.visible = near; }
    if (!this.building) { const next = want.filter((i) => !this.chunks.has(i)).sort((a, b) => Math.abs(a * CHUNK - s) - Math.abs(b * CHUNK - s))[0]; if (next !== undefined) this.building = this.build(next); }
    const t0 = performance.now();
    while (this.building && performance.now() - t0 < 4) { const r = this.building.next(); if (r.done) { this.add(r.value); this.building = null; } }
    this.stats.worstMs = Math.max(this.stats.worstMs * 0.99, performance.now() - t0);
  }
  groundAt(x: number, z: number): number | null { return worldGround(x, z); }
  private *build(ci: number): Generator<void, Chunk> {
    const a = assets(), root = new THREE.Group(), s0 = ci * CHUNK, cw = ((ci % (LOOP / CHUNK)) + LOOP / CHUNK) % (LOOP / CHUNK), r = rng(cw * 7919 + 13), grass: THREE.Object3D[] = [], rows = 25, step = CHUNK / rows;
    const lat = (s: number, i: number): number => { const d = LAT[i]!; return d >= HALF && d < 16 ? d + layby(s) * 5 * (1 - smooth(9.8, 16, d)) : d; };
    const P = (s: number, d: number): [number, number, number] => { const p = pointAt(s, clamp(d, -140, 140)); return [p.x + (d - clamp(d, -140, 140)), ground(s, d), p.z]; };
    const terr = gridGeometry(LAT.length - 1, rows, (i, j) => { const s = s0 + j * step, d = lat(s, i), e = 1 + Math.abs(d) * 0.02, p = P(s, d), h = [ground(s, d + e), ground(s, d - e), ground(s + e, d), ground(s - e, d)]; const n = new THREE.Vector3((h[1]! - h[0]!) / (2 * e), 1, (h[2]! - h[3]!) / (2 * e)).normalize(); return { p, n: [n.x, n.y, n.z], k: kind(s, d) }; });
    root.add(mesh(terr, a.terrain, false)); yield;
    const RL = [-HALF, -4.85, -2.5, 0, 2.5, 4.85, HALF];
    const road = gridGeometry(RL.length - 1, rows, (i, j) => { const s = s0 + j * step, d = RL[i]! + (i === RL.length - 1 ? layby(s) * 5 : 0), p = pointAt(s, d); return { p: [p.x, p.y + (Math.abs(d) < 5 ? 0.03 * (1 - Math.abs(d) / 5) : 0), p.z], uv: [d, s], k: Math.abs(fx(s + 12) - 2 * fx(s) + fx(s - 12)) > 0.32 ? 1 : 0 }; });
    root.add(mesh(road, roadMaterial(), false));
    root.add(mesh(gridGeometry(1, 10, (i, j) => { const s = s0 + j * 10, p = pointAt(s, i ? -28 : -96); return { p: [p.x, riverY(s), p.z], n: [0, 1, 0] }; }), a.water, false)); yield;
    const M = (s: number, d: number, ry = 0, sc = 1, dy = 0): THREE.Matrix4 => { const p = pointAt(s, d); return at(p.x, (Math.abs(d) < HALF ? fy(s) : ground(s, d)) + dy, p.z, 0, heading(s) + ry, 0, sc); };
    // Roadside furniture
    const rails: THREE.Matrix4[] = [], posts: THREE.Matrix4[] = [], poles: THREE.Matrix4[] = [];
    for (let s = s0 + 2; s < s0 + CHUNK; s += 4) if (village(s) < 0.3) { const p = pointAt(s, -HALF - 0.9); rails.push(at(p.x, fy(s) - 0.1, p.z, 0, heading(s))); }
    for (let s = s0 + 5; s < s0 + CHUNK; s += 10) if (village(s) < 0.3 && layby(s) < 0.01) posts.push(M(s, HALF + 1));
    const wires: number[] = [];
    for (let s = Math.ceil(s0 / 45) * 45; s < s0 + CHUNK; s += 45) {
      const o = (q: number): number => HALF + 2.6 + layby(q) * 5, A = pointAt(s, o(s)), B = pointAt(s + 45, o(s + 45)), ya = ground(s, o(s)) + 7.75, yb = ground(s + 45, o(s + 45)) + 7.75; poles.push(M(s, o(s)));
      const k0 = Math.cos(heading(s)), k1 = Math.cos(heading(s + 45)), z0 = -Math.sin(heading(s)), z1 = -Math.sin(heading(s + 45));
      for (const w of [-0.75, 0, 0.75]) for (let q = 0; q < 8; q++) for (const t of [q / 8, (q + 1) / 8]) wires.push(A.x + k0 * w + (B.x + k1 * w - A.x - k0 * w) * t, ya + (yb - ya) * t - Math.sin(t * Math.PI) * 0.9, A.z + z0 * w + (B.z + z1 * w - A.z - z0 * w) * t);
    }
    if (rails.length) root.add(instanced(a.rail, a.metal, rails)); if (posts.length) root.add(instanced(a.post, a.vc, posts)); if (poles.length) root.add(instanced(a.pole, a.vc, poles));
    if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); root.add(new THREE.LineSegments(g, a.wire)); }
    if (cw % 5 === 2) { const s = s0 + 20, km = mesh(new Builder().box(0.42, 0.62, 0.22, 0, 0.3, 0, '#efece4').cyl(0.21, 0.21, 0.22, 0, 0.61, 0, '#b3261e', 18, Math.PI / 2).geometry(), a.vc); km.applyMatrix4(M(s, HALF + 1.5)); root.add(km); const t = mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#efece4'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#151515'; g.textAlign = 'center'; g.font = 'bold 40px Arial'; g.fillText('QL3', 64, 50); g.font = 'bold 26px Arial'; g.fillText('GAME', 64, 96); }) }), false); t.applyMatrix4(M(s, HALF + 1.5, 0, 1, 0.28)); t.translateZ(0.115); root.add(t); }
    for (const [s, lines] of [[STOP.s - 330, [roadText.dest.toUpperCase(), '300 m']], [STOP.s - 40, [roadText.dest.toUpperCase(), 'Điểm dừng xe (game)']], [ROUTE.startS + 26, [roadText.station.toUpperCase(), 'Xuất phát · Về bến']], [ROUTE.endS - 330, [roadText.station.toUpperCase(), '300 m']]] as [number, string[]][]) if (wrap(s) >= wrap(s0) && wrap(s) < wrap(s0) + CHUNK) { const at2 = s0 + wrap(s) - wrap(s0), g = sign(lines); g.applyMatrix4(M(at2, HALF + 1.9 + layby(at2) * 5)); root.add(g); }
    yield;
    // Houses
    const hs = new Map<number, THREE.Matrix4[]>(), taken: [number, number][] = [];
    for (let s = s0 + 4; s < s0 + CHUNK; s += 7 + r() * 9) if (village(s) > 0.6 && r() < 0.82) { const d = 21 + layby(s) * 5 + r() * 2.5, k = Math.floor(r() * 6); (hs.get(k) ?? hs.set(k, []).get(k)!).push(M(s, d, -Math.PI / 2, 1, 0.1)); taken.push([s, d]); }
    for (const [k, ms] of hs) root.add(instanced(a.houses[k]!, a.vc, ms));
    // Vegetation
    const veg: Record<Species, THREE.Matrix4[]> = { broad: [], tall: [], areca: [], banana: [], bamboo: [], bush: [], cypress: [], far: [], grass: [] };
    const den = this.q.foliage, free = (s: number, d: number, m: number): boolean => !taken.some(([a2, b]) => Math.abs(a2 - s) < 4 + m && Math.abs(b - d) < 7.5 + m);
    for (let n = 0; n < 150 * den; n++) {
      const s = s0 + r() * CHUNK, right = r() < 0.6, d = right ? 11.5 + layby(s) * 6 + Math.pow(r(), 1.5) * 105 : -(8.4 + Math.pow(r(), 1.4) * 24), v = village(s);
      if (kind(s, d) > 1.4 || !free(s, d, 1)) continue; const cl = noise(s / 23, d / 23 + 40), sc = 0.75 + r() * 0.6; if (right && d < 34 && r() > 0.45 && v < 0.5) continue;
      const sp: Species = v > 0.4 && right && d < 45 ? (['areca', 'banana', 'areca', 'broad'] as const)[Math.floor(r() * 4)]! : cl > 0.62 ? 'bamboo' : cl < 0.3 ? 'tall' : r() < 0.35 ? 'bush' : r() < 0.12 ? 'banana' : 'broad';
      veg[sp].push(M(s, d, r() * 6.28, sc, -0.15));
    }
    yield;
    for (let n = 0; n < 620 * den; n++) { const s = s0 + r() * CHUNK, right = r() < 0.55, d = right ? 62 + r() * 300 : -(104 + r() * 260); if (right && kind(s, d) > 1.4) continue; const e = 5, sl = Math.abs(ground(s, d + e) - ground(s, d - e)) / (2 * e); if (sl > 1.15 + r() * 0.5) continue; const p = P(s, d); veg.far.push(at(p[0], p[1] - 0.6, p[2], 0, r() * 6.28, 0, 0.7 + r() * 0.8)); }
    yield;
    for (let n = 0; n < 2300 * den; n++) { const s = s0 + r() * CHUNK, side = r() < 0.5 ? 1 : -1, d = side * (HALF + 1.4 + Math.pow(r(), 1.6) * 17) + (side > 0 ? layby(s) * 5 : 0); if (kind(s, d) > 0.55 && r() > 0.25) continue; if (!free(s, d, -1)) continue; veg.grass.push(M(s, d, r() * 6.28, 0.6 + r() * 0.9)); }
    yield;
    for (const sp of Object.keys(veg) as Species[]) { const im = plant(sp, veg[sp], root); if (sp === 'grass') grass.push(...im); yield; }
    const mp = pointAt(s0 + 50, 0);
    return { i: ci, root, grass, mid: new THREE.Vector3(mp.x, mp.y, mp.z) };
  }
  dispose(): void { this.building = null; for (const c of this.chunks.values()) disposeTree(c.root); this.chunks.clear(); this.root.removeFromParent(); }
}

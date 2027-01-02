import * as THREE from 'three';
import type { QualityProfile } from '../core/quality.ts';
import type { Waypoint } from '../characters/passengers.ts';
import { Human } from '../characters/human.ts';
import { Bystander, type Act } from '../characters/bystander.ts';
import { canvasTex, disposeTree, std, terrainMaterial, TEX, wind } from './materials.ts';
import { at, Builder, gridGeometry, mesh } from './geo.ts';
import { clamp, fbm, lerp, noise, ridged, rng, smooth } from './noise.ts';
import { plant, type Species } from './vegetation.ts';
import { sign, type World } from './roadWorld.ts';
import type { InfoPoint } from './thachLong.ts';
import type { Area } from './nav.ts';
import { landAt, walkAt, zoneAt, type Mat, type Plan } from './siteLayout.ts';

/** What the game needs from a place the coach can visit. */
export interface VisitWorld extends World {
  readonly spawn: THREE.Vector3; readonly infos: InfoPoint[]; readonly signSpot: THREE.Vector3; readonly waypoints: Waypoint[]; readonly area: Area;
  load(progress: (n: number, total: number) => void, signal: AbortSignal): Promise<void>; validate(): string | null; indoor(p: THREE.Vector3): number; update(dt: number): void; night?: number;
  /** Something to turn by hand (the prayer wheel), where there is one. */ wheelPos?: THREE.Vector3; turnWheel?(): void;
}
/** Moving water: rippled normals, and for the sea rows of foam rolling in towards +Z. */
export function waterMat(color: string, o: { opacity?: number; surf?: number; rough?: number } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.08, metalness: 0.2, transparent: true, opacity: o.opacity ?? 0.92 }), surf = o.surf;
  m.onBeforeCompile = (sh) => { sh.uniforms.uTime = wind.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;varying vec3 vW;float wh(vec2 p){return sin(p.x*1.1+uTime*1.1)*.5+sin(p.x*.6-p.y*1.4+uTime*1.5)*.4+sin(p.y*2.9+p.x*2.1+uTime*2.4)*.2;}float w1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}')
      .replace('#include <normal_fragment_maps>', 'float e=.06;vec2 q=vW.xz;float k=.04;vec3 wn=normalize(vec3(-(wh(q+vec2(e,0.))-wh(q-vec2(e,0.)))/(2.*e)*k,1.,-(wh(q+vec2(0.,e))-wh(q-vec2(0.,e)))/(2.*e)*k));normal=normalize((viewMatrix*vec4(wn,0.)).xyz);');
    if (surf !== undefined) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {float n=w1(vW.xz*vec2(.05,.12)),d=${surf.toFixed(1)}-vW.z,row=fract(d/13.+uTime*.07+n*.9),near=smoothstep(60.,4.,d),foam=smoothstep(.0,.05,row)*smoothstep(.3,.05,row)*near*smoothstep(.3,.62,w1(vW.xz*1.7+uTime*.3)+.25);diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.42,.55,.5),near*.5),vec3(.95),foam);diffuseColor.a=mix(diffuseColor.a,1.,foam);}`); };
  m.customProgramCacheKey = () => `water${surf}`; return m;
}
/** Falling water: white streaks running down the sheet (uv.y 1 at the top). */
export function fallMat(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#eef5f6', roughness: 0.55, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => { sh.uniforms.uTime = wind.uTime; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;float f1(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}')
    .replace('#include <color_fragment>', `#include <color_fragment>
      {float t=uTime;float a=f1(vec2(vUv.x*2.2,vUv.y*1.1+t*1.3)),b=f1(vec2(vUv.x*9.,vUv.y*2.2+t*2.1)),c=f1(vec2(vUv.x*26.,vUv.y*4.+t*3.2));float s=a*.4+b*.35+c*.35;diffuseColor.rgb*=mix(.62,1.05,s);diffuseColor.a=clamp(smoothstep(.25,.62,s+.14)*.95+.12,0.,1.)*smoothstep(0.,.05,vUv.y+.03);}`); };
  return m;
}
/** Paving drawn for the sites: warm flagstones, clay brick, planks, sand, packed earth, lawn. Tiles in both directions. */
function paveTex(m: Mat): THREE.CanvasTexture {
  const r = rng(m.length * 97 + 5), N = 512, t = canvasTex(N, N, (g) => {
    const speck = (n: number, a: number, hue: string[], s = 2): void => { for (let i = 0; i < n; i++) { g.globalAlpha = a * r(); g.fillStyle = hue[Math.floor(r() * hue.length)]!; g.fillRect(r() * N, r() * N, s * (0.5 + r()), s * (0.5 + r())); } g.globalAlpha = 1; };
    const cells = (w: number, h: number, off: boolean, gap: number, col: () => string): void => { for (let j = 0; j * h < N; j++) for (let i = -1; i * w < N; i++) { const x = i * w + (off && j % 2 ? w / 2 : 0); g.fillStyle = col(); if (off && i < 0 && !(j % 2)) continue; g.fillRect(x + gap / 2, j * h + gap / 2, w - gap, h - gap); } };
    if (m === 'slate') { g.fillStyle = '#8f887b'; g.fillRect(0, 0, N, N); cells(128, 128, false, 4, () => `hsl(${34 + r() * 10} ${8 + r() * 6}% ${62 + r() * 9}%)`); speck(9000, 0.35, ['#6d675c', '#efe9db', '#8d8676']); }
    else if (m === 'tile') { g.fillStyle = '#857b6b'; g.fillRect(0, 0, N, N); cells(64, 128, true, 3, () => (r() < 0.24 ? `hsl(${110 + r() * 40} 3% ${47 + r() * 8}%)` : `hsl(${32 + r() * 9} ${20 + r() * 9}% ${62 + r() * 11}%)`)); speck(9000, 0.3, ['#6d6354', '#efe3ca', '#8f8470']); }
    else if (m === 'brick') { g.fillStyle = '#a3917c'; g.fillRect(0, 0, N, N); cells(64, 32, true, 3, () => `hsl(${13 + r() * 9} ${26 + r() * 12}% ${46 + r() * 11}%)`); speck(9000, 0.3, ['#5f4034', '#d8b49c', '#8a6250']); }
    else if (m === 'wood') { g.fillStyle = '#3f2c1c'; g.fillRect(0, 0, N, N); for (let i = 0; i < 6; i++) { const w = N / 6; g.fillStyle = `hsl(${28 + r() * 6} ${28 + r() * 8}% ${44 + r() * 9}%)`; g.fillRect(i * w + 2, 0, w - 4, N); g.strokeStyle = 'rgba(60,38,20,.35)'; for (let k = 0; k < 7; k++) { const x = i * w + 6 + r() * (w - 12); g.lineWidth = 0.6 + r() * 1.4; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 8 - 4, N * 0.3, x + r() * 8 - 4, N * 0.7, x, N); g.stroke(); } } }
    else if (m === 'sand') { g.fillStyle = '#dcc79b'; g.fillRect(0, 0, N, N); speck(26000, 0.35, ['#b89c6c', '#f6e9c8', '#c9b080'], 2.4); }
    else if (m === 'grass') { g.fillStyle = '#5f7840'; g.fillRect(0, 0, N, N); speck(30000, 0.55, ['#46602c', '#748f4c', '#869c58', '#526c34'], 3.5); }
    else { g.fillStyle = '#a98a64'; g.fillRect(0, 0, N, N); speck(24000, 0.45, ['#7d6242', '#c9ab84', '#8f7350'], 3); }
  }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Shared building blocks of all visit sites: land, paths, bridges, water, trees, signs, people. Each site adds its own sights in `sights()`. */
export abstract class SiteWorld implements VisitWorld {
  /** 0 by day … 1 at night; set by the game every frame. */ night = 0; protected lamps: [x: number, y: number, z: number, color?: string][] = []; private lights: THREE.PointLight[] = [];
  readonly id: string; readonly root = new THREE.Group(); readonly spawn = new THREE.Vector3(2, 0, 60); readonly signSpot = new THREE.Vector3(-5, 0, 50); readonly infos: InfoPoint[] = []; readonly waypoints: Waypoint[]; readonly area: Area;
  protected folk: Human[] = []; protected life: Bystander[] = []; protected tick: ((dt: number, t: number) => void)[] = []; private t = 0; protected r = rng(41);
  protected vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }); protected gloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.55 });
  constructor(protected q: QualityProfile, readonly plan: Plan) { this.id = plan.id; this.root.name = `Site_${plan.id}`; this.waypoints = plan.waypoints; this.area = plan.area; }
  protected abstract sights(): (() => void)[];
  /** Land beyond the paths where trees may stand, with the species that fits there. */
  protected species(_x: number, _z: number, r: number, cl: number): Species | null { return cl > 0.66 ? 'bamboo' : r < 0.35 ? 'bush' : r < 0.6 ? 'tall' : 'broad'; }
  protected readonly range: number = 300;
  async load(progress: (n: number, total: number) => void, signal: AbortSignal): Promise<void> {
    const steps = [() => this.land(), () => this.paving(), ...this.sights(), () => this.green(), () => this.signs(), () => this.light()];
    for (let i = 0; i < steps.length; i++) { if (signal.aborted) throw new Error('Đã huỷ tải'); steps[i]!(); progress(i + 1, steps.length); await new Promise((r) => setTimeout(r, 0)); }
  }
  validate(): string | null { for (const [x, z] of [[this.spawn.x, this.spawn.z], this.plan.photo]) if (this.groundAt(x!, z!) === null) return `Điểm ${x},${z} không đi được`; return this.root.children.length > 8 ? null : 'Thiếu vật thể'; }
  groundAt(x: number, z: number, _y = 0): number | null { return walkAt(this.plan, x, z); }
  indoor(_p: THREE.Vector3): number { return 0; }
  protected h(x: number, z: number): number { return landAt(this.plan, x, z).y; }
  private land(): void {
    const n = this.q.level === 'LOW' ? 130 : 200, R = this.range, S = (t: number): number => { const u = t * 2 - 1; return Math.sign(u) * (Math.abs(u) * 95 + Math.pow(Math.abs(u), 4) * (R - 95)); }, cx = (this.area.x0 + this.area.x1) / 2, cz = (this.area.z0 + this.area.z1) / 2 - 8;
    const H = new Float32Array((n + 1) ** 2), D = new Float32Array((n + 1) ** 2), X = (i: number): number => cx + S(i / n), Z = (j: number): number => cz - S(j / n);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const l = landAt(this.plan, X(i), Z(j)), o = j * (n + 1) + i; H[o] = l.y - 0.12 * (1 - smooth(0, 2, l.d)); D[o] = l.d; }
    const g = gridGeometry(n, n, (i, j) => { const o = j * (n + 1) + i; return { p: [X(i), H[o]!, Z(j)], k: this.kind(X(i), Z(j), D[o]!, H[o]!) }; }); g.computeVertexNormals();
    this.root.add(mesh(g, terrainMaterial(0.02), false));
    if (this.plan.water !== null) { const w = mesh(new THREE.PlaneGeometry(R * 2.4, R * 2.4).rotateX(-Math.PI / 2), this.water(), false); w.position.set(cx, this.plan.water, cz); this.root.add(w); }
  }
  protected kind(_x: number, _z: number, d: number, _y: number): number { return 1 - smooth(0, 2.5, d); }
  protected water(): THREE.Material { return waterMat('#3f5a4a'); }
  private paving(): void {
    const mats = new Map<Mat, THREE.MeshStandardMaterial>(), mat = (m: Mat): THREE.MeshStandardMaterial => { let x = mats.get(m); if (!x) { x = m === 'asphalt' ? std(TEX.asphalt(), {}) : new THREE.MeshStandardMaterial({ map: paveTex(m), roughness: m === 'sand' || m === 'grass' ? 1 : 0.82 }); x.polygonOffset = true; x.polygonOffsetFactor = -1; x.polygonOffsetUnits = -1; mats.set(m, x); } return x; };
    const scale = (m: Mat): number => (m === 'asphalt' ? 0.25 : m === 'brick' ? 0.5 : m === 'slate' ? 0.28 : 0.3), trim = new Builder(), gold = new Builder(), steps = new Map<Mat, Builder>();
    for (const a of this.plan.zones) {
      const k = scale(a.mat);
      if (a.kind === 'pad') { // flat or gently sloping area with a skirt that hides the edge
        const nx = a.mat === 'sand' ? 30 : 2, nz = a.mat === 'sand' ? 12 : 2; this.root.add(mesh(gridGeometry(nx, nz, (i, j) => { const x = lerp(a.x0, a.x1, i / nx), z = lerp(a.z1, a.z0, j / nz); return { p: [x, zoneAt(a, x, z).y + 0.02, z], uv: [x * k, z * k], n: [0, 1, 0] }; }), mat(a.mat), false));
        if (a.mat !== 'sand' && a.mat !== 'grass' && a.mat !== 'asphalt' && a.mat !== 'soil') { const y = a.y - 1.49, W = a.x1 - a.x0, D = a.z1 - a.z0; trim.box(W, 3, 0.2, (a.x0 + a.x1) / 2, y, a.z0 + 0.1, '#b9b0a0').box(W, 3, 0.2, (a.x0 + a.x1) / 2, y, a.z1 - 0.1, '#b9b0a0').box(0.2, 3, D, a.x0 + 0.1, y, (a.z0 + a.z1) / 2, '#b9b0a0').box(0.2, 3, D, a.x1 - 0.1, y, (a.z0 + a.z1) / 2, '#b9b0a0'); }
        continue; }
      // Ribbons: densely sampled centre line, smooth in the bends
      const L: { x: number; z: number; y: number; nx: number; nz: number; s: number }[] = []; let s = 0;
      for (let i = 1; i < a.pts.length; i++) { const [x0, z0, y0] = a.pts[i - 1]!, [x1, z1, y1] = a.pts[i]!, l = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.round(l / 1)); for (let q = i === 1 ? 0 : 1; q <= m; q++) { const t = q / m; L.push({ x: lerp(x0, x1, t), z: lerp(z0, z1, t), y: lerp(y0, y1, t), nx: 0, nz: 0, s: s + l * t }); } s += l; }
      L.forEach((p, i) => { const u = L[Math.max(0, i - 2)]!, v = L[Math.min(L.length - 1, i + 2)]!, l = Math.hypot(v.x - u.x, v.z - u.z); p.nx = -(v.z - u.z) / l; p.nz = (v.x - u.x) / l; });
      const slope = Math.max(...a.pts.slice(1).map((p, i) => Math.abs(p[2] - a.pts[i]![2]) / Math.hypot(p[0] - a.pts[i]![0], p[1] - a.pts[i]![1])));
      if (slope > 0.25) { // a stairway
        let b = steps.get(a.mat); if (!b) steps.set(a.mat, (b = new Builder())); for (let i = 1; i < a.pts.length; i++) { const [x0, z0, y0] = a.pts[i - 1]!, [x1, z1, y1] = a.pts[i]!, l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(Math.abs(y1 - y0) / 0.16)), ry = Math.atan2(x1 - x0, z1 - z0); for (let q = 0; q < n; q++) { const t = (q + 0.5) / n; b.box(a.w, 0.6, l / n + 0.03, lerp(x0, x1, t), lerp(y0, y1, t) - 0.28, lerp(z0, z1, t), '#cfc7b6', 0, ry); } }
        for (const e of [-1, 1]) for (let i = 2; i < L.length; i++) { const p = L[i]!, o = L[i - 1]!; trim.add(new THREE.BoxGeometry(0.3, 0.7, Math.hypot(p.x - o.x, p.z - o.z) + 0.12), '#d8d0bf', at((p.x + o.x) / 2 + p.nx * e * (a.w / 2 + 0.1), (p.y + o.y) / 2 + 0.05, (p.z + o.z) / 2 + p.nz * e * (a.w / 2 + 0.1), Math.atan2(o.y - p.y, Math.hypot(p.x - o.x, p.z - o.z)), Math.atan2(p.x - o.x, p.z - o.z))); }
        continue; }
      const lift = a.bridge ? 0 : 0.03; this.root.add(mesh(gridGeometry(4, L.length - 1, (i, j) => { const p = L[j]!, e = (0.5 - i / 4) * a.w; return { p: [p.x - p.nx * e, p.y + lift, p.z - p.nz * e], uv: a.mat === 'wood' ? [p.s * 0.9, e * 0.25] : [e * k, p.s * k], n: [0, 1, 0] }; }), this.side2(mat(a.mat)), false));
      if (!a.bridge) continue;
      const wood = a.bridge === 'wood' || a.bridge === 'roofed', g = a.bridge === 'gold', col = wood ? '#6b4428' : g ? '#d9a93a' : '#d6cdbb', rail = g ? gold : trim;
      for (let i = 1; i < L.length; i++) { const p = L[i]!, o = L[i - 1]!, l = Math.hypot(p.x - o.x, p.z - o.z) + 0.1, ry = Math.atan2(p.x - o.x, p.z - o.z), rx = Math.atan2(o.y - p.y, l), mx = (p.x + o.x) / 2, mz = (p.z + o.z) / 2, my = (p.y + o.y) / 2;
        trim.box(a.w, 0.3, l, mx, my - 0.17, mz, g ? '#8f8a80' : wood ? '#54371f' : '#b9b0a0', rx, ry); if (a.bridge === 'roofed') continue;
        for (const e of [-1, 1]) { const x = mx + p.nx * e * (a.w / 2 - 0.08), z = mz + p.nz * e * (a.w / 2 - 0.08); rail.box(g ? 0.09 : 0.14, g ? 0.09 : 0.12, l, x, my + 1.02, z, col, rx, ry).box(0.06, 0.06, l, x, my + 0.55, z, col, rx, ry); if (g) rail.box(0.3, 1.1, l, x, my - 0.35, z, '#e0b04a', rx, ry).box(0.05, 0.05, l, x, my + 0.3, z, col, rx, ry).box(0.05, 0.05, l, x, my + 0.8, z, col, rx, ry); if (i % 2 === 0) rail.box(0.12, 1.05, 0.12, x, my + 0.5, z, col, 0, ry); if (!g && !wood && i % 2) rail.box(0.1, 0.4, l * 0.8, x, my + 0.28, z, col, rx, ry); }
        if (i % 7 === 3 && !g) for (const e of [-1, 1]) trim.cyl(wood ? 0.13 : 0.3, wood ? 0.13 : 0.36, 6, mx + p.nx * e * (a.w / 2 - 0.4), my - 3.2, mz + p.nz * e * (a.w / 2 - 0.4), wood ? '#54371f' : '#a89f8f', 10); }
    }
    if (!trim.empty) this.root.add(mesh(trim.geometry(), this.vc)); if (!gold.empty) this.root.add(mesh(gold.geometry(), this.gloss)); for (const [m, b] of steps) { const x = mat(m).clone(); x.vertexColors = true; x.map = null; x.roughness = 0.85; this.root.add(mesh(b.geometry(), x)); }
  }
  private side2(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial { m.side = THREE.DoubleSide; return m; }
  /** Limestone towers: steep sides, rounded wooded tops. */
  protected karst(list: [x: number, z: number, r: number, h: number][], base: number): void {
    const P: number[] = [], K: number[] = [], I: number[] = [], nu = this.q.level === 'LOW' ? 28 : 44, nv = this.q.level === 'LOW' ? 16 : 26, trees: THREE.Matrix4[] = [], r = this.r;
    for (const [cx, cz, R, H] of list) { const o = P.length / 3, sd = cx * 0.37 + cz * 0.71;
      const pt = (i: number, j: number): [number, number, number] => { const a = ((i % nu) / nu) * Math.PI * 2, t = j / nv, ca = Math.cos(a), sa = Math.sin(a), prof = Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.5), rr = R * (1 + 0.16 * smooth(0.12, 0, t) - 0.12 * smooth(0, 0.05, t) * smooth(0.14, 0.05, t)) * prof, n = fbm(ca * 1.7 + sd, sa * 1.7 + t * 2.2, 4) - 0.5, c = Math.pow(ridged(ca * 2.3 + sd, sa * 2.3 + t, 3), 2) - 0.3; const q = rr * (1 + n * 0.75 + c * 0.18); return [cx + ca * q, base + H * t * (1 + (noise(ca * 1.2 + sd, sa * 1.2) - 0.5) * 0.35), cz + sa * q]; };
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = pt(i, j); P.push(...p); K.push(0); if (j > nv * 0.3 && i < nu && r() < 0.5 * this.q.foliage) { const e = pt(i + 1, j); if (j > nv * 0.72 || r() < 0.35) trees.push(at((p[0] + e[0]) / 2, p[1] - 0.6, (p[2] + e[2]) / 2, 0, r() * 6.28, 0, 0.45 + r() * 0.6)); } }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, c, b, b, c, d); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); g.computeVertexNormals(); this.root.add(mesh(g, terrainMaterial(0.06))); plant('far', trees, this.root);
  }
  /** Curved Vietnamese hip roof (w × d half sizes) with upturned corners. */
  hipRoof(g: THREE.Object3D, w: number, d: number, y: number, h: number, mat: THREE.Material, top = 0.1, up = 0.5): void {
    const n = 12; g.add(mesh(gridGeometry(n * 4, 7, (i, j) => { const s = Math.min(3, Math.floor(i / n)), u = ((i - s * n) / n) * 2 - 1, t = j / 7, ex = lerp(w, Math.max(0.05, w - d + d * top), t), ez = lerp(d, d * top, t), yy = y + h * Math.pow(t, 1.35) + Math.pow(Math.abs(u), 4) * up * (1 - t) * (1 - t); const [x, z] = [[u * ex, ez], [ex, -u * ez], [-u * ex, -ez], [-ex, u * ez]][s]!; return { p: [x!, yy, z!], uv: [((s % 2 ? z! : x!) / 1.6), t * (h + d) / 1.6] }; }), mat));
  }
  protected roofMat(color: string): THREE.MeshStandardMaterial { return std(TEX.roof(), { color, side: THREE.DoubleSide, normal: 0.8 }); }
  /** Local people: they wait, look around, use their phones and stroll near their place. */
  protected people(spots: [x: number, z: number, yaw: number][], acts: Act[] = ['phone', 'watch', 'wave', 'stroll', 'talk']): void {
    for (const [i, [x, z, yaw]] of spots.slice(0, this.q.level === 'LOW' ? 3 : 8).entries()) { const y = this.groundAt(x, z); if (y === null) continue; const h = new Human(3100 + i * 53 + this.id.length * 17); h.root.position.set(x, y, z); h.root.rotation.y = yaw; this.root.add(h.root); this.folk.push(h); this.life.push(new Bystander(h, this.r, { acts, free: (a, b) => { const g = this.groundAt(a, b); return g !== null && Math.abs(g - y) < 0.05; } })); }
  }
  /** A sampan with a rower in a conical hat; `rower` false for a moored one. */
  protected boat(rower: boolean, colour = '#3f6b57'): THREE.Group {
    const g = new THREE.Group(), L = 2.9, hull = gridGeometry(24, 8, (i, j) => { const t = (i / 24) * 2 - 1, a = (j / 8) * Math.PI, w = 0.62 * Math.pow(1 - Math.pow(Math.abs(t), 2.6), 0.6) + 0.02, y = 0.42 + Math.pow(Math.abs(t), 3) * 0.3; return { p: [Math.cos(a) * w, y - Math.sin(a) * (0.42 + 0.1 * (1 - t * t)), t * L] }; });
    const m = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.65, side: THREE.DoubleSide }); g.add(mesh(hull, m)); const b = new Builder().box(1.1, 0.04, 3.6, 0, 0.12, 0, '#8a6a44'); for (const z of [-1.5, -0.6, 0.3]) b.box(1.12, 0.05, 0.3, 0, 0.4, z, '#a07a4c'); if (rower) for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.022, 0.022, 2.4, 6), '#b08a58', at(s * 1.15, 0.5, 1.2, 0, 0, s * 1.15)).box(0.5, 0.03, 0.16, s * 2.2, 0.02, 1.2, '#b08a58', 0, 0, s * -0.42); g.add(mesh(b.geometry(), this.vc));
    if (rower) { const h = new Human(4200 + this.folk.length * 31, 'passenger', { sex: 'nu', age: 'middle' }); h.pose = 'sit'; h.root.position.set(0, 0.02, 1.75); h.root.scale.multiplyScalar(0.96); g.add(h.root); this.folk.push(h); const hat = mesh(new THREE.ConeGeometry(0.25, 0.17, 24), new THREE.MeshStandardMaterial({ color: '#dcc898', roughness: 0.9, side: THREE.DoubleSide })); hat.position.y = 0.24; h.attach('head', hat); }
    return g;
  }
  /** Boats gliding round a closed course on the water. */
  protected cruise(boats: THREE.Object3D[], pts: [number, number][], speed: number, y: number): void {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, y, z)), true), L = c.getLength(), d = new THREE.Vector3(); boats.forEach((b, i) => { b.userData.u = i / boats.length; this.root.add(b); });
    this.tick.push((dt, t) => boats.forEach((b, i) => { const u = (b.userData.u = ((b.userData.u as number) + (dt * speed) / L) % 1) as number; c.getPointAt(u, b.position); c.getTangentAt(u, d); b.position.y = y + Math.sin(t * 1.1 + i) * 0.03; b.rotation.set(Math.sin(t * 0.9 + i) * 0.015, Math.atan2(-d.x, -d.z), Math.sin(t * 1.3 + i * 2) * 0.025); }));
  }
  /** Soft drifting puffs (mist, clouds). */
  protected puffs(n: number, size: number, place: (r: () => number) => [number, number, number], opacity: number, drift: number, rise = 0): void {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, q = rng(7); for (let i = 0; i < 26; i++) { const a = q() * 6.28, d = q() * 26, R = 16 + q() * 20, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d * 0.7, e = g.createRadialGradient(x, y, 0, x, y, R); e.addColorStop(0, 'rgba(255,255,255,.17)'); e.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = e; g.fillRect(0, 0, 128, 128); }
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const m = Array.from({ length: 3 }, (_, i) => new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity, rotation: i * 2, color: '#e9eff2' })), list: { s: THREE.Sprite; p: [number, number, number]; f: number }[] = [];
    for (let i = 0; i < n; i++) { const s = new THREE.Sprite(m[i % 3]), p = place(this.r), k = size * (0.6 + this.r() * 0.8); s.scale.set(k, k * 0.55, 1); s.position.set(...p); this.root.add(s); list.push({ s, p, f: this.r() * 20 }); }
    this.tick.push((_, t) => list.forEach((o) => { const u = ((t * 0.12 + o.f) % 1 + 1) % 1; o.s.position.set(o.p[0] + Math.sin(t * 0.05 + o.f) * drift, o.p[1] + (rise ? u * rise : Math.sin(t * 0.1 + o.f) * drift * 0.1), o.p[2] + Math.cos(t * 0.04 + o.f) * drift); }));
  }
  private green(): void {
    const v: Record<Species, THREE.Matrix4[]> = { broad: [], tall: [], areca: [], banana: [], bamboo: [], bush: [], cypress: [], far: [], grass: [] }, r = this.r, A = this.area, den = this.q.foliage, W = this.plan.water ?? -999;
    const ok = (x: number, z: number, pad: number): number | null => { const l = landAt(this.plan, x, z); return l.d < pad || l.y < W + 0.4 || this.plan.zones.some((a) => a.kind === 'rib' && a.bridge && zoneAt(a, x, z).d < pad) ? null : l.y; };
    for (let i = 0; i < 620 * den; i++) { const x = lerp(A.x0 - 45, A.x1 + 45, r()), z = lerp(A.z0 - 45, A.z1 + 35, r()), s = this.species(x, z, r(), noise(x / 19, z / 19)); if (!s) continue; const y = ok(x, z, s === 'bush' ? 1.6 : 4.2); if (y !== null) v[s].push(at(x, y - 0.25, z, 0, r() * 6.28, 0, 0.7 + r() * 0.6)); }
    for (let i = 0; i < 6000 * den; i++) { const x = (r() - 0.5) * this.range * 1.7, z = (r() - 0.5) * this.range * 1.7; if (x > A.x0 - 40 && x < A.x1 + 40 && z > A.z0 - 40 && z < A.z1 + 30) continue; const y = this.species(x, z, 0.9, 0.5) && ok(x, z, 9); if (y) v.far.push(at(x, y - 0.7, z, 0, r() * 6.28, 0, 0.7 + r() * 0.8)); }
    for (let i = 0; i < 7000 * den; i++) { const x = lerp(A.x0 - 8, A.x1 + 8, r()), z = lerp(A.z0 - 6, A.z1 + 4, r()); if (!this.species(x, z, 0.1, 0.5)) continue; const y = ok(x, z, 0.5); if (y !== null) v.grass.push(at(x, y - 0.05, z, 0, r() * 6.28, 0, 0.6 + r() * 0.8)); }
    for (const s of Object.keys(v) as Species[]) plant(s, v[s], this.root);
  }
  private signs(): void {
    for (const i of this.plan.infos) { const y = this.groundAt(i.x, i.z) ?? this.h(i.x, i.z), s = sign([i.label], 1.7, 0.7, '#3d4a2c', '#f6e6c3', 1.05); s.position.set(i.x, y, i.z); s.rotation.y = i.x > 0 ? -0.35 : 0.35; this.root.add(s); this.infos.push({ id: i.id, pos: new THREE.Vector3(i.x, y, i.z), label: i.label, text: i.text }); }
    const s = sign(['CẢNH PHỎNG DỰNG CHO GAME', 'Bố cục thu gọn, không phải bản đồ thật'], 4, 1.1); s.position.set(15, 0, 47.2); this.root.add(s);
  }
  protected add(b: Builder, m: THREE.Material = this.vc): THREE.Mesh { const x = mesh(b.geometry(), m); this.root.add(x); return x; }
  /** Lamps that light the paths after dark. They exist all day at zero strength, so that nightfall needs no new shaders. */
  private light(): void { for (const [x, y, z, c] of this.lamps.slice(0, this.q.level === 'LOW' ? 3 : 7)) { const l = new THREE.PointLight(c ?? '#ffd9a0', 0, 44, 1.5); l.position.set(x, y, z); this.root.add(l); this.lights.push(l); } }
  update(dt: number): void { for (const l of this.lights) l.intensity = this.night * 95; this.t += dt; for (const f of this.tick) f(dt, this.t); for (const b of this.life) b.update(dt); for (const h of this.folk) h.update(dt); }
  dispose(): void { for (const h of this.folk) h.dispose(); this.folk = []; this.life = []; this.tick = []; disposeTree(this.root); }
}
export { clamp };

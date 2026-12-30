import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lib, std, TEX } from '../world/materials.ts';
import { clamp, rng } from '../world/noise.ts';

export type Role = 'passenger' | 'driver' | 'conductor';
export type Pose = 'sit' | 'recline' | 'stand' | 'walk' | 'drive';
export type Gesture = 'none' | 'wave' | 'phone' | 'look' | 'talk' | 'clap' | 'photo' | 'pray' | 'pose' | 'drink';
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'] as const;
export type Bone = (typeof BONES)[number];
const REST: Record<Bone, [Bone | null, number, number, number]> = { hips: [null, 0, 0.93, 0], spine: ['hips', 0, 0.12, 0], chest: ['spine', 0, 0.2, 0], neck: ['chest', 0, 0.23, 0], head: ['neck', 0, 0.09, 0], armL: ['chest', -0.185, 0.16, 0], foreL: ['armL', -0.015, -0.28, 0], armR: ['chest', 0.185, 0.16, 0], foreR: ['armR', 0.015, -0.28, 0], legL: ['hips', -0.09, -0.04, 0], shinL: ['legL', 0, -0.42, 0], footL: ['shinL', 0, -0.41, 0], legR: ['hips', 0.09, -0.04, 0], shinR: ['legR', 0, -0.42, 0], footR: ['shinR', 0, -0.41, 0] };
const idx = (b: Bone): number => BONES.indexOf(b);
interface Ring { y: number; rx: number; rz: number; x?: number; z?: number; c: THREE.Color; w: [Bone, number][] }
let mat: THREE.MeshStandardMaterial | null = null;

function loft(rings: Ring[], seg: number): THREE.BufferGeometry {
  const P: number[] = [], C: number[] = [], SI: number[] = [], SW: number[] = [], U: number[] = [], I: number[] = [];
  rings.forEach((r, j) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; P.push((r.x ?? 0) + Math.cos(a) * r.rx, r.y, (r.z ?? 0) + Math.sin(a) * r.rz); C.push(r.c.r, r.c.g, r.c.b); U.push(i / seg, r.y); const w = r.w; SI.push(idx(w[0]![0]), w[1] ? idx(w[1][0]) : 0, 0, 0); SW.push(w[0]![1], w[1]?.[1] ?? 0, 0, 0); if (j && i < seg) { const p = (j - 1) * (seg + 1) + i, q = p + seg + 1; I.push(p, q, p + 1, p + 1, q, q + 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); g.setIndex(I); g.computeVertexNormals();
  // weld the seam normals
  const n = g.attributes.normal!; for (let j = 0; j < rings.length; j++) { const a = j * (seg + 1), b = a + seg, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
function rigid(g: THREE.BufferGeometry, c: THREE.Color, b: Bone, m?: THREE.Matrix4): THREE.BufferGeometry { if (m) g.applyMatrix4(m); if (!g.index) { const n = g.attributes.position!.count; g.setIndex([...Array(n).keys()]); } const n = g.attributes.position!.count, C = new Float32Array(n * 3), SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4); for (let i = 0; i < n; i++) { C.set([c.r, c.g, c.b], i * 3); SI[i * 4] = idx(b); SW[i * 4] = 1; } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); return g; }
const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/** One skinned mesh (one draw call) per person: modest contemporary clothing, stable look derived from the profile seed. */
function build(seed: number, role: Role): { geo: THREE.BufferGeometry; scale: number; fem: boolean; skin: THREE.Color } {
  const r = rng(seed), pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!, col = (s: string): THREE.Color => new THREE.Color(s), fem = role === 'passenger' && r() < 0.5;
  const skin = col(pick(['#c58e68', '#d3a07a', '#b57d58', '#deb08c', '#a96f4c'])), hair = col(pick(['#16110e', '#1d1613', '#2b1d15', '#3a281b'])), top = role === 'driver' ? col('#dfe6ec') : role === 'conductor' ? col('#1f4e86') : col(pick(['#8a2f35', '#2c5a77', '#e3dccb', '#50663f', '#c98a3a', '#6d5a7d', '#2d3036', '#b8c4c9', '#a8543c', '#3d7d78']));
  const pants = role !== 'passenger' ? col('#22272e') : col(pick(['#2b3442', '#3d3a36', '#5a5148', '#1f2226', '#46566b', '#77695a'])), shoe = col(pick(['#1d1b1a', '#e5e2dc', '#59412e'])), longSleeve = r() < 0.45, sh = fem ? 0.92 : 1, hip = fem ? 1.05 : 0.98, fat = 0.94 + r() * 0.2, G: THREE.BufferGeometry[] = [], dk = top.clone().multiplyScalar(0.82), black = col('#120f0e');
  const t = (y: number, rx: number, rz: number, c: THREE.Color, w: [Bone, number][], z = 0): Ring => ({ y, rx: rx * (y > 1.2 ? sh : 1) * (y > 1.4 ? 1 : fat), rz: rz * (y > 1.4 ? 1 : fat), c, w, z });
  const bust = fem ? 0.012 : 0;
  G.push(loft([t(0.8, 0.02, 0.02, pants, [['hips', 1]]), t(0.83, 0.125 * hip, 0.09, pants, [['hips', 1]]), t(0.9, 0.165 * hip, 0.115, pants, [['hips', 1]]), t(0.985, 0.162 * hip, 0.112, pants, [['hips', 1]]), t(0.99, 0.17 * hip, 0.12, dk, [['hips', 0.8], ['spine', 0.2]]), t(1.06, fem ? 0.142 : 0.155, 0.105, top, [['hips', 0.4], ['spine', 0.6]]), t(1.15, fem ? 0.142 : 0.16, 0.105, top, [['spine', 0.75], ['chest', 0.25]]), t(1.25, 0.17, 0.115 + bust, top, [['spine', 0.2], ['chest', 0.8]], -bust), t(1.33, 0.182, 0.115 + bust, top, [['chest', 1]], -bust), t(1.4, 0.186, 0.098, top, [['chest', 1]]), t(1.445, 0.15, 0.08, top, [['chest', 1]]), t(1.475, 0.085, 0.066, top, [['chest', 0.8], ['neck', 0.2]]), t(1.482, 0.07, 0.062, dk, [['chest', 0.6], ['neck', 0.4]]), t(1.484, 0.055, 0.055, skin, [['neck', 1]]), t(1.53, 0.05, 0.052, skin, [['neck', 1]]), t(1.58, 0.05, 0.054, skin, [['neck', 0.4], ['head', 0.6]]), t(1.61, 0.03, 0.035, skin, [['head', 1]])], 18));
  for (const s of [-1, 1] as const) {
    const A: Bone = s < 0 ? 'armL' : 'armR', Fo: Bone = s < 0 ? 'foreL' : 'foreR', L: Bone = s < 0 ? 'legL' : 'legR', S: Bone = s < 0 ? 'shinL' : 'shinR', Ft: Bone = s < 0 ? 'footL' : 'footR', ax = s * 0.185 * sh, g = fem ? 0.86 : 1, sl = longSleeve ? top : skin;
    const a = (y: number, q: number, c: THREE.Color, w: [Bone, number][], x = 0): Ring => ({ y, rx: q * g, rz: q * g * 1.05, x: ax + s * x, c, w });
    G.push(loft([a(1.452, 0.012, top, [[A, 0.5], ['chest', 0.5]], -0.012), a(1.44, 0.042, top, [[A, 0.6], ['chest', 0.4]], -0.004), a(1.4, 0.057, top, [[A, 0.85], ['chest', 0.15]], 0.004), a(1.33, 0.054, top, [[A, 1]], 0.008), a(1.235, 0.052, longSleeve ? top : dk, [[A, 1]], 0.011), a(1.232, longSleeve ? 0.05 : 0.041, sl, [[A, 1]], 0.011), a(1.16, 0.041, sl, [[A, 0.7], [Fo, 0.3]], 0.015), a(1.12, 0.041, sl, [[A, 0.3], [Fo, 0.7]], 0.016), a(1.05, 0.041, sl, [[Fo, 1]], 0.016), a(0.93, 0.031, sl, [[Fo, 1]], 0.016), a(0.9, 0.028, longSleeve ? dk : skin, [[Fo, 1]], 0.016)], 12));
    G.push(rigid(new THREE.SphereGeometry(0.043, 10, 8), skin, Fo, M(ax + s * 0.014, 0.855, -0.004, 0, 0, 0, 0.55 * g, 1.15, 0.95)), rigid(new THREE.CapsuleGeometry(0.028, 0.035, 4, 8), skin, Fo, M(ax + s * 0.012, 0.8, -0.012, 0.2, 0, 0, 0.6, 1, 1.25)), rigid(new THREE.CapsuleGeometry(0.0115, 0.035, 3, 6), skin, Fo, M(ax - s * 0.004, 0.85, -0.045, 0.55, 0, 0)));
    const lx = s * 0.09, l = (y: number, rx: number, rz: number, c: THREE.Color, w: [Bone, number][], z = 0): Ring => ({ y, rx: rx * hip * (y > 0.5 ? fat : 1), rz: rz * (y > 0.5 ? fat : 1), x: lx, z, c, w });
    G.push(loft([l(0.93, 0.03, 0.04, pants, [['hips', 1]]), l(0.905, 0.075, 0.095, pants, [['hips', 0.7], [L, 0.3]]), l(0.84, 0.082, 0.1, pants, [[L, 0.8], ['hips', 0.2]]), l(0.7, 0.074, 0.088, pants, [[L, 1]]), l(0.54, 0.06, 0.07, pants, [[L, 0.8], [S, 0.2]]), l(0.47, 0.056, 0.064, pants, [[L, 0.45], [S, 0.55]]), l(0.4, 0.055, 0.062, pants, [[S, 1]], 0.004), l(0.3, 0.054, 0.061, pants, [[S, 1]], 0.008), l(0.12, 0.05, 0.056, pants, [[S, 1]], 0.006), l(0.075, 0.053, 0.06, pants, [[S, 0.8], [Ft, 0.2]], 0.006)], 12));
    G.push(rigid(new THREE.SphereGeometry(0.052, 12, 8), shoe, Ft, M(lx, 0.045, -0.055, 0, 0, 0, 0.88, 0.8, 2.35)), rigid(new THREE.BoxGeometry(0.085, 0.022, 0.24), shoe.clone().multiplyScalar(0.55), Ft, M(lx, 0.012, -0.052)));
  }
  // Head
  const hy = 1.675, head = new THREE.SphereGeometry(0.1, 26, 20), p = head.attributes.position!;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i) * 0.8, y = p.getY(i) * 1.17, z = p.getZ(i) * 0.98; const f = clamp(-z / 0.09, 0, 1), low = clamp(-y / 0.11, 0, 1); x *= 1 - 0.26 * low * low; z += low * 0.012 * (1 - f) * -1; if (z < 0) { z *= 0.95; z -= low * 0.01 * f; } if (y > 0.012 && y < 0.032 && Math.abs(Math.abs(x) - 0.03) < 0.02 && z < 0) z += 0.007; p.setXYZ(i, x, y, z); }
  head.computeVertexNormals(); G.push(rigid(head, skin, 'head', M(0, hy, 0)));
  const nose = new THREE.ConeGeometry(0.0145, 0.044, 8); G.push(rigid(nose, skin, 'head', M(0, hy - 0.012, -0.095, 0.28, 0, 0, 1, 1, 0.9)), rigid(new THREE.SphereGeometry(0.0125, 8, 6), skin, 'head', M(0, hy - 0.03, -0.1, 0, 0, 0, 1.25, 0.8, 0.8)));
  const lip = skin.clone().lerp(col('#9c3f3a'), fem ? 0.6 : 0.35); G.push(rigid(new THREE.SphereGeometry(0.019, 10, 6), lip, 'head', M(0, hy - 0.057, -0.086, 0, 0, 0, 1, 0.3, 0.32)));
  for (const s of [-1, 1]) { G.push(rigid(new THREE.SphereGeometry(0.0125, 10, 8), col('#efe9e2'), 'head', M(s * 0.03, hy + 0.012, -0.0815, 0, 0, 0, 1.15, 0.62, 0.6)), rigid(new THREE.SphereGeometry(0.0066, 8, 8), black, 'head', M(s * 0.03, hy + 0.012, -0.0865, 0, 0, 0, 1, 1, 0.6)), rigid(new THREE.BoxGeometry(0.029, 0.0045, 0.006), hair, 'head', M(s * 0.031, hy + 0.034, -0.0855, 0, s * 0.3, -s * 0.1)), rigid(new THREE.SphereGeometry(0.02, 8, 8), skin, 'head', M(s * 0.081, hy, 0.004, 0, s * 0.3, 0, 0.35, 1.1, 0.75))); }
  // Hair and headwear
  const cap = new THREE.SphereGeometry(0.108, 22, 14, 0, Math.PI * 2, 0, Math.PI * (fem ? 0.6 : 0.5)), cp = cap.attributes.position!;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), front = clamp(-z / 0.09, 0, 1); const lift = front > 0.3 && y < 0.055 ? 0.055 - y : 0; cp.setXYZ(i, x * 0.84, (y + lift) * 1.18, z * 1.0 + (lift ? 0.012 : 0)); }
  cap.computeVertexNormals(); G.push(rigid(cap, hair, 'head', M(0, hy + 0.008, 0.008)));
  if (fem) { const style = r(); if (style < 0.55) G.push(rigid(new THREE.SphereGeometry(0.1, 16, 12), hair, 'head', M(0, hy - 0.07, 0.05, 0.15, 0, 0, 0.86, 1.5, 0.5))); else G.push(rigid(new THREE.SphereGeometry(0.05, 12, 10), hair, 'head', M(0, hy + 0.03, 0.115))), G.push(rigid(new THREE.CapsuleGeometry(0.024, 0.16, 4, 8), hair, 'head', M(0, hy - 0.08, 0.13, 0.12))); }
  if (role !== 'passenger') { G.push(rigid(new THREE.CylinderGeometry(0.115, 0.098, 0.055, 24), col('#1c2f4d'), 'head', M(0, hy + 0.095, 0.004, 0.06)), rigid(new THREE.CylinderGeometry(0.1, 0.1, 0.01, 20, 1, false, Math.PI * 0.62, Math.PI * 0.76), black, 'head', M(0, hy + 0.068, -0.035, 0.2, 0, 0)), rigid(new THREE.BoxGeometry(0.055, 0.02, 0.008), col('#d9ae3c'), 'chest', M(-0.07, 1.34, -0.118, 0.1))); if (role === 'driver') G.push(rigid(new THREE.BoxGeometry(0.03, 0.26, 0.01), col('#7c1712'), 'chest', M(0, 1.29, -0.121, 0.08))); }
  else if (r() < 0.16) G.push(rigid(new THREE.ConeGeometry(0.21, 0.15, 28, 1, true), col('#dcc894'), 'head', M(0, hy + 0.14, 0.005)));
  else if (r() < 0.2) G.push(rigid(new THREE.TorusGeometry(0.017, 0.0022, 6, 16), black, 'head', M(-0.03, hy + 0.01, -0.096)), rigid(new THREE.TorusGeometry(0.017, 0.0022, 6, 16), black, 'head', M(0.03, hy + 0.01, -0.096)), rigid(new THREE.BoxGeometry(0.026, 0.003, 0.003), black, 'head', M(0, hy + 0.012, -0.099)));
  G.forEach((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k); });
  const geo = mergeGeometries(G)!; G.forEach((g) => g.dispose()); return { geo, fem, skin, scale: role !== 'passenger' ? 1.0 : fem ? 0.93 + r() * 0.05 : 0.97 + r() * 0.07 };
}
export class Human {
  readonly root = new THREE.Group(); private b = {} as Record<Bone, THREE.Bone>; private geo: THREE.BufferGeometry; private skel: THREE.Skeleton;
  pose: Pose = 'stand'; gesture: Gesture = 'none'; private phase: number; private t = 0; walkSpeed = 1.2; steer = 0; readonly scale: number; readonly fem: boolean; /** Skin colour, for props that must match it (e.g. a shaved head). */ readonly skin: THREE.Color; /** 'drink' gesture progress 0..1: reach for the cup, lift it to the mouth, sip, put it back. */ drink = 0; /** Head turn toward the camera while posing (radians, body-relative). */ faceYaw = 0; private cur: Record<string, [number, number, number]> = {}; private hipY = 0.93;
  constructor(seed: number, role: Role = 'passenger') {
    if (!mat) { mat = std(TEX.fabric(), { vertexColors: true, repeat: [3, 6], normal: 0.25, rough: 0.8 }); mat.map = null; lib.shared.add(mat); }
    const { geo, scale, fem, skin } = build(seed, role); this.geo = geo; this.scale = scale; this.fem = fem; this.skin = skin; this.phase = (seed % 1000) / 100;
    const list = BONES.map((n) => { const x = new THREE.Bone(); const [par, bx, by, bz] = REST[n]; x.position.set(bx, by, bz); this.b[n] = x; if (par) this.b[par].add(x); return x; });
    const m = new THREE.SkinnedMesh(geo, mat); m.add(this.b.hips); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.skel = new THREE.Skeleton(list); m.updateMatrixWorld(true); m.bind(this.skel); this.root.add(m); this.root.scale.setScalar(scale);
  }
  /** Attach a rigid prop (hat, glasses, chain, cup) to a bone; positions are relative to that bone at rest. */
  attach(bone: Bone, obj: THREE.Object3D): void { this.b[bone].add(obj); }
  /** World position of the right palm (where a held cup sits). */
  palm(out: THREE.Vector3): THREE.Vector3 { this.root.updateMatrixWorld(true); return this.b.foreR.localToWorld(out.set(0.01, -0.3, -0.02)); }
  /** Seat reference height so that thighs rest on the cushion. */
  update(dt: number): void {
    this.t += dt; const T = this.t + this.phase, s = Math.sin, o: Record<string, [number, number, number]> = {}, breathe = s(T * 1.5) * 0.012, sit = this.pose === 'sit' || this.pose === 'drive'; let hy = 0.93;
    const set = (k: Bone, x: number, y = 0, z = 0): void => { o[k] = [x, y, z]; };
    set('spine', breathe); set('chest', breathe); set('neck', 0); set('head', s(T * 0.31) * 0.05, s(T * 0.23) * 0.22 + s(T * 0.071) * 0.2); set('armL', 0.05, 0, -0.08); set('armR', 0.05, 0, 0.08); set('foreL', 0.18); set('foreR', 0.18);
    for (const L of ['L', 'R'] as const) { set(`leg${L}`, 0); set(`shin${L}`, 0); set(`foot${L}`, 0); }
    if (sit) { hy = 0.56; set('hips', -0.14); set('spine', 0.06 + breathe); set('neck', 0.08); for (const L of ['L', 'R'] as const) { const q = L === 'L' ? -1 : 1; set(`leg${L}`, 1.62, 0, q * 0.07); set(`shin${L}`, -1.42); set(`foot${L}`, -0.08); set(`arm${L}`, 0.5, 0, q * 0.1); set(`fore${L}`, 1.0, q * -0.45); } }
    if (this.pose === 'recline') { hy = 0.17; set('hips', -0.72); set('spine', 0.05 + breathe); set('neck', 0.25); for (const L of ['L', 'R'] as const) { const q = L === 'L' ? -1 : 1; set(`leg${L}`, 0.72 + 1.45, 0, q * 0.05); set(`shin${L}`, -0.12 - 0.5); set(`arm${L}`, 0.2, 0, q * 0.12); set(`fore${L}`, 0.9, q * -0.7); } }
    if (this.pose === 'drive') { for (const L of ['L', 'R'] as const) { const q = L === 'L' ? -1 : 1; set(`arm${L}`, 0.88 + q * this.steer * 0.6, 0, q * 0.02); set(`fore${L}`, 0.62 - q * this.steer * 0.3, q * -0.22); } set('legR', 1.45, 0, 0.1); set('shinR', -1.1); set('head', s(T * 0.4) * 0.03, -this.steer * 0.8 + s(T * 0.17) * 0.16); }
    if (this.pose === 'walk') { const w = T * this.walkSpeed * 4.4, k = clamp(this.walkSpeed / 1.4, 0.5, 1.4); hy = 0.93 - 0.022 * k + Math.abs(s(w)) * 0.022 * k; set('hips', 0, s(w) * 0.07 * k); set('chest', 0.03, -s(w) * 0.1 * k); for (const L of ['L', 'R'] as const) { const q = L === 'L' ? 1 : -1, a = s(w) * q; set(`leg${L}`, a * 0.48 * k); set(`shin${L}`, -Math.max(0, Math.cos(w) * q) * 0.95 * k - 0.06); set(`foot${L}`, a > 0 ? 0.1 : -0.18 * k); set(`arm${L}`, -a * 0.42 * k, 0, L === 'L' ? -0.07 : 0.07); set(`fore${L}`, 0.32 + Math.max(0, -a) * 0.35); } }
    switch (this.gesture) {
      case 'wave': set('armR', 2.55, 0, 0.35 + s(T * 7) * 0.08); set('foreR', 0.35, 0, s(T * 7) * 0.4); break;
      case 'phone': set('armR', 0.72, 0, -0.05); set('foreR', 1.7, 0.4); set('neck', -0.3); set('head', -0.22 + s(T * 0.5) * 0.03, 0.05); break;
      case 'look': set('neck', 0, s(this.phase * 9) * 0.45); set('head', 0.02, s(this.phase * 9) * 0.6 + s(T * 0.4) * 0.12); break;
      case 'talk': set('head', s(T * 2.6) * 0.06, s(this.phase * 5) * 0.65); set('armR', 0.55 + s(T * 2.1) * 0.15, 0, 0.1); set('foreR', 1.35 + s(T * 2.9) * 0.28, 0.3); break;
      case 'clap': { const c = Math.abs(s(T * 8)) * 0.24; set('armL', 0.9, 0, 0.12 - c); set('armR', 0.9, 0, -0.12 + c); set('foreL', 1.0, -0.55); set('foreR', 1.0, 0.55); break; }
      case 'photo': set('armL', 1.25, 0, 0.12); set('armR', 1.25, 0, -0.12); set('foreL', 0.85, -0.35); set('foreR', 0.85, 0.35); break;
      case 'pose': { const fy = clamp(this.faceYaw, -0.9, 0.9);
        if (this.fem) { // graceful and cheerful: hand on hip, V-sign by the face, weight on one leg, head tilted, gentle sway
          const sw = s(T * 2.2) * 0.04; hy = 0.925; set('hips', 0, sw, 0.07); set('spine', 0.02, -sw * 0.5, -0.05); set('chest', 0.04 + breathe, 0, -0.05);
          set('armL', -0.1, 0, -0.72); set('foreL', -0.25, 0, 1.55); set('armR', 1.0, 0, 0.2); set('foreR', 2.15, -0.85, 0.1);
          set('legL', 0.02, 0, -0.03); set('legR', 0.22, 0, -0.02); set('shinR', -0.42); set('footR', 0.18); set('neck', 0.05, fy * 0.4, 0.06); set('head', 0.06 + s(T * 2.2) * 0.02, fy * 0.6, 0.2 + sw);
        } else { // folded arms, feet apart, chin slightly up
          set('armL', 0.62, 0, -0.04); set('armR', 0.7, 0, 0.04); set('foreL', 0.2, 0.25, 2.15); set('foreR', 0.3, -0.25, -2.15);
          set('legL', 0, 0, -0.17); set('legR', 0, 0, 0.17); set('footL', 0, 0, 0.17); set('footR', 0, 0, -0.17); hy = 0.915; set('chest', -0.03 + breathe); set('neck', 0, fy * 0.4); set('head', 0.08, fy * 0.6);
        } break; }
      case 'drink': { // seated sip: rest → reach to the table → cup to the mouth → sip → back down → rest
        const d = this.drink, sm = (a: number, b: number): number => { const x = clamp((d - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
        const reach = sm(0, 0.2) - sm(0.9, 1), up = sm(0.25, 0.45) - sm(0.65, 0.85), sip = sm(0.45, 0.52) - sm(0.6, 0.66), L = (a: number, b: number, t: number): number => a + (b - a) * t;
        // rest (arm 0.5, forearm 1.0) → reach: lean forward, arm out, palm at table height ~0.6 m ahead → cup at the lips
        const lean = reach * (1 - up), ax = L(L(0.5, 1.2, reach), 1.2, up), fx = L(L(1.0, 0.4, reach), 1.9, up), fy = L(L(-0.45, -0.05, reach), 0.4, up), az = L(L(0.1, 0.03, reach), -0.9, up);
        set('armR', ax, 0, az); set('foreR', fx, fy); set('spine', 0.06 + breathe - lean * 0.66); set('neck', 0.08 + lean * 0.25); set('head', lean * 0.15 + sip * 0.28, 0); break; }
      case 'pray': set('armL', 0.62, 0, 0.1); set('armR', 0.62, 0, -0.1); set('foreL', 1.75, -0.62); set('foreR', 1.75, 0.62); set('head', -0.28); break;
    }
    const k = 1 - Math.exp(-dt * 9); this.hipY += (hy - this.hipY) * k; this.b.hips.position.y = this.hipY;
    for (const n of BONES) { const w = o[n] ?? [0, 0, 0], c = (this.cur[n] ??= [...w]); for (let i = 0; i < 3; i++) c[i]! += (w[i]! - c[i]!) * k; this.b[n].rotation.set(c[0], c[1], c[2]); }
  }
  dispose(): void { this.geo.dispose(); this.skel.dispose(); this.root.removeFromParent(); }
}

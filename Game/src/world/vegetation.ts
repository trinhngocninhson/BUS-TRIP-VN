import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './noise.ts';
import { canvasTex, foliage, lib, std, TEX } from './materials.ts';
import { instanced } from './geo.ts';

export type Species = 'broad' | 'tall' | 'areca' | 'banana' | 'bamboo' | 'bush' | 'cypress' | 'far' | 'grass';
interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; cast: boolean }
const store = new Map<Species, Part[]>();
let mats: { leaf: THREE.Material; frond: THREE.Material; bamboo: THREE.Material; bark: THREE.Material; grass: THREE.Material; bananaLeaf: THREE.Material } | null = null;

function leafTexture(kind: 'leaf' | 'bamboo' | 'grass' | 'frond' | 'banana'): THREE.CanvasTexture {
  const r = rng(kind.length * 77 + 5);
  const t = canvasTex(256, 256, (g) => {
    const blade = (x: number, y: number, len: number, w: number, a: number, col: string): void => { g.save(); g.translate(x, y); g.rotate(a); const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, col); gr.addColorStop(1, `hsl(${70 + r() * 25} 42% ${30 + r() * 14}%)`); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -w, len, 0); g.quadraticCurveTo(len * 0.45, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(210,225,150,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(len, 0); g.stroke(); g.restore(); };
    const col = (l: number): string => `hsl(${84 + r() * 26} ${38 + r() * 16}% ${l + r() * 12}%)`;
    if (kind === 'leaf') for (let i = 0; i < 150; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 96; blade(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 24 + r() * 16, 7 + r() * 4, r() * 6.28, col(17 + (i / 150) * 14)); }
    if (kind === 'bamboo') for (let i = 0; i < 80; i++) blade(128 + (r() - 0.5) * 150, 40 + r() * 130, 50 + r() * 25, 5, 0.5 + r() * 2.1, col(24));
    if (kind === 'grass') for (let i = 0; i < 46; i++) blade(20 + r() * 216, 256, 110 + r() * 140, 6, -Math.PI / 2 + (r() - 0.5) * 0.7, col(22));
    if (kind === 'frond') { g.strokeStyle = '#6b7a35'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 128); g.lineTo(250, 128); g.stroke(); for (let i = 0; i < 44; i++) { const x = 14 + i * 5.3, l = 118 * Math.sin(Math.PI * (0.12 + 0.84 * (i / 44))); for (const s of [-1, 1]) blade(x, 128, l, 4.5, s * 1.05, col(20)); } }
    if (kind === 'banana') { g.fillStyle = col(28); g.beginPath(); g.ellipse(128, 128, 126, 56, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(200,220,130,.35)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.moveTo(i * 6.5, 128); g.lineTo(i * 6.5 + 14, 70); g.moveTo(i * 6.5, 128); g.lineTo(i * 6.5 + 14, 186); g.stroke(); } g.strokeStyle = '#c7d08a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke(); }
  });
  return t;
}
function materials(): NonNullable<typeof mats> {
  if (mats) return mats;
  const leafMat = (k: Parameters<typeof leafTexture>[0], amp: number): THREE.Material => { const m = new THREE.MeshStandardMaterial({ map: leafTexture(k), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.72, envMapIntensity: 0.7 }); m.map!.userData.shared = true; return foliage(m, amp); };
  mats = { leaf: leafMat('leaf', 0.035), frond: leafMat('frond', 0.045), bamboo: leafMat('bamboo', 0.06), grass: leafMat('grass', 0.35), bananaLeaf: leafMat('banana', 0.05), bark: foliage(std(TEX.bark(), { normal: 1.2 }), 0.035) };
  Object.values(mats).forEach((m) => lib.shared.add(m));
  return mats;
}
/** Leaf card with normals bent away from `centre` so crowns shade as volumes. */
function card(w: number, h: number, pos: THREE.Vector3, eul: THREE.Euler, centre: THREE.Vector3, shift = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h).toNonIndexed(); g.translate(shift, 0, 0);
  g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(eul)); g.translate(pos.x, pos.y, pos.z);
  const p = g.attributes.position!, n = g.attributes.normal!, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(centre); v.y += 0.6; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
function tube(pts: THREE.Vector3[], r0: number, r1: number, seg = 7): THREE.BufferGeometry {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 1, seg).toNonIndexed(), p = g.attributes.position!, uv = g.attributes.uv!, curve = new THREE.CatmullRomCurve3(pts), c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const t = uv.getX(i); curve.getPointAt(t, c); v.fromBufferAttribute(p, i).sub(c).multiplyScalar(r0 + (r1 - r0) * t).add(c); p.setXYZ(i, v.x, v.y, v.z); uv.setXY(i, uv.getY(i) * 2, t * 5); }
  return g;
}
function build(sp: Species): Part[] {
  const m = materials(), r = rng(sp.length * 991 + sp.charCodeAt(0)), V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z), wood: THREE.BufferGeometry[] = [], leaves: THREE.BufferGeometry[] = [];
  const e = (): THREE.Euler => new THREE.Euler(r() * 3.1, r() * 6.28, r() * 3.1);
  let leafMat = m.leaf;
  if (sp === 'broad' || sp === 'tall') {
    const H = sp === 'broad' ? 4.2 : 8, R = sp === 'broad' ? 3.1 : 2.1, top = V((r() - 0.5) * 0.8, H, (r() - 0.5) * 0.8);
    wood.push(tube([V(0, -0.4, 0), V(0.12, H * 0.4, -0.1), top, V(top.x, H + R * 0.8, top.z)], sp === 'broad' ? 0.24 : 0.18, 0.05));
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r(), y0 = H * (0.62 + r() * 0.35), tip = V(Math.cos(a) * R * (0.6 + r() * 0.4), H + R * (r() * 1.3 - 0.2), Math.sin(a) * R * (0.6 + r() * 0.4));
      wood.push(tube([V(0.1, y0, 0), V(tip.x * 0.5, (y0 + tip.y) / 2 + 0.2, tip.z * 0.5), tip], 0.08, 0.02, 4));
      for (let k = 0; k < 9; k++) { const c = tip.clone().add(V((r() - 0.5) * 2, (r() - 0.5) * 1.5, (r() - 0.5) * 2)), s = 1.3 + r() * 0.8; leaves.push(card(s, s, c, e(), V(0, H + R * 0.3, 0))); }
    }
    for (let k = 0; k < 16; k++) { const s = 1.6 + r() * 0.6; leaves.push(card(s, s, V((r() - 0.5) * R, H + R * (0.4 + r() * 0.8), (r() - 0.5) * R), e(), V(0, H, 0))); }
  } else if (sp === 'areca') {
    leafMat = m.frond; wood.push(tube([V(0, -0.3, 0), V(0.1, 3, 0), V(0.05, 6.6, 0.05)], 0.1, 0.065));
    for (let i = 0; i < 13; i++) { const a = i * 2.4, up = 0.95 - (i / 13) * 1.35; leaves.push(card(2.5, 1.1, V(0.05, 6.6, 0.05), new THREE.Euler(0.25, a, up, 'YZX'), V(0, 5.6, 0), 1.2)); }
  } else if (sp === 'banana') {
    leafMat = m.bananaLeaf;
    for (let q = 0; q < 3; q++) { const ox = (r() - 0.5) * 1.6, oz = (r() - 0.5) * 1.6, h = 1.7 + r(); wood.push(tube([V(ox, -0.2, oz), V(ox, h / 2, oz), V(ox, h, oz)], 0.13, 0.08, 6)); for (let i = 0; i < 7; i++) leaves.push(card(2.3, 0.9, V(ox, h, oz), new THREE.Euler(0.5, i * 0.9 + q, 1 - i * 0.16, 'YZX'), V(ox, h - 0.8, oz), 1.1)); }
  } else if (sp === 'bamboo') {
    leafMat = m.bamboo;
    for (let i = 0; i < 13; i++) { const a = r() * 6.28, d = r() * 0.9, l = 1.4 + r() * 1.6, h = 7 + r() * 3.5, b = V(Math.cos(a) * d, -0.2, Math.sin(a) * d), t = V(Math.cos(a) * (d + l), h, Math.sin(a) * (d + l)); wood.push(tube([b, V(b.x * 1.3, h * 0.55, b.z * 1.3), t], 0.05, 0.015, 5)); for (let k = 0; k < 7; k++) { const f = 0.4 + k * 0.09; leaves.push(card(1.5, 1.5, V(b.x * 1.2 + (t.x - b.x) * f * f, h * f, b.z * 1.2 + (t.z - b.z) * f * f), e(), V(0, h * 0.4, 0))); } }
  } else if (sp === 'bush') { for (let i = 0; i < 16; i++) { const s = 0.7 + r() * 0.5; leaves.push(card(s, s, V((r() - 0.5) * 1.3, 0.25 + r() * 0.75, (r() - 0.5) * 1.3), e(), V(0, 0, 0))); } }
  else if (sp === 'cypress') { wood.push(tube([V(0, -0.1, 0), V(0, 0.8, 0), V(0, 1.6, 0)], 0.04, 0.02, 5)); for (let i = 0; i < 34; i++) { const t = i / 34, rad = 0.36 * (1 - t) + 0.05, a = i * 2.4; leaves.push(card(0.5, 0.55, V(Math.cos(a) * rad, 0.2 + t * 1.75, Math.sin(a) * rad), new THREE.Euler(0.2, -a, r()), V(0, 0.2 + t, 0))); } }
  else if (sp === 'far') { for (let i = 0; i < 11; i++) leaves.push(card(5.6, 5, V((r() - 0.5) * 3.2, 2 + r() * 4, (r() - 0.5) * 3.2), new THREE.Euler((r() - 0.5) * 1.2, i * 0.75, 0), V(0, 1.5, 0))); }
  else { leafMat = m.grass; for (let i = 0; i < 3; i++) leaves.push(card(0.75, 0.55, V(0, 0.24, 0), new THREE.Euler(0, i * 1.05, 0), V(0, -1.5, 0))); }
  const out: Part[] = [], big = sp !== 'grass' && sp !== 'far';
  if (wood.length) out.push({ geo: mergeGeometries(wood)!, mat: m.bark, cast: big });
  out.push({ geo: mergeGeometries(leaves)!, mat: leafMat, cast: big });
  out.forEach((p) => { p.geo.userData.shared = true; }); [...wood, ...leaves].forEach((x) => x.dispose());
  return out;
}
export function plant(sp: Species, ms: THREE.Matrix4[], parent: THREE.Object3D): THREE.InstancedMesh[] {
  if (!ms.length) return [];
  let p = store.get(sp); if (!p) { p = build(sp); store.set(sp, p); }
  const cols = ms.map((m) => { const e = m.elements, h = Math.abs(Math.sin(e[12]! * 12.9 + e[14]! * 78.2)); return new THREE.Color().setHSL(0.2 + h * 0.06, 0.24 + h * 0.14, 0.56 + ((h * 7) % 1) * 0.2); });
  return p.map((q) => { const im = instanced(q.geo, q.mat, ms, q.cast, cols); parent.add(im); return im; });
}

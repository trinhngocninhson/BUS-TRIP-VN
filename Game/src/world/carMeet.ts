import * as THREE from 'three';
import type { Human } from '../characters/human.ts';
import { Bystander, type Act } from '../characters/bystander.ts';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, Builder, mesh } from './geo.ts';
import { bubble, makeRegular, REGULARS } from './teaStall.ts';

/** The regulars of the Ho Chi Minh City station: six invented men standing side by side, five cars around them and one sports
 *  motorbike. The vehicles are the game's own designs without any maker's name or badge. Everything faces -Z. */
const LINES = [
  ['Nắng Sài Gòn mà đứng cạnh xe trắng cho đỡ nóng.', 'Xe rửa từ sớm, lát nữa là bụi lại ngay.'], ['Đứng đây coi xe ra vô vui hơn ngồi nhà.', 'Ai qua đường nhớ coi xe hai bên nghen.'],
  ['Lái xe đường dài thì cứ hai tiếng nghỉ một lần.', 'Chiếc này chạy êm, chở cả nhà đi chơi được.'], ['Tôi vẫn thích xe máy, kẹt xe còn lách được.', 'Đội nón bảo hiểm đàng hoàng rồi mới chạy nha.'],
  ['Uống ly nước mía rồi đi tiếp anh em.', 'Chuyến này ra Thạch Long xa à nghen.'], ['Chụp chung tấm hình đi, đủ sáu anh em rồi!', 'Chiều mưa là cái chắc, nhớ đóng cửa kính.'],
];
/** Side profile (z, y) with cut-out wheel arches, extruded across the car's width. */
function side(pts: [number, number][], arches: [number, number][], width: number, sill: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), c = new THREE.CatmullRomCurve3(pts.map(([z, y]) => new THREE.Vector3(z, y, 0)), false, 'centripetal').getPoints(pts.length * 7); s.moveTo(c[0]!.x, c[0]!.y); for (const q of c.slice(1)) s.lineTo(q.x, q.y); // smooth outline through the given points
  for (const [z, r] of [...arches].sort((a, b) => b[0] - a[0])) { s.lineTo(z + r, sill); s.absarc(z, sill, r, 0, Math.PI, false); } s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: width - 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 4, curveSegments: 18 }); g.translate(0, 0, -(width - 0.14) / 2); g.rotateY(-Math.PI / 2); return g;
}
/** Round the nose and tail in plan view, and shade the panels smoothly. */
function rounded(g: THREE.BufferGeometry, h: number): THREE.BufferGeometry { const p = g.attributes.position!; for (let i = 0; i < p.count; i++) { const k = Math.max(0, (Math.abs(p.getZ(i)) - (h - 0.95)) / 0.95); p.setX(i, p.getX(i) * (1 - 0.15 * k * k)); } return toCreasedNormals(g, 0.55); }
/** Narrow the upper part of a cabin so the side windows lean in. */
function lean(g: THREE.BufferGeometry, y0: number, y1: number, by: number): THREE.BufferGeometry { const p = g.attributes.position!; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - by * Math.max(0, Math.min(1, (p.getY(i) - y0) / (y1 - y0))))); return toCreasedNormals(g, 0.55); }
function wheel(b: Builder, x: number, r: number, z: number, w: number, rim: string): void {
  const s = Math.sign(x) || 1, q = Math.PI / 2; b.cyl(r, r, w, x, r, z, '#141517', 32, 0, 0, q).cyl(r * 0.72, r * 0.72, w + 0.012, x, r, z, '#2a2d31', 28, 0, 0, q).add(new THREE.TorusGeometry(r * 0.7, 0.016, 8, 32), rim, at(x + s * (w / 2 + 0.004), r, z, 0, q)).cyl(0.05, 0.05, w + 0.04, x, r, z, rim, 14, 0, 0, q);
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; b.box(0.02, r * 0.66, 0.055, x + s * (w / 2 + 0.004), r + Math.cos(a) * r * 0.36, z + Math.sin(a) * r * 0.36, rim, a); }
}
type CarKind = 'sedan' | 'suv';
function car(kind: CarKind, colour: string): THREE.Group {
  const suv = kind === 'suv', W = suv ? 1.94 : 1.84, h = suv ? 2.4 : 2.38, belt = suv ? 1.14 : 0.96, hood = suv ? 1.06 : 0.86, roof = suv ? 1.74 : 1.42, sill = suv ? 0.36 : 0.28, r = suv ? 0.39 : 0.34, zf = -1.45, zr = 1.42;
  const paint = new Builder(), glass = new Builder(), trim = new Builder(), lamp = new Builder(), tail = new Builder();
  paint.add(rounded(side([[-h + 0.1, sill], [-h, sill + 0.14], [-h + 0.02, hood - 0.2], [-h + 0.16, hood - 0.06], [-0.98, belt - 0.03], [h - 0.55, belt + 0.02], [h - 0.06, belt - (suv ? 0 : 0.03)], [h, belt - 0.22], [h - 0.04, sill + 0.1], [h - 0.14, sill]], [[zf, r + 0.07], [zr, r + 0.07]], W, sill), h), colour);
  const a0 = -1.05, b1 = suv ? h - 0.12 : h - 0.62; // windscreen foot, rear window foot
  glass.add(lean(side([[a0, belt - 0.05], [a0 + (suv ? 0.62 : 0.78), roof - 0.05], [b1 - (suv ? 0.22 : 0.72), roof - 0.05], [b1, belt - 0.05]], [], W - 0.14, belt - 0.05), belt, roof, 0.2), '#0d1317');
  paint.add(lean(side([[a0 + (suv ? 0.6 : 0.76), roof - 0.06], [a0 + (suv ? 0.8 : 1), roof], [b1 - (suv ? 0.5 : 1), roof], [b1 - (suv ? 0.2 : 0.7), roof - 0.06]], [], W - 0.4, roof - 0.06), 0, 1, 0), colour);
  for (const s of [-1, 1]) { // pillars, door gaps, handles, mirrors, lamps
    const px = s * (W / 2 - 0.13); trim.box(0.03, roof - belt + 0.02, 0.07, px - s * 0.02, (roof + belt) / 2 - 0.02, 0.22, '#15181a', 0, 0, s * 0.33);
    for (const z of [-0.92, 0.22, 1.2]) trim.box(0.006, belt - sill - 0.16, 0.012, s * (W / 2 + 0.001), (belt + sill) / 2, z, '#0c0d0e');
    for (const z of [0.0, 1.0]) trim.box(0.025, 0.028, 0.17, s * (W / 2 + 0.012), belt - 0.13, z, '#c9ced2'); trim.box(0.02, 0.05, 2.1, s * (W / 2 + 0.004), sill + 0.06, 0, suv ? '#1a1c1e' : '#c9ced2');
    paint.box(0.2, 0.13, 0.1, s * (W / 2 + 0.1), belt + 0.08, -0.72, colour); trim.box(0.17, 0.1, 0.01, s * (W / 2 + 0.1), belt + 0.08, -0.665, '#a7b4bd');
    lamp.box(0.42, suv ? 0.13 : 0.1, 0.1, s * (W / 2 - 0.36), hood - 0.2, -h + 0.0, '#f3f8ff', 0, s * -0.2); tail.box(0.42, 0.11, 0.08, s * (W / 2 - 0.35), belt - 0.2, h - 0.01, '#ffffff', 0, s * 0.18);
    for (const z of [zf, zr]) wheel(trim, s * (W / 2 - 0.12), r, z, 0.23, suv ? '#8c9298' : '#d3d8dc');
    if (suv) trim.box(0.04, 0.04, 2.3, s * 0.64, roof + 0.05, 0.6, '#9aa1a6');
  }
  trim.box(W - 1.12, suv ? 0.28 : 0.2, 0.05, 0, hood - 0.26, -h - 0.035, '#0f1113'); for (let k = 0; k < (suv ? 4 : 3); k++) trim.box(W - 1.16, 0.014, 0.02, 0, hood - 0.33 + k * 0.065, -h - 0.065, '#b9c0c5');
  trim.box(W - 0.62, 0.13, 0.05, 0, sill + 0.14, -h - 0.025, '#16181a').box(W - 0.52, 0.14, 0.05, 0, sill + 0.14, h + 0.02, '#16181a').box(0.52, 0.12, 0.012, 0, sill + 0.28, -h - 0.06, '#f2f2ee').box(0.52, 0.12, 0.012, 0, belt - 0.34, h + 0.055, '#f2f2ee'); trim.box(W - 0.3, 0.1, h * 2 - 0.5, 0, sill + 0.02, 0, '#0c0d0e');
  const g = new THREE.Group(); g.add(mesh(paint.geometry(), M.paint), mesh(glass.geometry(), M.glass), mesh(trim.geometry(), M.trim), mesh(lamp.geometry(), M.lamp, false), mesh(tail.geometry(), M.tail, false)); return g;
}
/** An unfaired sports motorbike on its side stand: trellis frame, big tank, short tail, twin exhausts. */
function sportBike(colour: string): THREE.Group {
  const p = new Builder(), t = new Builder(), lamp = new Builder(), tail = new Builder(), q = Math.PI / 2;
  const tube = (a: [number, number, number], b: [number, number, number], r: number, c: string): void => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A); t.add(new THREE.CylinderGeometry(r, r, d.length(), 10), c, new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
  for (const [z, w] of [[-0.74, 0.12], [0.7, 0.18]] as const) { t.add(new THREE.TorusGeometry(0.255, w / 2, 14, 36).scale(1, 1, 1), '#121314', at(0, 0.315, z, 0, q)); t.add(new THREE.TorusGeometry(0.2, 0.014, 8, 32), colour, at(w / 2 - 0.01, 0.315, z, 0, q)).add(new THREE.TorusGeometry(0.2, 0.014, 8, 32), colour, at(-w / 2 + 0.01, 0.315, z, 0, q)); t.cyl(0.045, 0.045, w + 0.06, 0, 0.315, z, '#3a3d40', 14, 0, 0, q); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; t.box(0.03, 0.19, 0.028, 0, 0.315 + Math.cos(a) * 0.11, z + Math.sin(a) * 0.11, '#2a2c2f', a); } for (const s of z < 0 ? [-1, 1] : [1]) t.add(new THREE.TorusGeometry(0.125, 0.022, 4, 30).scale(1, 1, 0.25), '#b4babf', at(s * (w / 2 + 0.03), 0.315, z, 0, q)); }
  for (const s of [-1, 1]) { tube([s * 0.1, 0.315, -0.74], [s * 0.1, 0.98, -0.5], 0.027, '#c9a24a'); tube([s * 0.08, 0.92, -0.46], [s * 0.15, 0.52, 0.12], 0.022, colour); tube([s * 0.08, 0.8, -0.42], [s * 0.16, 0.74, 0.2], 0.022, colour); tube([s * 0.15, 0.6, -0.1], [s * 0.15, 0.78, 0.22], 0.018, colour); tube([s * 0.11, 0.48, 0.16], [s * 0.12, 0.315, 0.7], 0.032, '#3b3f43'); tube([0, 1.02, -0.47], [s * 0.36, 1.06, -0.4], 0.014, '#26282a'); tube([s * 0.28, 1.05, -0.42], [s * 0.39, 1.065, -0.39], 0.02, '#111213'); tube([s * 0.24, 1.04, -0.43], [s * 0.34, 1.22, -0.44], 0.007, '#1a1b1c'); t.sph(0.06, s * 0.36, 1.235, -0.44, '#1d1f21', 1.25, 0.75, 0.3); tube([s * 0.1, 0.4, -0.3], [s * 0.17, 0.3, 0.1], 0.025, '#8b9095'); tube([s * 0.17, 0.3, 0.1], [s * 0.2, 0.52, 0.72], 0.048, '#26282b'); tube([s * 0.15, 0.4, 0.22], [s * 0.25, 0.4, 0.22], 0.014, '#8b9095'); }
  t.box(0.3, 0.34, 0.42, 0, 0.5, -0.08, '#33373b').box(0.24, 0.24, 0.2, 0, 0.66, -0.16, '#45494e', 0.3); for (let k = 0; k < 5; k++) t.box(0.33, 0.012, 0.26, 0, 0.56 + k * 0.04, -0.2, '#6d7378', 0.3); t.box(0.34, 0.3, 0.05, 0, 0.6, -0.4, '#1b1d1f', 0.2); t.cyl(0.1, 0.1, 0.36, 0, 0.46, 0.02, '#55595e', 20, 0, 0, q);
  p.add(new THREE.SphereGeometry(0.2, 24, 18).scale(0.8, 0.72, 1.42), colour, at(0, 0.92, -0.16, 0.1)); for (const s of [-1, 1]) p.add(new THREE.SphereGeometry(0.13, 18, 12).scale(0.45, 0.8, 1.35), colour, at(s * 0.15, 0.78, -0.36, 0.5)); p.add(new THREE.SphereGeometry(0.13, 18, 12).scale(0.8, 0.5, 1.9), colour, at(0, 0.9, 0.66, 0.28)); p.add(new THREE.TorusGeometry(0.33, 0.07, 8, 16, 1.5).scale(1, 1, 1.1), colour, at(0, 0.315, -0.74, 0, q)); p.add(new THREE.SphereGeometry(0.13, 18, 12).scale(1, 0.85, 0.75), colour, at(0, 0.93, -0.6)); p.box(0.15, 0.12, 0.34, 0, 0.42, -0.26, colour, 0.2);
  t.add(new THREE.SphereGeometry(0.15, 18, 12).scale(0.82, 0.34, 1.5), '#17181a', at(0, 0.87, 0.24, -0.02)).add(new THREE.SphereGeometry(0.1, 14, 10).scale(0.9, 0.4, 1.4), '#17181a', at(0, 0.965, 0.58, 0.25)); tube([0.13, 0.36, 0.1], [0.3, 0.02, 0.16], 0.012, '#8b9095');
  for (const s of [-1, 1]) lamp.add(new THREE.SphereGeometry(0.045, 12, 8).scale(1.2, 0.6, 0.5), '#f3f8ff', at(s * 0.06, 0.92, -0.695, 0, 0, s * 0.3)); tail.box(0.12, 0.03, 0.03, 0, 0.99, 0.9, '#ffffff');
  const g = new THREE.Group(), b = new THREE.Group(); b.add(mesh(p.geometry(), M.paint), mesh(t.geometry(), M.trim), mesh(lamp.geometry(), M.lamp, false), mesh(tail.geometry(), M.tail, false)); b.rotation.z = -0.12; g.add(b); return g;
}
let M: { paint: THREE.Material; glass: THREE.Material; trim: THREE.Material; lamp: THREE.Material; tail: THREE.Material };
const CARS: { kind: CarKind; colour: string; x: number; z: number; yaw: number }[] = [
  { kind: 'suv', colour: '#0d0f12', x: 0, z: 4.1, yaw: 0 }, { kind: 'sedan', colour: '#e9ebec', x: -3.3, z: 4.3, yaw: -0.22 }, { kind: 'sedan', colour: '#8e1219', x: 3.3, z: 4.3, yaw: 0.22 },
  { kind: 'suv', colour: '#e4e2dc', x: -6.1, z: 0.9, yaw: -0.75 }, { kind: 'sedan', colour: '#16345f', x: 6.5, z: 1.1, yaw: 0.75 },
];
const BIKE = { x: 3.7, z: -0.9, yaw: 0.5 };
export class CarMeet {
  readonly root = new THREE.Group(); readonly men: Human[] = []; readonly cars: THREE.Group[] = []; readonly bike: THREE.Group; private life: Bystander[] = []; private talk = -1; private talkT = 2; private bub: THREE.Sprite | null = null; private said = LINES.map(() => 0);
  constructor() {
    this.root.name = 'CarMeet';
    M = { paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 }), glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.5 }), trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 }), lamp: new THREE.MeshStandardMaterial({ color: '#eef5ff', emissive: '#dfeaff', emissiveIntensity: 0.5, roughness: 0.1 }), tail: new THREE.MeshStandardMaterial({ color: '#8c0f12', emissive: '#ff1a10', emissiveIntensity: 0.25, roughness: 0.2 }) };
    for (const c of CARS) { const g = car(c.kind, c.colour); g.position.set(c.x, 0.01, c.z); g.rotation.y = c.yaw; this.cars.push(g); this.root.add(g); }
    this.bike = sportBike('#3f9b2c'); this.bike.position.set(BIKE.x, 0.01, BIKE.z); this.bike.rotation.y = BIKE.yaw; this.root.add(this.bike);
    const acts: Act[] = ['arms', 'phone', 'watch', 'wave', 'arms', 'watch'];
    REGULARS.forEach((_, i) => { const h = makeRegular(i), x = (i - 2.5) * 0.86; h.root.position.set(x, 0, 0.1 * ((i % 2) * 2 - 1)); h.root.rotation.y = x * 0.07; this.men.push(h); this.root.add(h.root); this.life.push(new Bystander(h, Math.random, { acts })); });
  }
  /** Axis-aligned boxes (station coordinates) that the player cannot walk through. */
  footprints(): { x0: number; x1: number; z0: number; z1: number }[] {
    const out: { x0: number; x1: number; z0: number; z1: number }[] = [], p = new THREE.Vector3();
    const add = (o: THREE.Object3D, z: number, r: number): void => { o.updateWorldMatrix(true, false); p.set(0, 0, z).applyMatrix4(o.matrixWorld); out.push({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r }); };
    for (const c of this.cars) for (const z of [-1.7, -0.85, 0, 0.85, 1.7]) add(c, z, 0.72); for (const z of [-0.6, 0, 0.6]) add(this.bike, z, 0.2); for (const h of this.men) add(h.root, 0, 0.12); return out;
  }
  update(dt: number, camDist: number): void {
    this.men.forEach((h, i) => { const busy = i === this.talk; if (busy) { h.pose = 'stand'; h.gesture = 'talk'; h.holding = false; } this.life[i]!.update(dt, busy); h.update(dt); });
    if ((this.talkT -= dt) > 0) return;
    if (this.talk >= 0) { this.clear(); this.talk = -1; this.talkT = 1.5; return; }
    this.talk = Math.floor(Math.random() * this.men.length); const L = LINES[this.talk]!, line = L[this.said[this.talk]!++ % L.length]!, h = this.men[this.talk]!; this.talkT = 3.2 + line.length * 0.055;
    if (camDist < 30) { this.bub = bubble(REGULARS[this.talk]!.name, line); this.bub.position.set(h.root.position.x, 1.88 * h.scale, h.root.position.z); this.root.add(this.bub); }
  }
  private clear(): void { if (this.bub) { this.bub.removeFromParent(); this.bub.material.map?.dispose(); this.bub.material.dispose(); this.bub = null; } }
  dispose(): void { this.clear(); for (const h of this.men) h.dispose(); this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); } }); for (const m of Object.values(M)) m.dispose(); this.root.removeFromParent(); }
}

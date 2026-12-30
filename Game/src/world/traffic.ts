import * as THREE from 'three';
import { at, Builder, mesh } from './geo.ts';
import { clamp, rng } from './noise.ts';
import { curvature, heading, laneOffset, metresPerS, pitch, pointAt } from './routePath.ts';
import { ROUTE } from '../../../Shared/route.ts';
import { lib } from './materials.ts';

type Kind = 'motorbike' | 'car' | 'pickup' | 'truck' | 'coach' | 'bicycle';
const SPEC: Record<Kind, { len: number; v: number; lane: number; weight: number }> = { motorbike: { len: 2, v: 11.5, lane: 3.6, weight: 0.42 }, car: { len: 4.4, v: 15, lane: 2, weight: 0.27 }, pickup: { len: 5.2, v: 14, lane: 2, weight: 0.1 }, truck: { len: 8, v: 11.5, lane: 2, weight: 0.12 }, coach: { len: 11, v: 13.5, lane: 2, weight: 0.05 }, bicycle: { len: 1.8, v: 4, lane: 4.3, weight: 0.04 } };
interface Actor { kind: Kind; obj: THREE.Group; dir: 1 | -1; s: number; v: number; want: number; lane: number; wheels: THREE.Object3D[]; brake: THREE.MeshStandardMaterial; bus: boolean }
let mats: { body: THREE.MeshPhysicalMaterial; flat: THREE.MeshStandardMaterial } | null = null;
const geos = new Map<string, THREE.BufferGeometry>();

function profile(points: [number, number][], width: number): THREE.BufferGeometry { const s = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))); const g = new THREE.ExtrudeGeometry(s, { depth: width - 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -(width - 0.16) / 2); g.rotateY(-Math.PI / 2); return g; }
const wheel = (r: number, w: number): THREE.BufferGeometry => new Builder().cyl(r, r, w, 0, 0, 0, '#17181a', 20, 0, 0, Math.PI / 2).cyl(r * 0.6, r * 0.6, w + 0.02, 0, 0, 0, '#a7adb1', 14, 0, 0, Math.PI / 2).box(w + 0.03, r * 1.05, 0.06, 0, 0, 0, '#6d7377').geometry();
/** Vehicles face -Z. Colours come from a small palette; geometry is shared between instances. */
function model(kind: Kind, colour: string, idx: number): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry | null; tail: THREE.BufferGeometry; wheels: [number, number, number, number, number][] } {
  const get = (k: string, f: () => THREE.BufferGeometry): THREE.BufferGeometry => { let g = geos.get(k); if (!g) { g = f(); g.userData.shared = true; geos.set(k, g); } return g; };
  const key = `${kind}${idx}`, b = new Builder(), gl = new Builder(), tl = new Builder(); let wheels: [number, number, number, number, number][] = [], hasGlass = true;
  if (kind === 'car' || kind === 'pickup') {
    const L = kind === 'car' ? 4.3 : 5.1, h = L / 2, W = 1.76, up = kind === 'pickup' ? 0.18 : 0;
    b.add(profile([[-h, 0.34 + up], [-h, 0.72 + up], [-h + 0.35, 0.84 + up], [-0.95, 0.94 + up], [h - 0.3, 0.96 + up], [h, 0.8 + up], [h, 0.36 + up]], W), colour);
    const c0 = -0.95, c1 = kind === 'car' ? h - 0.55 : 0.95; gl.add(profile([[c0, 0.93 + up], [c0 + 0.65, 1.44 + up], [c1 - 0.5, 1.46 + up], [c1, 0.95 + up]], W - 0.18), '#10161a'); b.add(profile([[c0 + 0.66, 1.46 + up], [c0 + 0.9, 1.5 + up], [c1 - 0.7, 1.51 + up], [c1 - 0.5, 1.47 + up]], W - 0.26), colour);
    b.box(W - 0.2, 0.2, 0.06, 0, 0.5 + up, -h - 0.06, '#1b1d1f'); for (const s of [-1, 1]) { b.box(0.38, 0.13, 0.08, s * 0.62, 0.72 + up, -h - 0.05, '#eef3f6'); tl.box(0.34, 0.14, 0.05, s * 0.64, 0.8 + up, h + 0.07, '#fff'); b.box(0.1, 0.12, 0.18, s * 0.98, 1.0 + up, -0.55, colour); }
    if (kind === 'pickup') b.box(W - 0.24, 0.05, 1.35, 0, 0.99 + up, 1.75, '#17191b');
    wheels = [-1.35, 1.32].flatMap((z) => [-1, 1].map((s) => [s * 0.82, 0.33 + up * 0.3, z, 0.33 + up * 0.3, 0.22] as [number, number, number, number, number]));
  } else if (kind === 'truck') {
    b.add(profile([[-4, 0.55], [-4, 1.35], [-3.8, 2.55], [-2.3, 2.6], [-2.3, 0.55]], 2.2), colour); gl.box(1.9, 0.8, 0.05, 0, 1.95, -3.98, '#10161a', -0.16); gl.box(2.24, 0.6, 0.8, 0, 1.95, -3.2, '#10161a');
    b.box(2.3, 0.25, 6.1, 0, 0.85, 0.95, '#33373a'); b.box(2.35, 1.9, 5.9, 0, 1.95, 1.0, ['#4f6f8f', '#8a8d8f', '#6e7f58'][idx % 3]!); for (let k = 0; k < 9; k++) b.box(2.4, 1.9, 0.06, 0, 1.95, -1.9 + k * 0.72, '#75797c');
    for (const s of [-1, 1]) { b.box(0.35, 0.18, 0.06, s * 0.8, 0.85, -4.08, '#eef3f6'); tl.box(0.3, 0.16, 0.05, s * 0.9, 0.85, 4.02, '#fff'); } wheels = [-3.1, 1.6, 2.7].flatMap((z) => [-1, 1].map((s) => [s * 0.98, 0.48, z, 0.48, 0.28] as [number, number, number, number, number]));
  } else if (kind === 'coach') {
    b.add(profile([[-5.4, 0.4], [-5.45, 1.5], [-5.15, 3.1], [-4.9, 3.25], [5.3, 3.25], [5.45, 3.0], [5.45, 0.4]], 2.45), colour); gl.box(2.5, 0.95, 9.4, 0, 2.2, 0.35, '#10161a'); gl.box(2.1, 1.35, 0.08, 0, 2.2, -5.38, '#10161a', -0.17); b.box(2.51, 0.2, 9.6, 0, 1.2, 0.3, '#d8a021');
    for (const s of [-1, 1]) { b.box(0.4, 0.2, 0.06, s * 0.85, 0.8, -5.53, '#eef3f6'); tl.box(0.18, 0.5, 0.05, s * 1.0, 1.1, 5.55, '#fff'); } wheels = [-3.4, 3].flatMap((z) => [-1, 1].map((s) => [s * 1.1, 0.5, z, 0.5, 0.28] as [number, number, number, number, number]));
  } else {
    hasGlass = false; const bike = kind === 'bicycle', shirt = ['#2f5d8c', '#8c2f39', '#3c6b45', '#c9c2b0'][idx % 4]!;
    if (bike) { b.cyl(0.02, 0.02, 0.75, 0, 0.62, 0, '#3a5f7d', 6, 1.2).cyl(0.02, 0.02, 0.6, 0, 0.6, 0.18, '#3a5f7d', 6, -0.3).cyl(0.02, 0.02, 0.75, 0, 0.7, -0.45, '#3a5f7d', 6, 0.3).box(0.5, 0.03, 0.03, 0, 1.05, -0.42, '#222').box(0.16, 0.06, 0.26, 0, 0.9, 0.28, '#222'); }
    else { b.add(profile([[-0.55, 0.42], [-0.62, 0.95], [-0.42, 0.98], [-0.28, 0.5], [0.18, 0.45], [0.22, 0.76], [0.85, 0.82], [0.8, 0.5], [0.35, 0.34]], 0.3), colour); b.box(0.28, 0.1, 0.78, 0, 0.83, 0.42, '#17181a'); b.box(0.66, 0.04, 0.04, 0, 1.05, -0.45, '#222'); b.cyl(0.03, 0.03, 0.6, 0, 0.6, -0.62, '#888', 8, -0.3); b.cyl(0.05, 0.04, 0.55, 0.16, 0.36, 0.55, '#9a9a9a', 8, Math.PI / 2 - 0.1); b.sph(0.08, 0, 0.88, -0.68, '#eef3f6'); for (const s of [-1, 1]) b.cyl(0.006, 0.006, 0.25, s * 0.28, 1.18, -0.43, '#222', 5).sph(0.055, s * 0.3, 1.31, -0.43, '#333', 1.2, 0.8, 0.3); }
    tl.box(0.14, 0.08, 0.05, 0, 0.74, 0.92, '#fff'); const y = bike ? 0.08 : 0; // rider
    b.add(new THREE.CapsuleGeometry(0.17, 0.38, 6, 12), shirt, at(0, 1.2 + y, 0.26, -0.12)); b.sph(0.11, 0, 1.62 + y, 0.18, '#c99b78'); if (bike) b.add(new THREE.ConeGeometry(0.24, 0.16, 20), '#d8c38f', at(0, 1.75 + y, 0.18)); else b.sph(0.145, 0, 1.66 + y, 0.2, ['#a11f24', '#22262a', '#e6e6e6', '#1d4f7a'][idx % 4]!, 1, 0.95, 1.1);
    for (const s of [-1, 1]) { b.add(new THREE.CapsuleGeometry(0.075, 0.38, 4, 8), '#2b3038', at(s * 0.13, 0.9 + y, 0.08, 1.35)); b.add(new THREE.CapsuleGeometry(0.06, 0.36, 4, 8), '#2b3038', at(s * 0.14, 0.62 + y, -0.15, 0.15)); b.add(new THREE.CapsuleGeometry(0.045, 0.5, 4, 8), shirt, at(s * 0.23, 1.2 + y, -0.08, 1.05)); }
    wheels = [[0, 0.3, -0.66, 0.3, bike ? 0.04 : 0.1], [0, 0.3, 0.6, 0.3, bike ? 0.04 : 0.11]];
  }
  return { body: get(key + 'b', () => b.geometry()), glass: hasGlass ? get(key + 'g', () => gl.geometry()) : null, tail: get(key + 't', () => tl.geometry()), wheels };
}
/** Lane-following traffic with IDM spacing. Oncoming vehicles use the left lane; in one-way mode everybody drives forward. */
export class Traffic {
  readonly root = new THREE.Group(); private actors: Actor[] = []; private r = rng(Date.now() & 0xffff); private cool = 0;
  constructor(private max: number) {
    mats ??= { body: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2, clearcoat: 0.8 }), flat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.4 }) }; lib.shared.add(mats.body); lib.shared.add(mats.flat);
  }
  get count(): number { return this.actors.length; }
  get list(): readonly { s: number; dir: 1 | -1; v: number; lane: number }[] { return this.actors; }
  private spawn(busS: number, oneWay: boolean, first: boolean): void {
    const dir: 1 | -1 = oneWay || this.r() < 0.42 ? 1 : -1, ahead = dir === -1 || this.r() < 0.55, dist = first ? 60 + this.r() * 420 : ahead ? 380 + this.r() * 120 : -170 - this.r() * 40, s = busS + dist;
    if (s < 5 || s > ROUTE.length - 5) return;
    let x = this.r(), kind: Kind = 'car'; for (const [k, v] of Object.entries(SPEC) as [Kind, (typeof SPEC)[Kind]][]) { if ((x -= v.weight) < 0) { kind = k; break; } }
    const sp = SPEC[kind]; if (this.actors.some((a) => a.dir === dir && Math.abs(a.s - s) < 26 + sp.len)) return;
    if (dir === 1 && dist < 0 && kind === 'bicycle') return;
    const pal = ['#8f1d22', '#d9dadb', '#22262b', '#5c6670', '#1f3e66', '#b8b2a4'], idx = Math.floor(this.r() * pal.length), m = model(kind, pal[idx]!, idx), g = new THREE.Group(), brake = new THREE.MeshStandardMaterial({ color: '#7a1010', emissive: '#ff1a10', emissiveIntensity: 0.2 });
    g.add(mesh(m.body, mats!.body), mesh(m.tail, brake, false)); if (m.glass) g.add(mesh(m.glass, mats!.flat, false));
    const wheels = m.wheels.map(([wx, wy, wz, r, w]) => { const k = `w${r}${w}`; let q = geos.get(k); if (!q) { q = wheel(r, w); q.userData.shared = true; geos.set(k, q); } const o = mesh(q, mats!.body, false); o.position.set(wx, wy, wz); o.userData.r = r; g.add(o); return o; });
    this.root.add(g); this.actors.push({ kind, obj: g, dir, s, v: sp.v * 0.8, want: sp.v * (0.85 + this.r() * 0.3), lane: sp.lane + (this.r() - 0.5) * 0.3, wheels, brake, bus: false });
  }
  /** Returns the bus's leader (gap in metres and speed). */
  update(dt: number, bus: { s: number; v: number; len: number; offset: number }, density: number, oneWay: boolean): { gap: number; speed: number } {
    const target = Math.round(this.max * density);
    if (!this.actors.length && target) for (let i = 0; i < target; i++) this.spawn(bus.s, oneWay, true);
    if ((this.cool -= dt) <= 0) { this.cool = 0.7; if (this.actors.length < target) this.spawn(bus.s, oneWay, false); }
    const lead = { gap: 999, speed: 0 };
    this.actors = this.actors.filter((a) => {
      if (a.s < bus.s - 260 || a.s > bus.s + 620 || a.s < 2 || a.s > ROUTE.length - 2 || (oneWay && a.dir === -1 && Math.abs(a.s - bus.s) > 250)) { a.obj.removeFromParent(); a.brake.dispose(); return false; }
      let gap = 999, lv = 0; const L = SPEC[a.kind].len;
      for (const b of this.actors) if (b !== a && b.dir === a.dir && Math.abs(b.lane - a.lane) < 1.4) { const g = (b.s - a.s) * a.dir - (L + SPEC[b.kind].len) / 2; if (g > -1 && g < gap) { gap = g; lv = b.v; } }
      if (a.dir === 1) { const d = bus.s - a.s, g = Math.abs(d) - (L + bus.len) / 2, inLane = bus.offset < 5.2; if (d > 0 && inLane && g < gap) { gap = g; lv = bus.v; } if (d < 0 && inLane && a.lane < 3.2 + L * 0.2 && g < lead.gap) { lead.gap = Math.max(0.5, g); lead.speed = a.v; } }
      const vc = Math.min(a.want, Math.sqrt(2.2 / Math.max(1e-4, Math.abs(curvature(a.s + a.dir * 15))))), want = 2.5 + a.v * 1.3 + (a.v * (a.v - lv)) / 3.2, acc = clamp(1.5 * (1 - Math.pow(a.v / vc, 4) - Math.pow(Math.max(0, want) / Math.max(0.6, gap), 2)), -6, 1.5);
      a.v = Math.max(0, a.v + acc * dt); a.s += (a.dir * a.v * dt) / metresPerS(a.s); a.brake.emissiveIntensity = acc < -0.6 ? 3 : 0.2;
      const p = pointAt(a.s, a.dir * a.lane), h = heading(a.s); a.obj.position.set(p.x, p.y + 0.03, p.z); a.obj.rotation.set(a.dir * pitch(a.s), h + (a.dir === -1 ? Math.PI : 0), a.kind === 'motorbike' ? clamp(-curvature(a.s) * a.v * a.v * 0.1, -0.4, 0.4) * a.dir : 0, 'YXZ');
      for (const w of a.wheels) w.rotation.x -= (a.v * dt) / (w.userData.r as number);
      return true;
    });
    return lead;
  }
  dispose(): void { for (const a of this.actors) a.brake.dispose(); this.actors = []; this.root.removeFromParent(); }
}
export { laneOffset };

import * as THREE from 'three';
import type { VisitWorld } from './siteWorld.ts';
import { sign } from './roadWorld.ts';
import type { QualityProfile } from '../core/quality.ts';
import type { Waypoint } from '../characters/passengers.ts';
import { canvasTex, disposeTree, flagCloth, lib, std, terrainMaterial, TEX, wind } from './materials.ts';
import { at, Builder, gridGeometry, instanced, mesh } from './geo.ts';
import { clamp, fbm, lerp, noise, ridged, rng, smooth } from './noise.ts';
import { plant, type Species } from './vegetation.ts';

/* Site plan (metres, visitors walk towards -Z). Relative positions between the photographed areas are UNKNOWN; see Docs/Reference/ThachLong.
   z=+66 parking (game staging) · +44 gate · +24..-6 brick stairway · -6..-38 blue terrace with prayer wheel · -70 Lungta cone · -118 cave mouth */
export interface InfoPoint { id: string; pos: THREE.Vector3; label: string; text: string }
const TERR_Y = -9, CAVE_Z = -116, CAVE_L = 44, STAIR = { z0: 24, z1: -6, w: 2.6 };
const WHEEL = { x: 0, z: -22, r: 2.9, h: 12.5 }, CONE = { x: 13, z: -72, r: 17, h: 21 };
const pathX = (z: number): number => lerp(0, -10, smooth(-40, -56, z)) + lerp(0, 10, smooth(-92, -110, z)); // walkway bends around the cone
function flat(x: number, z: number): number { // designed grade before natural relief
  if (z > STAIR.z0) return 0; if (z > STAIR.z1) return lerp(TERR_Y, 0, (z - STAIR.z1) / (STAIR.z0 - STAIR.z1)); return TERR_Y;
}
const walkway = (x: number, z: number): number => Math.min(z > 40 ? Math.max(0, Math.abs(x) - 24) : z > STAIR.z0 ? Math.abs(x) - 4 : z > STAIR.z1 ? Math.abs(x) - 3.4 : z > -39 ? Math.max(0, Math.abs(x) - 17) : 99, z <= -38 && z > CAVE_Z - 2 ? Math.abs(x - pathX(z)) - 3 : 99, Math.hypot(x - CONE.x, z - CONE.z) - CONE.r - 1.5, z > CAVE_Z && z < CAVE_Z + 16 ? Math.abs(x) - 11 : 99);
function relief(x: number, z: number): number {
  const g = flat(x, z), d = Math.max(0, walkway(x, z)), n = fbm(x / 24, z / 24, 4) - 0.5; let h = g + smooth(0, 14, d) * n * 5;
  if (z < STAIR.z0 + 8 && z > STAIR.z1 - 4) h += smooth(1, 16, d) * 2.4; // embankment beside the stairs
  const far = Math.max(smooth(38, 150, Math.abs(x)), smooth(-104, -118, z) * smooth(10.5, 15, Math.abs(x) + (z < CAVE_Z - 0.5 ? 40 : 0)), smooth(90, 190, z));
  if (far > 0) { const cliff = z < CAVE_Z + 8 ? smooth(CAVE_Z + 8, CAVE_Z - 10, z) : 0, m = (44 + 95 * fbm(x / 130 + 4, z / 130, 4) + 34 * ridged(x / 60, z / 60, 3)) * smooth(38, 210, Math.abs(x)); h += far * m; h = Math.max(h, g + cliff * (26 + 30 * fbm(x / 40, z / 40, 4) + smooth(-125, -260, z) * 95 * (0.6 + 0.6 * noise(x / 90, z / 90))) * smooth(9.5, 14, Math.abs(x) + (z < CAVE_Z - 0.5 ? 40 : 0))); }
  return h;
}
/** Cave section: half width, ceiling height above floor and floor offset along depth t (0 mouth … 1 end). */
function cave(t: number): { w: number; h: number; y: number; cx: number } { return { w: lerp(6.2, 10.5, smooth(0.05, 0.35, t)) * (1 - 0.45 * smooth(0.72, 1, t)), h: lerp(7.2, 11.5, smooth(0.05, 0.4, t)) - 4 * smooth(0.7, 1, t), y: smooth(0.5, 0.62, t) * 2.1, cx: Math.sin(t * 2.6) * 2.4 }; }
export class ThachLongWorld implements VisitWorld {
  readonly id = 'thach_long'; readonly area = { x0: -18, x1: 40, z0: -160, z1: 67 }; readonly root = new THREE.Group(); readonly spawn = new THREE.Vector3(2, 0, 60);
  readonly infos: InfoPoint[] = []; readonly signSpot = new THREE.Vector3(-5, 0, 50); readonly photoSpot = new THREE.Vector3(0, TERR_Y, -9); readonly caveSpot = new THREE.Vector3(0, TERR_Y, CAVE_Z - 6);
  private wheel = new THREE.Group(); private spinV = 0.12; private candles: THREE.PointLight[] = []; private solids: { x: number; z: number; r: number }[] = [];
  readonly waypoints: Waypoint[] = [{ x: 0, z: 56, next: [1] }, { x: 0, z: 46, next: [0, 2] }, { x: 0, z: 34, next: [1, 3], spot: 'look' }, { x: 0, z: 23, next: [2, 4] }, { x: 0, z: -8, next: [3, 5, 6] }, { x: -7, z: -15, next: [4, 7], spot: 'photo' }, { x: 7, z: -15, next: [4, 8], spot: 'photo' }, { x: -8, z: -29, next: [5, 9], spot: 'photo' }, { x: 8, z: -29, next: [6, 9], spot: 'look' }, { x: 0, z: -35, next: [7, 8, 10] }, { x: pathX(-60), z: -60, next: [9, 11, 15], spot: 'photo' }, { x: pathX(-90), z: -90, next: [10, 12, 15] }, { x: 0, z: -111, next: [11, 13], spot: 'photo' }, { x: 1, z: CAVE_Z - 9, next: [12, 14] }, { x: 2.2, z: CAVE_Z - 18, next: [13], spot: 'pray' }, { x: CONE.x - CONE.r - 3, z: CONE.z, next: [10, 11, 16] }, { x: CONE.x - 7, z: CONE.z, next: [15], spot: 'look' }];
  private terr: THREE.MeshStandardMaterial;
  constructor(private q: QualityProfile) { this.root.name = 'ThachLongWorld'; this.terr = terrainMaterial(0.02); this.terr.userData = {}; }
  async load(progress: (n: number, total: number) => void, signal: AbortSignal): Promise<void> {
    const steps: (() => void)[] = [() => this.terrain(), () => this.gate(), () => this.stairs(), () => this.terrace(), () => this.prayerWheel(), () => this.lungta(), () => this.pavilion(), () => this.caveMesh(), () => this.shrine(), () => this.vegetation(), () => this.info()];
    for (let i = 0; i < steps.length; i++) { if (signal.aborted) throw new Error('Đã huỷ tải'); steps[i]!(); progress(i + 1, steps.length); await new Promise((r) => setTimeout(r, 0)); }
  }
  /** Structural check run before the black screen lifts. */
  validate(): string | null { for (const p of [this.spawn, this.photoSpot, this.caveSpot]) if (this.groundAt(p.x, p.z, p.y + 1) === null) return `Điểm ${p.x},${p.z} không đi được`; return this.root.children.length > 10 ? null : 'Thiếu vật thể'; }
  private terrain(): void {
    const n = this.q.level === 'LOW' ? 110 : 170, S = (t: number): number => { const u = t * 2 - 1; return Math.sign(u) * (Math.abs(u) * 70 + Math.pow(Math.abs(u), 3) * 230); }, zc = -40;
    const f = (i: number, j: number): [number, number] => [S(i / n), zc - S(j / n)];
    const g = gridGeometry(n, n, (i, j) => { const [x, z] = f(i, j), e = 0.8, h = relief(x, z), nn = new THREE.Vector3((relief(x - e, z) - relief(x + e, z)) / (2 * e), 1, (relief(x, z - e) - relief(x, z + e)) / (2 * e)).normalize(), d = walkway(x, z); return { p: [x, h - (z < STAIR.z0 + 1 && z > -39 && d <= 0.4 ? 0.35 : 0.06), z], n: [nn.x, nn.y, nn.z], k: (1 - smooth(0, 2.5, d)) * (z < -38 || z > 40 ? 1 : 0.4) }; },
      (i, j) => { const [x, z] = f(i, j), [x2, z2] = f(i + 1, j + 1), mx = (x + x2) / 2, mz = (z + z2) / 2; if (mz > CAVE_Z + 9 || mz < CAVE_Z - CAVE_L) return true; const c = cave(clamp((CAVE_Z - mz) / CAVE_L, 0, 1)); const hs = [relief(x, z), relief(x2, z), relief(x, z2), relief(x2, z2)]; return !(Math.abs(mx - c.cx) < c.w + 1 && Math.min(...hs) < TERR_Y + c.h + 1.5 && Math.max(...hs) > TERR_Y + 0.4); });
    this.root.add(mesh(g, this.terr, false));
    const lot = mesh(new THREE.PlaneGeometry(40, 22).rotateX(-Math.PI / 2), std(TEX.asphalt(), { repeat: [10, 6] }), false); lot.position.set(0, 0.02, 57); this.root.add(lot);
  }
  private slabMat(t: ReturnType<typeof TEX.brick>, rx: number, ry: number): THREE.MeshStandardMaterial { return std(t, { repeat: [rx, ry] }); }
  // Photo 1 – four-pillar gate with gilded tiered spires, dragons and cream side walls.
  private gate(): void {
    const z = 44, w = new Builder(), gold = new Builder(), iron = new Builder(), gc = '#d39a28';
    const pillar = (x: number, h: number, s: number): void => { w.box(s + 0.24, 0.5, s + 0.24, x, 0.25, z, '#d9cdbb'); w.box(s, h, s, x, h / 2, z, '#f1ede4'); for (const e of [-1, 1]) { w.box(0.05, h - 1.1, 0.02, x + e * (s / 2 - 0.09), h / 2 + 0.1, z + s / 2 + 0.012, '#a5443a'); w.box(0.05, h - 1.1, 0.02, x + e * (s / 2 - 0.09), h / 2 + 0.1, z - s / 2 - 0.012, '#a5443a'); } w.box(s + 0.2, 0.16, s + 0.2, x, h + 0.06, z, '#e6dfd0'); for (let k = 0; k < 9; k++) for (const e of [-1, 1]) gold.cyl(s * 0.2, s * 0.2, 0.03, x, 0.95 + ((h - 1.5) * k) / 8, z + e * (s / 2 + 0.012), gc, 18, Math.PI / 2);
      let y = h + 0.14; for (let k = 0; k < 7; k++) { const r0 = (s * 0.66) * Math.pow(1 - k / 8, 1.15), hh = 0.2 * (s / 0.8); gold.cyl(r0 * 0.86, r0, hh * 0.62, x, y + hh * 0.31, z, gc, 20); gold.cyl(r0 * 0.7, r0 * 0.84, hh * 0.38, x, y + hh * 0.81, z, '#b57f1d', 20); y += hh; } gold.cyl(0.015, s * 0.12, s * 0.95, x, y + s * 0.47, z, gc, 12); gold.sph(0.045, x, y + s * 0.95, z, gc); };
    pillar(-2.9, 5.2, 0.85); pillar(2.9, 5.2, 0.85); pillar(-5, 3.9, 0.72); pillar(5, 3.9, 0.72);
    w.box(5.0, 1.15, 0.55, 0, 4.5, z, '#f1ede4'); for (const s of [-1, 1]) { w.box(1.35, 0.75, 0.45, s * 3.98, 3.35, z, '#f1ede4'); w.box(7, 1.7, 0.5, s * 8.9, 0.85, z, '#f3efe6'); w.box(7.2, 0.14, 0.7, s * 8.9, 1.77, z, '#dcd2bf'); w.box(1.5, 0.8, 0.06, s * 7.2, 0.9, z + 0.27, '#e7d7ae'); this.solids.push({ x: s * 2.9, z, r: 0.6 }, { x: s * 5, z, r: 0.55 }); for (let k = 0; k < 6; k++) this.solids.push({ x: s * (6 + k * 1.2), z, r: 0.75 });
      // Dragon: coiled swept body on a cloud base, simplified from the photo
      const pts: THREE.Vector3[] = []; for (let k = 0; k <= 26; k++) { const t = k / 26; pts.push(new THREE.Vector3(s * (6.9 + t * 3.7), 2.25 + Math.sin(t * 9.5) * 0.36 * (1 - t * 0.4) + (1 - t) * 0.45, z + Math.cos(t * 9.5) * 0.16)); }
      const body = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.2, 10), bp = body.attributes.position!, bu = body.attributes.uv!, cv = new THREE.CatmullRomCurve3(pts), c = new THREE.Vector3(), v = new THREE.Vector3(); for (let i = 0; i < bp.count; i++) { const t = bu.getX(i); cv.getPointAt(t, c); v.fromBufferAttribute(bp, i).sub(c).multiplyScalar(1.05 - t * 0.85 + 0.06 * Math.sin(t * 160)).add(c); bp.setXYZ(i, v.x, v.y, v.z); } body.computeVertexNormals(); gold.add(body, gc);
      for (let k = 0; k < 22; k++) { cv.getPointAt(0.03 + k / 24, c); gold.add(new THREE.ConeGeometry(0.05, 0.2, 5), '#b57f1d', at(c.x, c.y + 0.26 * (1.05 - k / 28), c.z, 0, 0, s * -0.4)); }
      const hx = s * 6.62; gold.sph(0.27, hx, 2.98, z, gc, 1.15, 0.95, 0.9); gold.box(0.34, 0.12, 0.24, hx - s * 0.3, 2.99, z, gc, 0, 0, s * 0.15); gold.box(0.28, 0.08, 0.2, hx - s * 0.26, 2.8, z, '#b57f1d', 0, 0, s * -0.25); for (const e of [-1, 1]) { gold.add(new THREE.ConeGeometry(0.045, 0.5, 7), '#c98f22', at(hx + s * 0.18, 3.28, z + e * 0.13, 0, 0, s * -0.7)); gold.sph(0.05, hx - s * 0.14, 3.1, z + e * 0.19, '#1a1512'); for (let k = 0; k < 5; k++) gold.add(new THREE.ConeGeometry(0.05, 0.42, 5), '#dfae45', at(hx + s * 0.22, 2.75 + k * 0.1, z + e * 0.18, e * 0.5, 0, s * (-1.5 + k * 0.12))); }
      for (let k = 0; k < 16; k++) w.sph(0.24, s * (6.7 + k * 0.25), 1.95 + (k % 2) * 0.08, z + ((k % 3) - 1) * 0.13, k % 3 ? '#dbe7ee' : '#9fc0d6', 1, 0.6, 0.9, 10);
      // Iron gates: main leaves stand open
      const leaf = (x0: number, width: number, h: number, ry: number): void => { const m = at(x0, 0, z, 0, ry, 0); for (let k = 0; k <= 9; k++) iron.add(new THREE.CylinderGeometry(0.018, 0.018, h, 6), '#6f7d82', m.clone().multiply(at((k * width) / 9, h / 2 + 0.08, 0))); for (const y of [0.15, h * 0.42, h * 0.6, h]) iron.add(new THREE.BoxGeometry(width, 0.05, 0.04), '#6f7d82', m.clone().multiply(at(width / 2, y + 0.05, 0))); iron.add(new THREE.BoxGeometry(width, h * 0.4, 0.015), '#7b898e', m.clone().multiply(at(width / 2, h * 0.21 + 0.1, 0))); };
      leaf(s * 2.45, 2.35, 3.2, s > 0 ? Math.PI / 2 : Math.PI / 2); leaf(s > 0 ? 3.35 : -4.6, 1.25, 2.6, 0); }
    const text = mesh(new THREE.PlaneGeometry(4.9, 1.05), new THREE.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(1024, 220, (g) => { g.fillStyle = '#f1ede4'; g.fillRect(0, 0, 1024, 220); g.strokeStyle = '#a5443a'; g.lineWidth = 5; g.strokeRect(12, 12, 1000, 196); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#b98724'; g.font = 'bold 34px "Segoe UI", Arial'; g.fillText('GIÁO HỘI PHẬT GIÁO VIỆT NAM', 512, 48); g.font = 'bold 82px "Segoe UI", Arial'; g.fillText('CHÙA THẠCH LONG', 512, 122); }) }), false); text.position.set(0, 4.5, z + 0.285); this.root.add(text);
    this.root.add(mesh(w.geometry(), std(TEX.plaster(), { vertexColors: true, normal: 0.3 })), mesh(gold.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.65, roughness: 0.34 })), mesh(iron.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.5 })));
    const walk = mesh(new THREE.PlaneGeometry(6, 20).rotateX(-Math.PI / 2), this.slabMat(TEX.brick(), 3, 10), false); walk.position.set(0, 0.03, 34); this.root.add(walk);
  }
  // Photo 2 – long terracotta stairway with white-edged planters.
  private stairs(): void {
    const n = 60, dz = (STAIR.z0 - STAIR.z1) / n, dy = -TERR_Y / n, ms: THREE.Matrix4[] = [], b = new Builder(), cyp: THREE.Matrix4[] = [], bush: THREE.Matrix4[] = [], r = rng(5);
    for (let i = 0; i < n; i++) ms.push(at(0, -dy * (i + 1) - 0.13 + dy / 2, STAIR.z0 - dz * (i + 0.5)));
    this.root.add(instanced(new THREE.BoxGeometry(STAIR.w * 2, 0.4, dz + 0.02), this.slabMat(TEX.brick(), 3, 0.35), ms));
    for (let k = 0; k < 11; k++) { const z = STAIR.z0 - 1.2 - k * 2.72, y = flat(0, z); for (const s of [-1, 1]) { const x = s * (STAIR.w + 1.25); b.box(2.3, 0.75, 0.16, x, y + 0.12, z - 1.2, '#efece5'); b.box(0.16, 0.9, 2.6, s * (STAIR.w + 0.1), y + 0.08, z, '#efece5'); b.box(0.16, 0.9, 2.6, s * (STAIR.w + 2.4), y + 0.08, z, '#efece5'); b.box(2.2, 0.5, 2.4, x, y - 0.03, z, '#5d4630'); (r() < 0.8 ? cyp : bush).push(at(x + (r() - 0.5) * 0.6, y + 0.2, z + (r() - 0.5) * 0.6, 0, r() * 6, 0, 0.7 + r() * 0.6)); if (r() < 0.6) bush.push(at(x - 0.5, y + 0.15, z + 0.7, 0, r() * 6, 0, 0.45)); } }
    this.root.add(mesh(b.geometry(), std(TEX.plaster(), { vertexColors: true, normal: 0.4 }))); plant('cypress', cyp, this.root); plant('bush', bush, this.root);
  }
  // Photos 2–4 – glazed blue-grey terrace, white balustrade with gilded lotus knobs.
  private terrace(): void {
    const z0 = -6, z1 = -38, W = 34, fl = mesh(new THREE.BoxGeometry(W, 0.5, z0 - z1), this.slabMat(TEX.slate(), 9, 9)); fl.position.set(0, TERR_Y - 0.24, (z0 + z1) / 2); this.root.add(fl);
    const post = new Builder().box(0.26, 1.05, 0.26, 0, 0.52, 0, '#f4f2ec').box(0.34, 0.08, 0.34, 0, 1.08, 0, '#e9e5da').geometry(), knob = new Builder().sph(0.12, 0, 1.24, 0, '#e2a92e', 1, 0.95, 1).add(new THREE.ConeGeometry(0.06, 0.13, 10), '#e2a92e', at(0, 1.37, 0)).geometry(), panel = new Builder().box(1.74, 0.12, 0.16, 0, 0.95, 0, '#f4f2ec').box(1.74, 0.14, 0.18, 0, 0.1, 0, '#e9e5da').box(1.74, 0.38, 0.07, 0, 0.36, 0, '#f4f2ec').box(0.12, 0.26, 0.1, -0.45, 0.72, 0, '#f4f2ec').box(0.12, 0.26, 0.1, 0.45, 0.72, 0, '#f4f2ec').box(1.1, 0.2, 0.02, 0, 0.36, 0.045, '#d8d3c6').geometry();
    const P: THREE.Matrix4[] = [], N: THREE.Matrix4[] = [], run = (x0: number, za: number, x1: number, zb: number): void => { const l = Math.hypot(x1 - x0, zb - za), k = Math.round(l / 2), ry = Math.atan2(-(zb - za), x1 - x0); for (let i = 0; i <= k; i++) { P.push(at(x0 + ((x1 - x0) * i) / k, TERR_Y, za + ((zb - za) * i) / k)); if (i < k) N.push(at(x0 + ((x1 - x0) * (i + 0.5)) / k, TERR_Y, za + ((zb - za) * (i + 0.5)) / k, 0, ry)); } };
    run(-W / 2, z0, -3, z0); run(3, z0, W / 2, z0); run(-W / 2, z0, -W / 2, z1); run(W / 2, z0, W / 2, z1); run(-W / 2, z1, -3, z1); run(3, z1, W / 2, z1);
    this.root.add(instanced(post, std(TEX.plaster(), { vertexColors: true, normal: 0.2 }), P), instanced(panel, std(TEX.plaster(), { vertexColors: true, normal: 0.2 }), N), instanced(knob, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 }), P));
  }
  // Photos 3–4 – prayer wheel; diameter 5.8 m and height 12.5 m are the figures reported by the press.
  private prayerWheel(): void {
    const { r, h } = WHEEL, drumH = h - 4.6, y0 = 1.35, plinth = new Builder(), gold = new Builder(), gm = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.3 });
    plinth.cyl(r + 1.3, r + 1.45, 0.3, 0, 0.15, 0, '#6d7a86', 64).cyl(r + 0.25, r + 0.4, 0.85, 0, 0.7, 0, '#8f1a16', 64); for (let k = 0; k < 36; k++) { const a = (k / 36) * Math.PI * 2; gold.cyl(0.19, 0.19, 0.05, Math.cos(a) * (r + 0.36), 0.7, Math.sin(a) * (r + 0.36), '#c08a26', 16, Math.PI / 2, -a + Math.PI / 2); }
    const tex = canvasTex(2048, 1024, (g) => { g.fillStyle = '#a3130f'; g.fillRect(0, 0, 2048, 1024); const rows = 8, R = rng(3); for (let k = 0; k < rows; k++) { const y = (k * 1024) / rows; g.fillStyle = '#c8922b'; g.fillRect(0, y, 2048, 9); g.fillRect(0, y + 14, 2048, 3); for (let x = 0; x < 2048; x += 128) { g.save(); g.translate(x + 64, y + 72); g.strokeStyle = '#dfab3f'; g.lineWidth = 6; if ((x / 128) % 2 === k % 2) { for (let q = 0; q < 8; q++) { g.rotate(Math.PI / 4); g.beginPath(); g.ellipse(0, -24, 8, 16, 0, 0, 7); g.stroke(); } g.beginPath(); g.arc(0, 0, 9, 0, 7); g.stroke(); } else { g.beginPath(); for (let q = -3; q <= 3; q++) { const h2 = 16 + R() * 18; g.moveTo(q * 16, -h2); g.lineTo(q * 16, h2); g.moveTo(q * 16 - 7, -h2 + 4); g.quadraticCurveTo(q * 16 + 8, -h2 + 10, q * 16 + 7, -h2 + 26); } g.stroke(); } g.restore(); } } });
    tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(2, 1); const drum = mesh(new THREE.CylinderGeometry(r - 0.12, r - 0.12, drumH, 72, 1), new THREE.MeshPhysicalMaterial({ map: tex, bumpMap: tex, bumpScale: 1.5, roughness: 0.36, metalness: 0.25, clearcoat: 0.5 })); drum.position.y = y0 + drumH / 2; this.wheel.add(drum);
    const wg = new Builder(); for (let k = 0; k <= 8; k++) wg.add(new THREE.TorusGeometry(r - 0.08, k === 0 ? 0.13 : 0.055, 8, 72), '#cf9730', at(0, y0 + (drumH * k) / 8, 0, Math.PI / 2)); for (let k = 0; k < 48; k++) { const a = (k / 48) * Math.PI * 2; wg.sph(0.19, Math.cos(a) * (r + 0.02), y0 - 0.12, Math.sin(a) * (r + 0.02), '#dba535', 1, 1.25, 1, 8); }
    const yt = y0 + drumH, red = new Builder(); red.cyl(r + 0.35, r + 0.18, 0.55, 0, yt + 0.32, 0, '#8f1612', 72); wg.add(new THREE.TorusGeometry(r + 0.33, 0.07, 8, 72), '#cf9730', at(0, yt + 0.6, 0, Math.PI / 2)); red.cyl(0.62, r + 0.2, 0.95, 0, yt + 1.08, 0, '#a01a15', 72);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); wg.add(new THREE.CapsuleGeometry(0.1, 0.4, 5, 10), '#cf9730', at(x * (r + 0.55), yt + 0.45, z * (r + 0.55), 0, -a, -1.2)); wg.sph(0.13, x * (r + 0.82), yt + 0.58, z * (r + 0.82), '#dba535', 1.3, 1, 1, 10); }
    let y = yt + 1.5; const top = WHEEL.h; for (const [r0, r1, hh] of [[0.72, 0.8, 0.16], [0.5, 0.62, 0.22], [0.62, 0.42, 0.3], [0.3, 0.5, 0.2]] as const) { wg.cyl(r0, r1, hh, 0, y + hh / 2, 0, '#cf9730', 28); y += hh; } for (let k = 0; k < 7; k++) { wg.cyl(0.25 - k * 0.027, 0.29 - k * 0.027, 0.1, 0, y + 0.06, 0, '#dba535', 22); y += 0.125; } wg.cyl(0.012, 0.07, Math.max(0.2, top - y), 0, (y + top) / 2, 0, '#dba535', 10); wg.sph(0.09, 0, y + 0.1, 0, '#dba535');
    this.wheel.add(mesh(wg.geometry(), gm), mesh(red.geometry(), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.6 })));
    const g = new THREE.Group(); g.position.set(WHEEL.x, TERR_Y, WHEEL.z); g.add(mesh(plinth.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })), mesh(gold.geometry(), gm), this.wheel); this.root.add(g); this.solids.push({ x: WHEEL.x, z: WHEEL.z, r: r + 1.3 });
  }
  // Photos 2–4 – Lungta flag cone: dense strings of coloured flags from the mast down to a ring.
  private lungta(): void {
    const { r, h, x, z } = CONE, g = new THREE.Group(); g.position.set(x, TERR_Y, z); const strands = this.q.level === 'LOW' ? 110 : 190, rows = 46, P: number[] = [], U: number[] = [], C: number[] = [], N: number[] = [], R = rng(9), pal = ['#e8b50f', '#cf2a1e', '#f0ede4', '#2f62b4', '#ee7f1a', '#e8b50f', '#cf2a1e', '#f0ede4', '#3b78c9', '#ee7f1a'].map((c) => new THREE.Color(c));
    const prof = (t: number): [number, number] => { const e = Math.pow(t, 0.93); return [r * (0.012 + 0.988 * e) - Math.sin(t * Math.PI) * 0.9, h * (1 - t) + 0.5 * t]; };
    // Entrance faces the walkway (−x). Inside the gate window the strands stop above the doorway.
    const GA = Math.PI, GW = 1.8, GH = 3.4, TOP = 0.42, inGate = (a: number, q: number, pad = 0): boolean => Math.cos(a - GA) > 0 && Math.abs(Math.sin(a - GA)) * q < GW + pad;
    for (let s = 0; s < strands; s++) { const a = (s / strands) * Math.PI * 2, da = (Math.PI * 2) / strands; for (let k = 0; k < rows; k++) { const t = (k + 0.5) / rows, [q, y] = prof(t), [q2, y2] = prof((k + 1.25) / rows), wd = Math.min(0.46, q * da * 0.6 + 0.05); if (t < TOP || (q * da < 0.12 && s % 3) || (y2 < GH + 0.35 && inGate(a, q, 0.3))) continue; const band = t < 0.74 ? pal[Math.floor(t * 21) % pal.length]! : pal[(s * 7 + k * 3) % pal.length]!, c = band.clone().multiplyScalar(0.78 + R() * 0.3), ca = Math.cos(a), sa = Math.sin(a), tx = -sa, tz = ca, j = (R() - 0.5) * 0.12;
        const A = [ca * q + tx * wd, y + j, sa * q + tz * wd], B = [ca * q - tx * wd, y + j, sa * q - tz * wd], D = [ca * q2 + tx * wd, y2 + j, sa * q2 + tz * wd], E = [ca * q2 - tx * wd, y2 + j, sa * q2 - tz * wd];
        for (const [v, u] of [[A, [1, 1]], [D, [1, 0]], [B, [0, 1]], [B, [0, 1]], [D, [1, 0]], [E, [0, 0]]] as [number[], number[]][]) { P.push(...v); U.push(...u); C.push(c.r, c.g, c.b); N.push(ca * 0.75, 0.66, sa * 0.75); } } }
    const geo = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', P, 3], ['uv', U, 2], ['color', C, 3], ['normal', N, 3]] as [string, number[], number][]) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    g.add(mesh(geo, flagCloth(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }))));
    // Upper part: Vietnamese flags (red field, yellow five-pointed star) overlapping like scales, hung from their top edge.
    const flagTex = canvasTex(192, 128, (c) => { c.fillStyle = '#da251d'; c.fillRect(0, 0, 192, 128); c.fillStyle = '#ffde00'; c.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? 38.4 * 0.382 : 38.4, an = -Math.PI / 2 + (k * Math.PI) / 5; c.lineTo(96 + Math.cos(an) * rr, 64 + Math.sin(an) * rr); } c.closePath(); c.fill(); });
    const flagMat = flagCloth(new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.8 })), scale = new THREE.PlaneGeometry(0.9, 0.6, 3, 2).translate(0, -0.3, 0), ms: THREE.Matrix4[] = [];
    const n = this.q.level === 'LOW' ? 15 : 22, T = new THREE.Vector3(), Up = new THREE.Vector3(), Nn = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const t = 0.035 + (i / (n - 1)) * (TOP + 0.03 - 0.035), [q, y] = prof(t), [q0, y0] = prof(t - 0.01), cnt = Math.max(4, Math.floor((Math.PI * 2 * q) / 0.66));
      for (let k = 0; k < cnt; k++) { const a = ((k + (i % 2) * 0.5) / cnt) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); T.set(-sa, 0, ca); Up.set(ca * (q0 - q), y0 - y, sa * (q0 - q)).normalize(); Nn.crossVectors(T, Up); if (Nn.x * ca + Nn.z * sa < 0) { T.negate(); Nn.negate(); }
        const m = new THREE.Matrix4().makeBasis(T, Up, Nn); m.scale(new THREE.Vector3(1, 1, 1).multiplyScalar(0.92 + R() * 0.16)); m.setPosition(ca * (q + 0.08), y + 0.03, sa * (q + 0.08)); ms.push(m); } }
    // Crown: a large flag on the mast and a ring of flags fanned out around the apex.
    const pole = new THREE.PlaneGeometry(1.2, 0.8, 4, 2).translate(0.6, -0.4, 0);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, tilt = 0.6, px = Math.cos(a) * Math.sin(tilt) * 3.4, py = h + 0.4 + Math.cos(tilt) * 3.4, pz = Math.sin(a) * Math.sin(tilt) * 3.4; ms.push(new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)), new THREE.Vector3(1.6, 1.6, 1))); }
    g.add(instanced(scale, flagMat, ms.slice(0, ms.length - 8)), instanced(pole, flagMat, ms.slice(-8)));
    const big = mesh(new THREE.PlaneGeometry(3.6, 2.4, 8, 4).translate(1.8, -1.2, 0), flagMat); big.position.set(0.1, h + 6.4, 0); g.add(big);
    const b = new Builder().cyl(0.09, 0.2, h + 6.5, 0, (h + 6.5) / 2, 0, '#b8bcbf', 14).sph(0.14, 0, h + 6.55, 0, '#d9a430');
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, tilt = 0.6, d = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)); b.add(new THREE.CylinderGeometry(0.03, 0.04, 3.5, 6), '#c9cdd0', new THREE.Matrix4().compose(d.clone().multiplyScalar(1.75).add(new THREE.Vector3(0, h + 0.4, 0)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(1, 1, 1))); }
    for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283; if (!inGate(a, r, 0.4)) b.cyl(0.05, 0.06, 1.0, Math.cos(a) * r, 0.4, Math.sin(a) * r, '#8d8272', 8); }
    const gap = Math.asin((GW + 0.4) / r); b.add(new THREE.TorusGeometry(r, 0.035, 6, 90, Math.PI * 2 - gap * 2).rotateX(Math.PI / 2).rotateY(-(GA + gap)), '#9ba0a3', at(0, 0.72, 0));
    g.add(mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 })));
    // Gate: red pillars with gold caps and a lintel, set into the skirt of strands.
    const gb = new Builder(), gx = -r + 0.6;
    for (const sz of [-1, 1]) { gb.box(0.5, 0.3, 0.5, gx, 0.15, sz * (GW + 0.25), '#cfc8b9').box(0.36, GH + 0.5, 0.36, gx, (GH + 0.5) / 2, sz * (GW + 0.25), '#b9322a').box(0.5, 0.16, 0.5, gx, GH + 0.58, sz * (GW + 0.25), '#d9a430').sph(0.14, gx, GH + 0.8, sz * (GW + 0.25), '#d9a430'); }
    gb.box(0.4, 0.32, GW * 2 + 1.0, gx, GH + 0.3, 0, '#8b2a1c').box(0.46, 0.08, GW * 2 + 1.2, gx, GH + 0.5, 0, '#d9a430');
    g.add(mesh(gb.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })));
    const plaque = sign(['THÁP CỜ LUNGTA'], 2.6, 0.42, '#8b2a1c', '#f6d28a', 0); plaque.position.set(gx - 0.22, GH - 0.25, 0); plaque.rotation.y = -Math.PI / 2; g.add(plaque);
    this.root.add(g);
    // Walls of the skirt: rings of solids everywhere except the doorway, so the inside is reachable only through the gate.
    for (const rr of [r - 0.1, r - 0.8, r - 1.5]) { const step = 1.1 / rr; for (let a = 0; a < Math.PI * 2; a += step) if (!inGate(a, rr, 0.1)) this.solids.push({ x: x + Math.cos(a) * rr, z: z + Math.sin(a) * rr, r: 0.65 }); }
    this.solids.push({ x, z, r: 0.45 });
  }
  // Photo 2 – small yellow-tiled two-tier pavilion left of the terrace.
  private pavilion(): void {
    const g = new THREE.Group(), b = new Builder(), roofM = std(TEX.roof(), { color: '#d99a1f', repeat: [2, 2], side: THREE.DoubleSide }), roof = (w: number, y: number, h: number): void => { const n = 14, geo = gridGeometry(n * 4, 6, (i, j) => { const side = Math.floor(i / n) % 4, u = (i % n) / n * 2 - 1, t = j / 6, e = lerp(w, w * 0.12, t), up = Math.pow(Math.abs(u), 3) * 0.45 * (1 - t), yy = y + h * Math.pow(t, 1.5) + up; const q: [number, number][] = [[u * e, e], [e, -u * e], [-u * e, -e], [-e, u * e]]; const [x, z] = i === n * 4 ? [-w * 1 * (e / w), e] : q[side]!; return { p: [x, yy, z], uv: [(i / n) * 2, t * 2] }; }); g.add(mesh(geo, roofM)); };
    b.box(4.6, 0.5, 4.6, 0, 0.25, 0, '#bdb6a8'); for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) { b.cyl(0.15, 0.17, 3, x, 2, z, '#8b2a1c', 16); b.cyl(0.22, 0.26, 0.2, x, 0.6, z, '#cfc8b9', 16); } b.box(3.6, 0.22, 3.6, 0, 3.5, 0, '#8b2a1c'); b.box(2, 0.9, 2, 0, 4.7, 0, '#8b2a1c'); roof(2.9, 3.6, 1.1); roof(1.8, 5.1, 1.5); b.sph(0.2, 0, 6.7, 0, '#d9a430'); b.box(1.0, 0.7, 0.6, 0, 0.85, 0, '#9c9486');
    g.add(mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))); g.position.set(-27, relief(-27, -28) + 0.05, -28); this.root.add(g); this.solids.push({ x: -27, z: -28, r: 3 });
  }
  // Cave: lofted natural tunnel. Exact dimensions UNKNOWN; the mouth follows the "open dragon jaw" described by several sources.
  private caveMesh(): void {
    const na = 72, nz = this.q.level === 'LOW' ? 46 : 80, disp = (a: number, z: number): number => (fbm(a * 3.4 + 20, z * 0.16, 5) - 0.5) * 2.6 + Math.pow(ridged(a * 2.2, z * 0.11, 3), 3) * 1.5, F = TERR_Y;
    const pt = (i: number, j: number): [number, number, number] => { const t = j / nz, c = cave(t), a = (i / na) * Math.PI, z = CAVE_Z + 3 - t * (CAVE_L + 3), d = disp(i / na, z) * smooth(0, 0.08, Math.min(i, na - i) / na + 0.02), k = t > 0.94 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.94) / 0.06, 2))) : 1; const ca = Math.cos(a), sa = Math.sin(a); return [c.cx + ca * (c.w - d * 0.7) * Math.max(0.03, k), F + c.y * 0.5 - 0.6 + Math.pow(sa, 0.72) * (c.h - d) * Math.max(0.03, k), z]; };
    const rock = terrainMaterial(1.1); rock.side = THREE.DoubleSide; const inside = gridGeometry(na, nz, (i, j) => ({ p: pt(na - i, j), uv: [i / na, j / nz] })); this.root.add(mesh(inside, rock, false));
    const floor = gridGeometry(24, 48, (i, j) => { const t = j / 48, c = cave(t); return { p: [c.cx + (i / 12 - 1) * (c.w + 0.6), F + c.y + (fbm(i * 0.4, j * 0.4, 3) - 0.5) * 0.07, CAVE_Z + 4 - t * (CAVE_L + 4)], uv: [i / 5, j / 5], k: 1 }; }); this.root.add(mesh(floor, std(TEX.slate(), { color: '#b9ad9c', repeat: [1.2, 1.2] }), false));
    // Cliff face around the mouth
    const n2 = 70, face = gridGeometry(n2, 26, (i, j) => { const a = (i / n2) * Math.PI, q = j / 26, c = cave(0), rr = 1 + q * 3.4, bx = Math.cos(a), by = Math.pow(Math.sin(a), 0.72), f = (fbm(i * 0.17 + 3, j * 0.21, 5) - 0.5) * 3.2 + Math.pow(ridged(i * 0.09, j * 0.12, 3), 3) * 2; return { p: [c.cx + bx * (c.w * rr) + bx * f * q, F - 0.6 + by * c.h * (1 + q * 2.6) + f * q * 0.7, CAVE_Z + 3 + Math.sin(q * 3.1) * 2.6 + f * smooth(0, 0.2, q) - q * 9] }; }); this.root.add(mesh(face, rock));
    const fangs: THREE.Matrix4[] = [], r = rng(21), spike = new THREE.ConeGeometry(0.42, 2.4, 9, 6), sp = spike.attributes.position!; for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), k = 1 + (noise(y * 3 + 9, Math.atan2(sp.getZ(i), sp.getX(i)) * 1.4) - 0.5) * 0.6; sp.setXYZ(i, sp.getX(i) * k, y, sp.getZ(i) * k); } spike.computeVertexNormals(); spike.rotateX(Math.PI); spike.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(sp.count), 1));
    for (let k = 0; k < 17; k++) { const a = 0.32 + (k / 16) * 2.5, c = cave(0); fangs.push(at(c.cx + Math.cos(a) * c.w * 0.92, F - 0.6 + Math.pow(Math.sin(a), 0.72) * c.h - 0.5, CAVE_Z + 3.3 - r() * 1.4, 0, r() * 6, (r() - 0.5) * 0.2, 0.55 + r() * 0.75)); }
    for (let k = 0; k < 90; k++) { const j = 6 + Math.floor(r() * (nz - 14)), i = Math.floor(na * (0.22 + r() * 0.56)), p = pt(i, j); fangs.push(at(p[0], p[1] - 0.3, p[2], 0, r() * 6, 0, 0.25 + r() * r() * 1.1)); }
    const im = instanced(spike, rock, fangs); this.root.add(im);
  }
  // Worship area kept plain and respectful: altar, incense urn, candles. No statues are invented (layout UNKNOWN).
  private shrine(): void {
    const g = new THREE.Group(), b = new Builder(), gold = new Builder(), t = 0.66, c = cave(t), y = TERR_Y + c.y, z = CAVE_Z - CAVE_L * t; g.position.set(c.cx, y, z);
    for (let k = 0; k < 7; k++) { const tt = 0.49 + k * 0.02, zz = CAVE_Z + 4 - tt * (CAVE_L + 4), q = cave(tt); const s = mesh(new THREE.BoxGeometry(7, 0.34, 0.95), this.slabMat(TEX.slate(), 3, 0.5)); s.position.set(q.cx, TERR_Y + (2.1 * (k + 1)) / 7 - 0.17, zz); this.root.add(s); }
    b.box(5.2, 1.05, 1.3, 0, 0.55, -3.4, '#6e1f16').box(5.5, 0.1, 1.5, 0, 1.12, -3.4, '#8b2a1c').box(3.6, 0.6, 0.9, 0, 1.45, -4.1, '#6e1f16').box(3.8, 0.08, 1.05, 0, 1.78, -4.1, '#8b2a1c'); for (const s of [-1, 1]) { gold.cyl(0.05, 0.09, 0.55, s * 1.6, 1.45, -3.2, '#cf9730', 14); gold.cyl(0.13, 0.07, 0.36, s * 2.2, 1.36, -3.3, '#cf9730', 16); for (let k = 0; k < 7; k++) b.sph(0.07, s * 2.2 + Math.cos(k) * 0.12, 1.66 + (k % 3) * 0.07, -3.3 + Math.sin(k) * 0.12, k % 2 ? '#e8c53a' : '#e06a8a', 1, 1, 1, 8); b.cyl(0.16, 0.24, 0.1, s * 0.9, 1.22, -3.2, '#d9c9a4', 16); for (let k = 0; k < 6; k++) b.sph(0.075, s * 0.9 + Math.cos(k * 1.2) * 0.1, 1.32 + Math.floor(k / 3) * 0.1, -3.2 + Math.sin(k * 1.2) * 0.1, k % 2 ? '#d9781f' : '#8fae3a', 1, 1, 1, 8); }
    gold.cyl(0.42, 0.28, 0.5, 0, 0.75, -1.2, '#a8782a', 28).cyl(0.46, 0.46, 0.07, 0, 1.02, -1.2, '#cf9730', 28); for (let k = 0; k < 3; k++) gold.cyl(0.05, 0.07, 0.5, Math.cos(k * 2.1) * 0.25, 0.25, -1.2 + Math.sin(k * 2.1) * 0.25, '#a8782a', 8); for (let k = 0; k < 9; k++) b.cyl(0.006, 0.006, 0.42, Math.cos(k * 2.4) * 0.17, 1.25, -1.2 + Math.sin(k * 2.4) * 0.17, '#a63a24', 5);
    g.add(mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })), mesh(gold.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.75 }))); this.root.add(g); this.solids.push({ x: c.cx, z: z - 1.2, r: 0.7 }, ...[-2, -1, 0, 1, 2].map((k) => ({ x: c.cx + k * 1.2, z: z - 3.6, r: 1.0 })));
    const lampM = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffb45c', emissiveIntensity: 3.5 }), lamp = (x: number, yy: number, zz: number, i: number, d: number): void => { const l = new THREE.PointLight('#ffb468', i, d, 1.7); l.position.set(x, yy, zz); l.userData.base = i; this.root.add(l); this.candles.push(l); const m = mesh(new THREE.SphereGeometry(0.11, 12, 10), lampM, false); m.position.copy(l.position); this.root.add(m); };
    lamp(c.cx - 1.6, y + 2.1, z - 3, 22, 15); lamp(c.cx + 1.6, y + 2.1, z - 3, 22, 15); lamp(cave(0.3).cx - 7.2, TERR_Y + 3, CAVE_Z - CAVE_L * 0.3, 16, 16); lamp(cave(0.42).cx + 7.6, TERR_Y + 3.2, CAVE_Z - CAVE_L * 0.42, 16, 16);
  }
  private vegetation(): void {
    const r = rng(77), v: Record<Species, THREE.Matrix4[]> = { broad: [], tall: [], areca: [], banana: [], bamboo: [], bush: [], cypress: [], far: [], grass: [] }, den = this.q.foliage;
    for (let i = 0; i < 520 * den; i++) { const x = (r() - 0.5) * 170, z = 80 - r() * 200, d = walkway(x, z), cl = noise(x / 19, z / 19); if (d < 5 || (Math.abs(x) < 22 && z < STAIR.z1 && z > -115 && r() < 0.85) || Math.hypot(x + 27, z + 28) < 6 || (z < CAVE_Z + 14 && Math.abs(x) < 22)) continue; const s: Species = cl > 0.63 ? 'bamboo' : cl < 0.3 ? 'tall' : r() < 0.4 ? 'bush' : r() < 0.12 ? 'banana' : 'broad'; v[s].push(at(x, relief(x, z) - 0.25, z, 0, r() * 6.28, 0, 0.7 + r() * 0.65)); }
    for (let i = 0; i < 11000 * den; i++) { const x = (r() - 0.5) * 520, z = 200 - r() * 480; if (Math.abs(x) < 82 && z > -122) continue; const e = 4, sl = Math.abs(relief(x + e, z) - relief(x - e, z)) / (2 * e); if (sl > 1.4 + r() * 0.6) continue; v.far.push(at(x, relief(x, z) - 0.7, z, 0, r() * 6.28, 0, 0.7 + r() * 0.8)); }
    for (let i = 0; i < 9000 * den; i++) { const x = (r() - 0.5) * 80, z = 70 - r() * 180; if (walkway(x, z) < 0.6) continue; v.grass.push(at(x, relief(x, z) - 0.05, z, 0, r() * 6.28, 0, 0.6 + r() * 0.9)); }
    for (const s of Object.keys(v) as Species[]) plant(s, v[s], this.root);
  }
  private info(): void {
    const add = (id: string, x: number, z: number, y: number, ry: number, title: string, text: string): void => { const s = sign([title], 1.5, 0.75, '#5b2a1c', '#f6e6c3', 1.05); s.position.set(x, y, z); s.rotation.y = ry; this.root.add(s); this.infos.push({ id, pos: new THREE.Vector3(x, y, z), label: title, text }); this.solids.push({ x, z, r: 0.5 }); };
    add('intro', 4.4, 31, 0, -0.3, 'CHÙA THẠCH LONG', 'Chùa Thạch Long (Chùa Cao Kỳ, Chùa Hang) ở xã Tân Kỳ, tỉnh Thái Nguyên – trước đây là xã Cao Kỳ, huyện Chợ Mới, tỉnh Bắc Kạn; cách Quốc lộ 3 khoảng 400 m. Di tích lịch sử – văn hoá cấp tỉnh năm 2011.');
    add('wheel', 5.6, -16, TERR_Y, -0.4, 'KINH LUÂN', 'Kinh luân được báo chí ghi nhận cao khoảng 12,5 m, đường kính 5,8 m, nặng khoảng 40 tấn.');
    add('lungta', -13.2, -56, TERR_Y, 0.9, 'THÁP CỜ LUNGTA', 'Tháp cờ Lungta nhiều màu; theo thông tin nhà chùa, tổng chiều dài các dây cờ hơn 8 km. Trong bản game có cổng để đi vào dưới tháp, phần trên phủ cờ Tổ quốc (thiết kế của game, không phải hiện trạng đã khảo sát).');
    add('cave', 6.2, -109, TERR_Y, -0.5, 'HANG THẠCH LONG', '"Thạch Long" nghĩa là rồng đá: cửa hang được mô tả giống miệng rồng đang mở. Chùa có hai khu Chùa Thượng và Chùa Mẫu. Bố cục trong hang của bản game là phỏng dựng, chưa đo đạc thực địa.');
    const s = sign(['KHU VỰC DỰNG CHO GAME', 'Không phải bãi xe thực tế'], 3.2, 1.2); s.position.set(13, 0, 48.5); this.root.add(s);
  }
  turnWheel(): void { this.spinV = Math.min(1.1, this.spinV + 0.45); }
  get wheelPos(): THREE.Vector3 { return new THREE.Vector3(WHEEL.x, TERR_Y, WHEEL.z); }
  /** 0 outdoors … 1 deep inside the cave; drives exposure, fog and reverb. */
  indoor(p: THREE.Vector3): number { return p.y < TERR_Y + 12 ? smooth(CAVE_Z + 2, CAVE_Z - 13, p.z) : 0; }
  update(dt: number): void { this.spinV = lerp(this.spinV, 0.12, 1 - Math.exp(-dt * 0.25)); this.wheel.rotation.y -= this.spinV * dt; this.candles.forEach((l, i) => { l.intensity = (l.userData.base as number) * (0.93 + 0.07 * Math.sin(wind.uTime.value * (7 + i) + i * 3)); }); }
  /** Walkable surface; null marks railings, solids and out-of-bounds. */
  groundAt(x: number, z: number, _y: number): number | null {
    for (const s of this.solids) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + 0.25) ** 2) return null;
    if (z > 67 || Math.abs(x) > 40) return null;
    if (z > 45) return Math.abs(x) < 19 ? 0 : null;
    if (z > STAIR.z0) return Math.abs(x) < (z > 43 ? 2.3 : 8) ? 0.03 : null;
    if (z > STAIR.z1) return Math.abs(x) < STAIR.w - 0.15 ? flat(x, z) + 0.05 : null;
    if (z > -38.3) { const rail = z > -6.4 || z < -37.6; return Math.abs(x) < (rail ? 2.7 : 16.6) ? TERR_Y + 0.02 : null; }
    if (Math.hypot(x - CONE.x, z - CONE.z) < CONE.r + 3) return TERR_Y; // flag tower pad; its skirt is walled by solids except at the gate
    if (z > CAVE_Z + 3) { const w = z < CAVE_Z + 14 ? 5.5 : 3.6; return Math.abs(x - pathX(z)) < w ? TERR_Y : null; }
    const t = (CAVE_Z - z + 4) / (CAVE_L + 4); if (t > 0.9) return null; const c = cave(t); return Math.abs(x - c.cx) < c.w - 2.3 ? TERR_Y + c.y : null;
  }
  dispose(): void { this.candles = []; disposeTree(this.root); }
}
void lib;

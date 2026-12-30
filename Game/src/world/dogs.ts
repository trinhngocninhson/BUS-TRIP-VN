import * as THREE from 'three';
import { Builder } from './geo.ts';
import { clamp, rng } from './noise.ts';
import { ground, HALF, heading, layby, pointAt, village } from './routePath.ts';

/** Village dogs along the road: large, clearly animated, built from simple parts (no skinning) so every limb can move.
 *  Coats follow common Vietnamese street dogs: yellow with a dark muzzle, white with black patches, fluffy cream, red long-hair,
 *  black-and-tan shepherd type, yellow lab type, scruffy black-brown terrier type. */
interface Coat { base: string; belly: string; head: string; muzzle: string; ear: string; patch?: string; ears: 'up' | 'flop'; fluffy: number; tail: 'curl' | 'plume' | 'straight'; size: number; saddle?: string }
const COATS: Coat[] = [
  { base: '#c98a45', belly: '#efe2c6', head: '#c98a45', muzzle: '#3a2a20', ear: '#b8762f', ears: 'flop', fluffy: 0, tail: 'curl', size: 1 },
  { base: '#f2f0ea', belly: '#f6f4ef', head: '#1b1a1a', muzzle: '#f2f0ea', ear: '#151414', patch: '#141313', ears: 'up', fluffy: 0, tail: 'straight', size: 0.95 },
  { base: '#f3ecdf', belly: '#fbf7ef', head: '#f3ecdf', muzzle: '#f6efe4', ear: '#e9c9a1', ears: 'up', fluffy: 1, tail: 'plume', size: 0.8 },
  { base: '#c4682a', belly: '#f4e6d0', head: '#c4682a', muzzle: '#e9cba4', ear: '#b65a20', ears: 'up', fluffy: 0.7, tail: 'plume', size: 0.85 },
  { base: '#a4672f', belly: '#c48a4c', head: '#9a5f2b', muzzle: '#1d1714', ear: '#2a201b', saddle: '#1f1a17', ears: 'up', fluffy: 0.2, tail: 'straight', size: 1.15 },
  { base: '#e0bf82', belly: '#efdcb3', head: '#e0bf82', muzzle: '#d6b175', ear: '#cfa766', ears: 'flop', fluffy: 0, tail: 'straight', size: 1.15 },
  { base: '#3a2c22', belly: '#7a5a3c', head: '#5b432f', muzzle: '#8a6a49', ear: '#2a1f18', ears: 'flop', fluffy: 0.9, tail: 'curl', size: 0.85 },
];
type State = 'wander' | 'sniff' | 'sit' | 'lie' | 'scratch' | 'play' | 'watch' | 'chase';
interface Leg { hip: THREE.Group; knee: THREE.Group; front: boolean; side: number }
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
const part = (b: Builder): THREE.Mesh => { const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = true; return m; };

class Dog {
  readonly root = new THREE.Group(); private body = new THREE.Group(); private head = new THREE.Group(); private tail = new THREE.Group(); private legs: Leg[] = [];
  s: number; d: number; yaw = 0; state: State = 'wander'; t = 0; private gait = 0; private speed = 0; private want = 0; private tgt = { s: 0, d: 0 }; private bark = 0; private wag = 4; private lookYaw = 0; private pose = { sit: 0, lie: 0, sniff: 0, scratch: 0 };
  friend: Dog | null = null; readonly home: number; readonly side: number; private readonly L: number; private readonly H: number; private r: () => number;
  constructor(seed: number, s: number, d: number, readonly coat: Coat) {
    this.r = rng(seed); this.s = this.home = s; this.d = d; this.side = Math.sign(d);
    // Proportions of a medium street dog (shoulder ~0.6 m at k = 1.25), scaled per coat
    const k = coat.size * 1.25, L = 0.62 * k, H = 0.44 * k, fl = 1 + coat.fluffy * 0.3; this.L = L; this.H = H;
    const Q = (rx: number, ry: number, rz: number): THREE.Quaternion => new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    const ell = (b: Builder, r: number, x: number, y: number, z: number, c: string, sx: number, sy: number, sz: number, rx = 0): Builder => b.add(new THREE.SphereGeometry(r, 16, 12), c, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), Q(rx, 0, 0), new THREE.Vector3(sx, sy, sz)));
    // Torso: deep chest, narrow waist, haunch; belly and chest lighter
    const tb = new Builder(); ell(tb, 0.1 * k, 0, 0.01 * k, -L * 0.27, coat.base, 1.05 * fl, 1.35 * fl, 1.75); ell(tb, 0.085 * k, 0, 0.015 * k, L * 0.25, coat.base, 1.05 * fl, 1.2 * fl, 1.6);
    tb.add(new THREE.CylinderGeometry(0.075 * k * fl, 0.085 * k * fl, L * 0.5, 14), coat.base, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.02 * k, 0), Q(Math.PI / 2, 0, 0), new THREE.Vector3(1.05, 1, 1.1)));
    ell(tb, 0.07 * k, 0, -0.07 * k, -L * 0.3, coat.belly, 1.1, 0.9, 1.4); ell(tb, 0.06 * k, 0, -0.05 * k, 0, coat.belly, 1.1, 0.7, 2.2);
    if (coat.patch) { ell(tb, 0.07 * k, 0.07 * k, 0.04 * k, L * 0.2, coat.patch, 0.45, 1, 1.2); ell(tb, 0.06 * k, -0.075 * k, 0.05 * k, -L * 0.22, coat.patch, 0.45, 1, 1.1); ell(tb, 0.055 * k, 0, 0.1 * k, L * 0.02, coat.patch, 1.2, 0.4, 1.4); }
    if (coat.saddle) ell(tb, 0.09 * k, 0, 0.055 * k, 0, coat.saddle, 1.12 * fl, 0.75, 3.2);
    if (coat.fluffy > 0.5) ell(tb, 0.11 * k, 0, 0.03 * k, -L * 0.42, coat.belly, 1.25, 1.25, 0.9); // ruff
    this.body.add(part(tb)); this.body.position.y = H; this.root.add(this.body);
    // Head: rounded skull with a clear, longer muzzle, black nose, eyes, ears, tongue
    const hb = new Builder(); ell(hb, 0.075 * k, 0, 0, 0, coat.head, 1.05 * Math.sqrt(fl), 1.0, 1.1); ell(hb, 0.042 * k, 0, -0.03 * k, -0.095 * k, coat.muzzle, 0.95, 0.82, 1.7); hb.sph(0.019 * k, 0, -0.012 * k, -0.165 * k, '#0f0d0c', 1.25, 0.9, 1);
    if (coat.patch) { ell(hb, 0.04 * k, 0, -0.02 * k, -0.07 * k, '#f4f2ee', 1.0, 0.9, 1.7); hb.box(0.026 * k, 0.09 * k, 0.02 * k, 0, 0.04 * k, -0.065 * k, '#f4f2ee', -0.5); }
    for (const x of [-1, 1]) { hb.sph(0.014 * k, x * 0.036 * k, 0.018 * k, -0.07 * k, '#120d0a').sph(0.005 * k, x * 0.04 * k, 0.022 * k, -0.082 * k, '#fff');
      if (coat.ears === 'up') hb.add(new THREE.ConeGeometry(0.036 * k, 0.1 * k, 4), coat.ear, new THREE.Matrix4().compose(new THREE.Vector3(x * 0.042 * k, 0.085 * k, 0.012 * k), Q(0.1, 0, -x * 0.28), new THREE.Vector3(1, 1, 0.45)));
      else ell(hb, 0.04 * k, x * 0.07 * k, -0.025 * k, 0.012 * k, coat.ear, 0.32, 1.35, 0.85, 0.1); }
    hb.box(0.03 * k, 0.005, 0.045 * k, 0, -0.062 * k, -0.125 * k, '#d9677a', 0.45);
    const neck = new Builder().add(new THREE.CylinderGeometry(0.05 * k * fl, 0.07 * k * fl, 0.2 * k, 12), coat.base, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.07 * k, -0.04 * k), Q(-0.65, 0, 0), new THREE.Vector3(1, 1, 1)));
    const hg = new THREE.Group(); hg.add(part(hb)); hg.position.set(0, 0.16 * k, -0.11 * k); this.head.add(part(neck), hg); this.head.position.set(0, 0.04 * k, -L * 0.42); this.body.add(this.head);
    // Tail
    const tl = new Builder(); if (coat.tail === 'curl') tl.add(new THREE.TorusGeometry(0.06 * k, 0.022 * k * (1 + coat.fluffy), 8, 14, Math.PI * 1.5), coat.base, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 0.065 * k, 0.03 * k));
    else if (coat.tail === 'plume') ell(tl, 0.06 * k, 0, 0.1 * k, 0.07 * k, coat.belly, 0.75, 1.7, 0.9, -0.4); else tl.add(new THREE.CylinderGeometry(0.01 * k, 0.026 * k, 0.3 * k, 8), coat.base, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.06 * k, 0.13 * k), Q(1.1, 0, 0), new THREE.Vector3(1, 1, 1)));
    this.tail.add(part(tl)); this.tail.position.set(0, 0.05 * k, L * 0.4); this.body.add(this.tail);
    // Legs: upper and lower segments with their own joints; slimmer lower legs and visible paws
    for (const front of [true, false]) for (const side of [-1, 1]) {
      const hip = new THREE.Group(), knee = new THREE.Group(), up = H * 0.5, lo = H * 0.52, paw = coat.patch || coat.fluffy > 0.5 || coat.muzzle === '#3a2a20' ? coat.belly : coat.base;
      hip.add(part(new Builder().add(new THREE.CylinderGeometry(0.03 * k * fl, 0.045 * k * fl, up, 10), front ? coat.base : coat.base, new THREE.Matrix4().makeTranslation(0, -up / 2 + 0.01, 0))));
      knee.add(part(new Builder().add(new THREE.CylinderGeometry(0.019 * k, 0.026 * k, lo, 8), coat.fluffy > 0.5 ? coat.belly : coat.base, new THREE.Matrix4().makeTranslation(0, -lo / 2, 0)).sph(0.026 * k, 0, -lo + 0.005, -0.016 * k, paw, 1.05, 0.6, 1.45)));
      knee.position.y = -up + 0.01; hip.add(knee); hip.position.set(side * 0.06 * k, -0.01 * k, front ? -L * 0.3 : L * 0.28); this.body.add(hip); this.legs.push({ hip, knee, front, side });
    }
    this.pick();
  }
  private pick(): void {
    const r = this.r(); this.t = 2 + this.r() * 6;
    if (this.friend && r < 0.22) { this.state = 'play'; this.t = 5 + this.r() * 4; this.friend.state = 'play'; this.friend.t = this.t; this.newTarget(9); return; }
    this.state = r < 0.5 ? 'wander' : r < 0.64 ? 'sniff' : r < 0.78 ? 'sit' : r < 0.88 ? 'scratch' : 'lie'; if (this.state === 'lie') this.t = 8 + this.r() * 8; if (this.state === 'scratch') this.t = 2.5; if (this.state === 'wander') this.newTarget(14);
  }
  private newTarget(range: number): void { this.tgt.s = this.home + (this.r() - 0.5) * 2 * range; this.tgt.d = this.side * (HALF + 2.4 + layby(this.tgt.s) * 5 * (this.side > 0 ? 1 : 0) + this.r() * 7); }
  private minD(s: number): number { return HALF + 1.6 + (this.side > 0 ? layby(s) * 5 : 0); }
  update(dt: number, bus: { s: number; v: number; d: number }, near: boolean, onBark: (d: number) => void): void {
    const db = bus.s - this.s; this.t -= dt;
    // The bus coming: stop, turn, bark; sometimes run alongside for a few seconds
    if (bus.v > 2 && db > -30 && db < 40 && this.state !== 'chase' && this.state !== 'watch') { this.state = this.r() < 0.4 ? 'chase' : 'watch'; this.t = this.state === 'chase' ? 4 + this.r() * 3 : 3.5; this.bark = 0.2; }
    if (this.t <= 0 && this.state !== 'play') this.pick(); else if (this.t <= 0) this.pick();
    let vs = 0, vd = 0; this.want = 0;
    const toward = (ts: number, td: number, sp: number, stop = 0.4): void => { const es = ts - this.s, ed = td - this.d, l = Math.hypot(es, ed); if (l > stop) { vs = (es / l) * sp; vd = (ed / l) * sp; this.want = sp; } };
    switch (this.state) {
      case 'wander': toward(this.tgt.s, this.tgt.d, 1.1); if (!this.want) { this.state = 'sniff'; this.t = 1.5 + this.r() * 2; } break;
      case 'play': { const f = this.friend; if (f && f.state === 'play' && this.r() < 0.5 * dt) this.newTarget(10); if (f && this.home > f.home - 1e-6 && f.state === 'play') toward(f.s + 0.9, f.d, 3.6, 0.9); else toward(this.tgt.s, this.tgt.d, 3.2, 0.6); if (!this.want && this.state === 'play') this.newTarget(10); break; }
      case 'chase': toward(bus.s + 4, this.side * (this.minD(bus.s) + 0.4), Math.min(6.5, Math.max(3, bus.v * 0.9)), 1); if (this.s - this.home > 45 || db > 60) { this.state = 'watch'; this.t = 2; } break;
      case 'watch': if (this.t > 0 && Math.abs(db) < 50 && (this.bark -= dt) < 0) { this.bark = 0.5 + this.r() * 0.6; if (near) onBark(Math.abs(db)); } break;
      default: break;
    }
    if (this.state === 'chase' && (this.bark -= dt) < 0) { this.bark = 0.45 + this.r() * 0.5; if (near) onBark(Math.abs(db)); }
    if (this.state !== 'chase' && this.state !== 'play' && Math.abs(this.s - this.home) > 30) { this.state = 'wander'; this.tgt.s = this.home; this.t = 8; }
    this.speed += (this.want - this.speed) * Math.min(1, dt * 4); const k = this.want > 0 ? this.speed / this.want : 0; vs *= k; vd *= k;
    this.s += vs * dt; this.d += vd * dt; const m = this.minD(this.s); if (Math.abs(this.d) < m) this.d = this.side * m; this.d = this.side * Math.min(Math.abs(this.d), 26);
    const moving = this.speed > 0.15; if (moving) { const y = heading(this.s) - Math.atan2(vd, vs); let a = y - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); this.yaw += a * Math.min(1, dt * 7); }
    else if (this.state === 'watch') { const y = heading(this.s) - Math.atan2(-this.d, db); let a = y - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); this.yaw += a * Math.min(1, dt * 4); }
    const p = pointAt(this.s, this.d); this.root.position.set(p.x, Math.max(ground(this.s, this.d), p.y - 0.16) + 0.0, p.z); this.root.rotation.y = this.yaw;
    if (near) this.animate(dt, moving);
  }
  private animate(dt: number, moving: boolean): void {
    const e = (cur: number, to: number, r = 5): number => cur + (to - cur) * Math.min(1, dt * r), P = this.pose, st = this.state;
    P.sit = e(P.sit, !moving && (st === 'sit' || st === 'scratch' || st === 'watch') ? 1 : 0); P.lie = e(P.lie, !moving && st === 'lie' ? 1 : 0, 2.5); P.sniff = e(P.sniff, st === 'sniff' || (st === 'wander' && moving) ? 1 : 0); P.scratch = e(P.scratch, !moving && st === 'scratch' ? 1 : 0, 8);
    const sp = this.speed, run = clamp((sp - 1.6) / 2, 0, 1); this.gait += dt * (moving ? 5 + sp * 2.6 : 0); const g = this.gait, amp = moving ? 0.42 + run * 0.35 : 0;
    for (const l of this.legs) { const ph = run > 0.5 ? (l.front ? 0 : Math.PI) + (l.side > 0 ? 0.35 : 0) : (l.front === (l.side > 0) ? 0 : Math.PI); const sw = Math.sin(g + ph);
      let hx = sw * amp, kx = Math.max(0, -Math.cos(g + ph)) * (l.front ? -0.7 : 0.75) * amp * 1.4;
      // sit: chest up, haunches down, hind legs folded under; front legs stay vertical in the world
      if (!l.front) { hx = hx * (1 - P.sit) + P.sit * 0.6; kx = kx * (1 - P.sit) + P.sit * -2.3; } else { hx = hx * (1 - P.sit) - P.sit * 0.75; kx *= 1 - P.sit; }
      if (!l.front && l.side > 0 && P.scratch > 0.3) { hx = 1.2 + Math.sin(this.t * 38) * 0.3; kx = -1.4; }
      // lie: front legs stretched forward, hind legs folded
      hx = hx * (1 - P.lie) + P.lie * (l.front ? 1.4 : 1.0); kx = kx * (1 - P.lie) + P.lie * (l.front ? -0.15 : -2.3);
      l.hip.rotation.set(hx, 0, P.lie * l.side * (l.front ? 0.12 : 0.75)); l.knee.rotation.x = kx; }
    const bob = moving ? Math.abs(Math.sin(g)) * 0.025 * (1 + run * 1.5) : 0;
    this.body.position.y = this.H * (1 - P.sit * 0.31 - P.lie * 0.6) + bob; this.body.rotation.x = P.sit * 0.75 + (moving ? Math.sin(g * 2) * 0.03 * run : 0); this.body.rotation.z = P.lie * 0.12;
    const watchBark = this.state === 'watch' || this.state === 'chase' ? Math.max(0, Math.sin(this.bark * 18)) * 0.25 : 0;
    this.head.rotation.x = -P.sit * 0.6 + P.sniff * -0.55 * (moving ? 0.6 : 1) + Math.sin(this.t * 3.1) * 0.04 - watchBark + P.lie * 0.25 + (P.scratch > 0.3 ? 0.3 : 0);
    this.lookYaw = e(this.lookYaw, P.sniff > 0.5 ? Math.sin(this.t * 1.7) * 0.5 : P.lie > 0.5 ? 0.35 : Math.sin(this.t * 0.6) * 0.25, 3); this.head.rotation.y = this.lookYaw;
    this.wag = this.state === 'play' || this.state === 'watch' ? 16 : this.state === 'chase' ? 12 : moving ? 7 : P.lie > 0.5 ? 1.5 : 5;
    this.tail.rotation.y = Math.sin(performance.now() / 1000 * this.wag) * (P.lie > 0.5 ? 0.15 : 0.55); this.tail.rotation.x = 0.1 - (this.state === 'play' ? 0.4 : 0) + P.sit * 0.8 + P.lie * 0.8;
  }
  dispose(): void { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.root.removeFromParent(); }
}

/** Keeps a few groups of dogs around the bus: ahead in villages (and sometimes in the countryside), removed once far behind. */
export class Dogs {
  readonly root = new THREE.Group(); dogs: Dog[] = []; private seed = 1; private next = 0; private r = rng(4242);
  constructor(private max: number) { this.root.name = 'Dogs'; }
  update(dt: number, bus: { s: number; v: number; d: number }, camera: THREE.Vector3, onBark: (dist: number) => void): void {
    for (const d of this.dogs) if (d.s < bus.s - 140 || d.s > bus.s + 900) { d.dispose(); } this.dogs = this.dogs.filter((d) => d.root.parent);
    if (this.dogs.length < this.max && bus.s > this.next - 2000) this.spawn(Math.max(bus.s + 70, this.next));
    const p = new THREE.Vector3(); for (const d of this.dogs) { d.root.getWorldPosition(p); d.update(dt, bus, p.distanceTo(camera) < 140, onBark); }
  }
  /** Find the next stretch with houses (or, more rarely, open road) and put a group of 1–3 dogs there. */
  private spawn(from: number): void {
    let s = from; for (let k = 0; k < 40 && village(s) < 0.5 && this.r() > 0.12; k++) s += 25;
    const side = this.r() < 0.7 ? 1 : -1, n = 1 + Math.floor(this.r() * 3); let prev: Dog | null = null;
    for (let i = 0; i < n && this.dogs.length < this.max; i++) { const c = COATS[Math.floor(this.r() * COATS.length)]!, dd = side * (HALF + 2.6 + (side > 0 ? layby(s) * 5 : 0) + this.r() * 5), dog = new Dog(this.seed++, s + i * 2.2, dd, c); dog.yaw = heading(s) + (this.r() - 0.5) * 3; if (prev) { dog.friend = prev; prev.friend = dog; } prev = dog; this.dogs.push(dog); this.root.add(dog.root); }
    this.next = s + 90 + this.r() * 160;
  }
  get count(): number { return this.dogs.length; }
  dispose(): void { for (const d of this.dogs) d.dispose(); this.dogs = []; this.root.removeFromParent(); }
}

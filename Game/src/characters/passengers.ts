import * as THREE from 'three';
import type { Passenger, TierId } from '../../../Shared/contracts/index.ts';
import type { Bus } from '../vehicle/bus.ts';
import { Human, type Gesture } from './human.ts';
import { faceTexture } from './wardrobe.ts';
import { Nav, type Aim, type Area } from '../world/nav.ts';

const COLORS: Record<TierId, string> = { free: '#e9e5da', standard: '#8fd0a8', premium: '#f0c257', vip: '#ff8f6b' };
export interface Waypoint { x: number; z: number; next: number[]; spot?: 'photo' | 'pray' | 'look' }
interface Entry { p: Passenger; h: Human; tag: THREE.Sprite; tagKey: string; bubble: THREE.Sprite | null; queue: string[]; bubbleT: number; gestT: number; path: THREE.Vector3[]; leaving: boolean; wp: number; wait: number; bye?: number; lined?: boolean; look: string; aim?: Aim | null; aimT?: number; faced?: THREE.Texture | null }
const FONT = '"Segoe UI", "Noto Sans", Arial, sans-serif';
function sprite(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Sprite { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false })); s.renderOrder = 20; return s; }
const kill = (s: THREE.Sprite | null): void => { if (s) { s.material.map?.dispose(); s.material.dispose(); s.removeFromParent(); } };

/** Keeps exactly one 3D person per seated passenger, whichever world is active. */
/** Head turn (body-relative, radians) that points a figure's face at the camera; faces look along −z. */
export function faceYaw(root: THREE.Object3D, at: THREE.Vector3, cam: THREE.Vector3): number { const p = root.parent ? root.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion(), yaw = new THREE.Euler().setFromQuaternion(p, 'YXZ').y + root.rotation.y, a = Math.atan2(-(cam.x - at.x), -(cam.z - at.z)) - yaw; return Math.atan2(Math.sin(a), Math.cos(a)); }
export class PassengerManager {
  private map = new Map<number, Entry>(); private bus: Bus | null = null; private field: { root: THREE.Object3D; wps: Waypoint[]; ground: (x: number, z: number, y: number) => number | null; nav: Nav | null } | null = null; private places: { x: number; z: number }[] = []; private placed = -1; private hub = { x: 0, z: 0 }; private images = new Map<number, HTMLImageElement | null>();
  private faceTex = new Map<number, THREE.Texture>(); /** Use profile photos as faces. */ avatarFaces = true; showTags = true; maxBubbles = 8; bubbleSeconds = 6; /** Photo mode: visitors near the camera stop, face it and strike a pose. */ posing = false; /** End of trip: everyone has got off; the snapshot no longer brings them back. */ alighted = false;
  /** Check-in muster: the conductor's position and facing (world). Visitors walk over and stand in neat rows of five facing him. */
  muster: { x: number; z: number; yaw: number } | null = null;
  /** User ids of visitors already standing in their place in the line. */
  get lined(): number[] { const out: number[] = []; for (const [id, e] of this.map) if (e.lined) out.push(id); return out; }
  setMuster(m: { x: number; z: number; yaw: number } | null): void { this.muster = m; this.placed = -1; for (const e of this.map.values()) { e.lined = false; if (!m) { e.wait = 0.3 + Math.random() * 1.5; e.h.gesture = 'none'; } } }
  /** Place number k of n in the line: rows of five, 2.2 m in front of the conductor, 0.85 m apart, 1 m between rows. */
  slot(k: number, n: number, out = new THREE.Vector3()): THREE.Vector3 {
    const m = this.muster!, row = Math.floor(k / 5), inRow = Math.min(5, n - row * 5), c = (k % 5) - (inRow - 1) / 2, fx = -Math.sin(m.yaw), fz = -Math.cos(m.yaw), rx = Math.cos(m.yaw), rz = -Math.sin(m.yaw), d = 2.2 + row * 1.0;
    return out.set(m.x + fx * d + rx * c * 0.85, 0, m.z + fz * d + rz * c * 0.85);
  }
  /** Everybody's place in the line, moved to the nearest spot one can really stand on (stairs, narrow paths, railings). */
  private place(k: number, n: number): { x: number; z: number } {
    const f = this.field!; if (this.placed !== n) { this.placed = n; const v = new THREE.Vector3(), w = f.root.worldToLocal(new THREE.Vector3(this.muster!.x, 0, this.muster!.z)); this.hub = { x: w.x, z: w.z }; const want = Array.from({ length: n }, (_, i) => { const q = f.root.worldToLocal(this.slot(i, n, v)); return { x: q.x, z: q.z }; }); this.places = f.nav ? f.nav.places(want, f.nav.field(w.x, w.z), { x: w.x, z: w.z, r: 1.1 }) : want; for (const e of this.map.values()) e.aimT = 0; }
    return this.places[k]!;
  }
  /** One step towards (x, z) along the walkable ground; `hub` is the shared destination nearby, so that a whole group needs one distance field. Returns false when there is no way there. */
  private go(e: Entry, x: number, z: number, v: number, dt: number, hub: { x: number; z: number }): boolean {
    const f = this.field!, r = e.h.root, p = r.position; let tx = x, tz = z;
    if (f.nav) { const q = e.aim; if ((e.aimT = (e.aimT ?? 0) - dt) <= 0 || !q || Math.hypot(q.x - p.x, q.z - p.z) < (q.tight ? 0.05 : 0.35)) { e.aim = f.nav.aim(p, { x, z }, hub); e.aimT = e.aim?.tight ? 1.2 : 0.4; } if (!e.aim) return false; tx = e.aim.x; tz = e.aim.z; }
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d < 1e-3) return true;
    e.h.pose = 'walk'; e.h.walkSpeed = v; if (e.h.gesture !== 'wave' || v > 2) e.h.gesture = 'none'; const a = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - r.rotation.y), Math.cos(Math.atan2(-dx, -dz) - r.rotation.y)); r.rotation.y += a * Math.min(1, dt * 8);
    const st = Math.min(d, v * dt), nx = p.x + (dx / d) * st, nz = p.z + (dz / d) * st, y = f.ground(nx, nz, p.y + 0.5); p.x = nx; p.z = nz; if (y !== null) p.y += (y - p.y) * Math.min(1, dt * 14); return true;
  }
  /** Far from the meeting point people run, close to it they walk; elders only hurry, and everybody has their own pace. */
  private hurry(e: Entry, left: number): number { const own = 0.9 + (e.p.seed % 7) * 0.035; return (left < 3.5 ? 1.3 : left < 11 ? 1.9 : e.p.age === 'old' ? 2 : e.p.age === 'child' ? 3.3 : e.p.age === 'middle' ? 3.2 : 3.8) * own; }
  private toSlot(e: Entry, dt: number, k: number, n: number): void {
    const r = e.h.root, w = this.place(k, n), d = Math.hypot(w.x - r.position.x, w.z - r.position.z);
    const arrive = d < 0.12 || !this.go(e, w.x, w.z, this.hurry(e, e.aim ? Math.max(d, e.aim.left) : d), dt, this.hub); e.wait = 0; if (!arrive) { e.lined = false; return; }
    e.lined = d < 0.5; e.h.pose = 'stand'; const a = Math.atan2(Math.sin(this.muster!.yaw + Math.PI - r.rotation.y), Math.cos(this.muster!.yaw + Math.PI - r.rotation.y)); r.rotation.y += a * Math.min(1, dt * 5); // in place: stand still, face the conductor
    if (e.h.gesture === 'pose' || e.h.gesture === 'pray' || e.h.gesture === 'photo') e.h.gesture = 'none';
  }
  constructor(private avatarUrl: (id: number) => string) {}
  get count(): number { return this.map.size; }
  get entries(): IterableIterator<Entry> { return this.map.values(); }
  worldPos(id: number, out = new THREE.Vector3()): THREE.Vector3 | null { const e = this.map.get(id); if (!e) return null; e.h.root.getWorldPosition(out); return out; }
  toBus(bus: Bus): void { this.bus = bus; this.field = null; for (const e of this.map.values()) { bus.body.add(e.h.root); e.path = []; this.seat(e); } }
  toField(root: THREE.Object3D, wps: Waypoint[], ground: (x: number, z: number, y: number) => number | null, area?: Area): void {
    const nav = area ? new Nav(ground, area) : null; this.bus = null; this.field = { root, wps, ground, nav }; this.placed = -1; let i = 0;
    for (const e of this.map.values()) { root.add(e.h.root); e.wp = i % Math.min(4, wps.length); const w = wps[e.wp]!, p0 = { x: w.x + ((i * 0.83) % 3) - 1.5, z: w.z + ((i * 1.37) % 5) - 1 }, { x, z } = nav?.snap(p0.x, p0.z, nav.field(wps[0]!.x, wps[0]!.z)) ?? p0; e.aim = null; e.h.root.position.set(x, ground(x, z, 5) ?? 0, z); e.h.root.rotation.set(0, i * 2.4, 0); e.h.pose = 'stand'; e.wait = 0.5 + (i % 13) * 0.7; e.path = []; i++; }
  }
  private seat(e: Entry): void { const s = this.bus?.seat(e.p.seatId); if (!s) return; const bed = this.bus!.def.seatKind === 'bed'; e.h.root.position.set(s.x, s.y, s.z + (bed ? 0.22 : 0.05)); e.h.root.rotation.set(0, 0, 0); e.h.pose = bed ? 'recline' : 'sit'; }
  private walkPath(e: Entry, enter: boolean): THREE.Vector3[] { const s = this.bus!.seat(e.p.seatId)!, F = this.bus!.def.floorY, o = this.bus!.doorOutside, pts = [o, new THREE.Vector3(0.35, F, o.z), new THREE.Vector3(0, F, o.z + 0.5)]; if (s.deck === 1 && this.bus!.def.upperFloorY) { const U = this.bus!.def.upperFloorY, [a, b] = this.bus!.stairZ; pts.push(new THREE.Vector3(0, F, b), new THREE.Vector3(0.78, F, b), new THREE.Vector3(0.78, U, a - 0.1), new THREE.Vector3(0, U, a - 0.1)); } const y = s.deck === 1 && this.bus!.def.upperFloorY ? this.bus!.def.upperFloorY : F; pts.push(new THREE.Vector3(this.bus!.def.seatKind === 'bed' ? 0.45 : 0, y, s.z), new THREE.Vector3(s.x, y, s.z)); return enter ? pts : pts.reverse(); }
  /** End of the trip: passengers leave one by one through the open door, step away from the bus, turn round and wave goodbye. */
  disembark(): void {
    if (!this.bus) return; this.alighted = true; let i = 0; const o = this.bus.doorOutside;
    for (const e of [...this.map.values()].sort((a, b) => a.p.seatId.localeCompare(b.p.seatId))) { if (e.leaving) continue; e.leaving = true; e.path = this.walkPath(e, false); e.path.push(new THREE.Vector3(o.x + 2.2 + (i % 3) * 0.9, 0, o.z + 1.5 + Math.floor(i / 3) % 5 * 1.1 - 2)); e.wait = i * 1.1; e.bye = 3.5; e.h.gesture = 'none'; i++; }
  }
  sync(list: Passenger[]): void {
    if (this.alighted) return;
    const ids = new Set(list.map((p) => p.userId));
    for (const [id, e] of this.map) if (!ids.has(id) && !e.leaving) { if (this.bus && this.bus.doorOpen > 0.8 && this.bus.seat(e.p.seatId)) { e.leaving = true; e.path = this.walkPath(e, false); } else this.remove(id); }
    for (const p of list) {
      let e = this.map.get(p.userId);
      if (e?.leaving) { this.remove(p.userId); e = undefined; }
      const look = `${p.gender}|${p.age}|${p.lookSeed}`, make = (): Human => new Human(p.seed, 'passenger', { sex: p.gender, age: p.age, lookSeed: p.lookSeed });
      if (e && e.look !== look) { // gender or age changed: same person, same place, new mould and clothes
        const h = make(), o = e.h; h.root.position.copy(o.root.position); h.root.rotation.copy(o.root.rotation); h.pose = o.pose; h.gesture = o.gesture; o.root.parent?.add(h.root); h.root.add(e.tag); if (e.bubble) h.root.add(e.bubble); o.dispose(); e.h = h; e.look = look; e.faced = null;
      }
      if (!e) {
        const h = make(); e = { p, h, tag: sprite(8, 8, () => {}), tagKey: '', bubble: null, queue: [], bubbleT: 0, gestT: 1 + (p.seed % 90) / 10, path: [], leaving: false, wp: 0, wait: 1, look }; this.map.set(p.userId, e);
        if (this.bus) { this.bus.body.add(h.root); if (this.bus.doorOpen > 0.8 && this.bus.seat(p.seatId)) { e.path = this.walkPath(e, true); h.root.position.copy(e.path[0]!); } else this.seat(e); }
        else if (this.field) { this.field.root.add(h.root); const w = this.field.wps[0]!; h.root.position.set(w.x, this.field.ground(w.x, w.z, 5) ?? 0, w.z); }
      } else if (e.p.seatId !== p.seatId && this.bus) { e.p = p; e.path = []; this.seat(e); }
      e.p = p;
      if (p.hasAvatar && !this.images.has(p.userId)) { this.images.set(p.userId, null); const im = new Image(); im.onload = () => { this.images.set(p.userId, im); void faceTexture(im).then((t) => { this.faceTex.set(p.userId, t); }); }; im.src = this.avatarUrl(p.userId); }
      const img = this.images.get(p.userId) ?? null, key = `${p.name}|${p.seatId}|${p.level}|${p.tier}|${p.checkedIn}|${!!img}`;
      if (key !== e.tagKey) { e.tagKey = key; kill(e.tag); e.tag = this.makeTag(p, img); e.h.root.add(e.tag); }
    }
  }
  private makeTag(p: Passenger, img: HTMLImageElement | null): THREE.Sprite {
    const s = sprite(384, 112, (g) => { g.fillStyle = 'rgba(14,18,22,.72)'; g.beginPath(); g.roundRect(48, 14, 330, 84, 20); g.fill(); g.save(); g.beginPath(); g.arc(56, 56, 48, 0, 7); g.clip(); if (img) g.drawImage(img, 8, 8, 96, 96); else { g.fillStyle = `hsl(${p.seed % 360} 38% 42%)`; g.fillRect(8, 8, 96, 96); g.fillStyle = '#fff'; g.font = `bold 48px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText([...p.name][0]?.toUpperCase() ?? '?', 56, 59); } g.restore(); g.strokeStyle = COLORS[p.tier]; g.lineWidth = 6; g.beginPath(); g.arc(56, 56, 48, 0, 7); g.stroke(); g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = `bold 32px ${FONT}`; let n = p.name; while (g.measureText(n).width > 252 && n.length > 2) n = [...n].slice(0, -2).join('') + '…'; g.fillText(n, 114, 40); g.fillStyle = COLORS[p.tier]; g.font = `24px ${FONT}`; g.fillText(`${p.seatId} · ${p.level}${p.checkedIn ? ' ✓' : ''}`, 114, 76); });
    s.scale.set(0.46, 0.134, 1); return s;
  }
  chat(userId: number, text: string): void { const e = this.map.get(userId); if (!e) return; if (e.queue.length < 3) e.queue.push(text); }
  gesture(g: Gesture, sec = 4): void { for (const e of this.map.values()) { e.h.gesture = g; e.gestT = sec + Math.random(); } }
  update(dt: number, cam: THREE.Vector3, animEvery: number, frame: number, gathering: boolean): void {
    let live = 0; for (const e of this.map.values()) if (e.bubble) live++;
    let i = 0, slotK = 0; const wp = new THREE.Vector3(), nLine = this.muster ? [...this.map.values()].filter((e) => !e.leaving).length : 0;
    for (const [id, e] of this.map) {
      const r = e.h.root; r.getWorldPosition(wp); const dist = wp.distanceTo(cam);
      const face = this.avatarFaces ? this.faceTex.get(id) ?? null : null; if (face !== (e.faced ?? null)) { e.faced = face; e.h.setFace(face); }
      if (e.leaving && e.wait > 0 && e.path.length) e.wait -= dt;
      else if (e.path.length) { const t = e.path[0]!, d = t.clone().sub(r.position), l = d.length(), step = dt * 1.5; e.h.pose = 'walk'; e.h.walkSpeed = 1.3; if (Math.hypot(d.x, d.z) > 0.02) r.rotation.y = Math.atan2(-d.x, -d.z); if (l <= step) { r.position.copy(t); e.path.shift(); if (!e.path.length) { if (e.leaving && e.bye) { e.h.pose = 'stand'; e.h.gesture = 'wave'; e.gestT = 99; r.rotation.y = Math.PI / 2; /* face the bus */ } else if (e.leaving) { this.remove(id); continue; } else this.seat(e); } } else r.position.addScaledVector(d, step / l); }
      else if (e.leaving && e.bye) { e.h.pose = 'stand'; e.h.gesture = 'wave'; if ((e.bye -= dt) <= 0) { this.remove(id); continue; } }
      else if (this.field && this.muster && !e.leaving) { this.toSlot(e, dt, slotK++, nLine); if (e.lined) e.gestT = Math.max(e.gestT, 1); }
      else if (this.field && this.posing && !gathering && dist < 18) { e.h.pose = 'stand'; e.h.gesture = 'pose'; e.gestT = 0.5; e.h.faceYaw = faceYaw(r, wp, cam); }
      else if (this.field) this.roam(e, dt, gathering, i);
      if (e.h.gesture === 'pose' && !(this.posing && this.field && dist < 18 && !gathering)) e.gestT = 0;
      if ((e.gestT -= dt) < 0) { const sit = ['none', 'look', 'phone', 'none', 'look', 'talk', 'none', 'wave'] as const, st = ['none', 'photo', 'look', 'none'] as const, spot = this.field?.wps[e.wp]?.spot; e.h.gesture = e.h.pose === 'walk' ? 'none' : this.field ? (spot === 'pray' ? 'pray' : st[Math.floor(Math.random() * 4)]!) : sit[Math.floor(Math.random() * sit.length)]!; e.gestT = e.h.gesture === 'wave' ? 2.5 : 4 + Math.random() * 9; }
      if (dist < 25 || (i + frame) % animEvery === 0) e.h.update(dist < 25 ? dt : dt * animEvery);
      const top = e.h.pose === 'sit' ? 1.48 : e.h.pose === 'recline' ? 0.86 : 1.98; e.tag.position.set(0, top, e.h.pose === 'recline' ? 0.4 : 0); e.tag.visible = this.showTags && dist < 22 && dist > 0.9; const k = Math.max(Math.min(1, 0.35 + dist * 0.25), dist / 5) / e.h.scale; e.tag.scale.set(0.46 * k, 0.134 * k, 1);
      if (e.bubble) { e.bubbleT -= dt; e.bubble.position.set(0, top + 0.17 * k, e.tag.position.z); const u = e.bubble.userData as { w: number; h: number }; e.bubble.scale.set(u.w * k, u.h * k, 1); e.bubble.visible = this.showTags; if (e.bubbleT <= 0) { kill(e.bubble); e.bubble = null; live--; } }
      else if (e.queue.length && live < this.maxBubbles) { e.bubble = this.makeBubble(e.queue.shift()!); r.add(e.bubble); e.bubbleT = this.bubbleSeconds; e.h.gesture = 'talk'; e.gestT = 3; live++; }
      i++;
    }
  }
  private roam(e: Entry, dt: number, gathering: boolean, i: number): void {
    const f = this.field!, r = e.h.root; if (e.wait > 0) { e.wait -= dt; e.h.pose = 'stand'; return; }
    if (gathering) { const w = f.wps[0]!, t = f.nav?.snap(w.x + Math.cos(i * 2.4) * (1 + (i % 4) * 0.5), w.z + Math.sin(i * 2.4) * (1 + (i % 4) * 0.5), f.nav.field(w.x, w.z)) ?? w, d = Math.hypot(t.x - r.position.x, t.z - r.position.z); if (d < 0.3 || !this.go(e, t.x, t.z, this.hurry(e, e.aim ? Math.max(d, e.aim.left) : d), dt, w)) { e.h.pose = 'stand'; e.wait = 1; } return; } // straight to the bus by the real paths
    const w = f.wps[e.wp]!, off = w.spot ? 1.9 : 0.8, q = { x: w.x + Math.cos(i * 2.4) * off * ((i % 5) / 5 + 0.3), z: w.z + Math.sin(i * 2.4) * off * ((i % 5) / 5 + 0.3) }, t = f.nav?.snap(q.x, q.z, f.nav.field(w.x, w.z)) ?? q, d = Math.hypot(t.x - r.position.x, t.z - r.position.z);
    if (d < 0.3 || !this.go(e, t.x, t.z, 1.05 + (i % 7) * 0.06, dt, w)) { e.h.pose = 'stand'; e.wp = w.next[Math.floor(Math.random() * w.next.length)]!; e.wait = w.spot ? 5 + Math.random() * 9 : Math.random() < 0.25 ? 2 : 0; e.gestT = Math.min(e.gestT, 0.6); e.aim = null; }
  }
  private makeBubble(text: string): THREE.Sprite {
    const c = document.createElement('canvas').getContext('2d')!; c.font = `30px ${FONT}`; const lines: string[] = []; let cur = ''; for (const w of text.split(' ')) { const n = cur ? cur + ' ' + w : w; if (c.measureText(n).width > 380 && cur) { lines.push(cur); cur = w; } else cur = n; } lines.push(cur); const L = lines.slice(0, 3); if (lines.length > 3) L[2] += '…'; const W = Math.min(440, Math.max(90, ...L.map((l) => c.measureText(l).width + 48))), H = L.length * 38 + 44;
    const s = sprite(Math.ceil(W), H, (g) => { g.fillStyle = 'rgba(255,253,246,.96)'; g.beginPath(); g.roundRect(2, 2, W - 4, H - 22, 18); g.fill(); g.beginPath(); g.moveTo(W / 2 - 14, H - 22); g.lineTo(W / 2, H - 2); g.lineTo(W / 2 + 14, H - 22); g.fill(); g.fillStyle = '#1c2227'; g.font = `30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((l, i) => g.fillText(l, W / 2, 30 + i * 38, W - 24)); });
    s.center.set(0.5, 0); s.userData = { w: W / 640, h: H / 640 }; s.renderOrder = 21; return s;
  }
  private remove(id: number): void { const e = this.map.get(id); if (!e) return; kill(e.tag); kill(e.bubble); e.h.dispose(); this.map.delete(id); }
}

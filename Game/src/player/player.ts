import * as THREE from 'three';
import type { Bus } from '../vehicle/bus.ts';
import { clamp } from '../world/noise.ts';
export type CamMode = 'first' | 'third' | 'exterior' | 'free' | 'photo';
export const EYE = 1.62;
/** Conductor controller. On board, position is stored in bus space so walking works while the bus drives. */
export class Player {
  readonly pos = new THREE.Vector3(); yaw = 0; pitch = 0; aboard = true; running = false; moving = false; bob = 0; crouch = 0; readonly free = new THREE.Vector3(); mode: CamMode = 'first'; orbit = 9; private vy = 0; private vel = new THREE.Vector2(); stepDist = 0;
  readonly keys = new Set<string>(); private look = { x: 0, y: 0 }; onStep: () => void = () => {}; private tmp = new THREE.Vector3(); private camPos = new THREE.Vector3(); private camQ = new THREE.Quaternion(); private blend = 1;
  addLook(dx: number, dy: number): void { this.look.x += dx; this.look.y += dy; }
  setMode(m: CamMode, cam: THREE.Camera): void { if (m === this.mode) return; if (m === 'free' || m === 'photo') this.free.copy(cam.position); this.camPos.copy(cam.position); this.camQ.copy(cam.quaternion); this.mode = m; this.blend = 0; }
  update(dt: number, bus: Bus | null, ground: (x: number, z: number, y: number) => number | null, blockedOutside: (x: number, z: number) => boolean): void {
    this.yaw -= this.look.x * 0.0022; this.pitch = clamp(this.pitch - this.look.y * 0.0022, -1.45, 1.45); this.look.x = this.look.y = 0;
    const k = this.keys, f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0), r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), l = Math.hypot(f, r) || 1; this.running = k.has('ShiftLeft') || k.has('ShiftRight');
    if (this.mode === 'free' || this.mode === 'photo') { const v = (this.running ? 22 : 7) * dt, d = new THREE.Vector3(r / l, (k.has('Space') ? 1 : 0) - (k.has('ControlLeft') ? 1 : 0), -f / l).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ')); this.free.addScaledVector(d, v); const g = ground(this.free.x, this.free.z, this.free.y); if (g !== null) this.free.y = Math.max(this.free.y, g + 0.3); return; }
    const sp = this.aboard ? (this.running ? 2.4 : 1.35) : this.running ? 5 : 1.9, tx = ((r * Math.cos(this.yaw) - f * Math.sin(this.yaw)) / l) * sp, tz = ((-r * Math.sin(this.yaw) - f * Math.cos(this.yaw)) / l) * sp, a = 1 - Math.exp(-dt * 11); this.vel.x += (tx - this.vel.x) * a; this.vel.y += (tz - this.vel.y) * a; this.moving = this.vel.length() > 0.25;
    const n = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.08)), h = dt / n;
    for (let i = 0; i < n; i++) { this.axis(this.vel.x * h, 0, bus, ground, blockedOutside); this.axis(0, this.vel.y * h, bus, ground, blockedOutside); }
    if (!this.aboard) { const g = ground(this.pos.x, this.pos.z, this.pos.y); if (g !== null) { if (this.pos.y > g + 0.02) { this.vy -= 9.8 * dt; this.pos.y = Math.max(g, this.pos.y + this.vy * dt); } else { this.vy = 0; this.pos.y += (g - this.pos.y) * Math.min(1, dt * 14); } } }
    else if (bus) { const g = bus.walk(this.pos.x, this.pos.z, this.pos.y); if (g !== null) this.pos.y += (g - this.pos.y) * Math.min(1, dt * 12); }
    if (this.moving) { this.bob += dt * (this.running ? 10 : 7); this.stepDist += this.vel.length() * dt; if (this.stepDist > (this.running ? 1.2 : 0.75)) { this.stepDist = 0; this.onStep(); } }
  }
  private axis(dx: number, dz: number, bus: Bus | null, ground: (x: number, z: number, y: number) => number | null, blocked: (x: number, z: number) => boolean): void {
    if (!dx && !dz) return; const nx = this.pos.x + dx, nz = this.pos.z + dz;
    if (this.aboard && bus) {
      const g = bus.walk(nx, nz, this.pos.y);
      if (g === null) return; this.pos.x = nx; this.pos.z = nz;
      if (nx > bus.halfW + 0.55) { const w = bus.body.localToWorld(this.tmp.copy(this.pos)); this.pos.copy(w); this.yaw += bus.group.rotation.y; const v = this.vel, ry = bus.group.rotation.y, c = Math.cos(ry), s = Math.sin(ry), x = v.x * c + v.y * s; v.y = -v.x * s + v.y * c; v.x = x; this.aboard = false; this.vy = 0; }
      return;
    }
    if (bus) { const p = bus.group.worldToLocal(this.tmp.set(nx, this.pos.y, nz)), d = bus.def.door; if (bus.doorOpen > 0.8 && p.x > 0 && p.x < bus.halfW + 0.45 && p.z > d[0] + 0.15 && p.z < d[1] - 0.15) { this.pos.set(p.x, bus.walk(p.x, p.z, 0.6) ?? 0.1, p.z); this.yaw -= bus.group.rotation.y; this.vel.set(0, 0); this.aboard = true; return; } if (bus.blocks(p.x, p.z, 0.25)) return; }
    if (blocked(nx, nz)) return; const g = ground(nx, nz, this.pos.y); if (g === null || g - this.pos.y > 0.6) return; this.pos.x = nx; this.pos.z = nz;
  }
  worldPos(bus: Bus | null, out = new THREE.Vector3()): THREE.Vector3 { out.copy(this.pos); if (this.aboard && bus) bus.body.localToWorld(out); return out; }
  worldYaw(bus: Bus | null): number { return this.yaw + (this.aboard && bus ? bus.group.rotation.y : 0); }
  camera(cam: THREE.PerspectiveCamera, dt: number, bus: Bus | null, ground: (x: number, z: number, y: number) => number | null): void {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'); const b = this.moving && this.mode === 'first' ? Math.sin(this.bob) * 0.022 : 0;
    if (this.mode === 'free' || this.mode === 'photo') { p.copy(this.free); q.setFromEuler(e); }
    else if (this.mode === 'exterior' && bus) { const o = new THREE.Vector3(0, 0, this.orbit * 1.35).applyEuler(new THREE.Euler(clamp(this.pitch, -1.2, 0.05) - 0.12, this.yaw + bus.group.rotation.y, 0, 'YXZ')); p.copy(bus.group.position).add(new THREE.Vector3(0, 2.4, 0)).add(o); const g = ground(p.x, p.z, p.y); if (g !== null) p.y = Math.max(p.y, g + 0.7); q.setFromRotationMatrix(new THREE.Matrix4().lookAt(p, bus.group.position.clone().add(new THREE.Vector3(0, 1.8, 0)), new THREE.Vector3(0, 1, 0))); }
    else { p.copy(this.pos); p.y += EYE + b; if (this.aboard && bus) { const headroom = this.pos.y + EYE; p.y = Math.min(p.y, (bus.def.upperFloorY && headroom < bus.def.upperFloorY + 0.3 ? bus.def.upperFloorY : bus.def.height) - 0.18); } if (this.mode === 'third' || this.mode === 'exterior') { const back = new THREE.Vector3(this.aboard ? 0.12 : 0.4, 0.12, this.aboard ? 1.15 : 3.1).applyEuler(e); p.add(back); if (!this.aboard) { const g = ground(p.x, p.z, p.y); if (g !== null) p.y = Math.max(p.y, g + 0.3); } }
      q.setFromEuler(e); if (this.aboard && bus) { bus.body.localToWorld(p); q.premultiply(bus.body.getWorldQuaternion(new THREE.Quaternion())); } }
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt * 2.2); const t = this.blend * this.blend * (3 - 2 * this.blend); cam.position.lerpVectors(this.camPos, p, t); cam.quaternion.slerpQuaternions(this.camQ, q, t); } else { cam.position.copy(p); cam.quaternion.copy(q); }
  }
}

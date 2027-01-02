import type { Gesture, Pose } from './human.ts';
/** What people waiting around do with themselves, so nobody stands frozen: check the phone, take it from the pocket,
 *  peer at the traffic, wave, or stroll a few metres and come back. */
export type Act = 'idle' | 'phone' | 'watch' | 'wave' | 'talk' | 'stroll' | 'arms';
export interface Body { root: { position: { x: number; y: number; z: number }; rotation: { y: number } }; pose: Pose; gesture: Gesture; walkSpeed: number; holding: boolean; faceYaw: number }
interface Step { g: Gesture; sec: number; hold?: boolean; to?: { x: number; z: number }; yaw?: number }
const turn = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export class Bystander {
  act: Act = 'idle'; private steps: Step[] = []; private home: { x: number; z: number; yaw: number }; private bag: Act[] = []; private stuck = 0;
  /** `free` says whether a spot can be walked on; leave it out for people who stay where they are. */
  constructor(readonly h: Body, private rnd: () => number, private o: { acts: Act[]; free?: (x: number, z: number) => boolean }) {
    const r = h.root; this.home = { x: r.position.x, z: r.position.z, yaw: r.rotation.y }; h.pose = 'stand'; h.gesture = 'none'; this.steps = [{ g: 'none', sec: rnd() * 2.5 }]; // not all in step
  }
  /** Every activity comes up once before any repeats. */
  private pick(): Act { if (!this.bag.length) { this.bag = [...this.o.acts]; for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j]!, this.bag[i]!]; } } return this.bag.pop()!; }
  private plan(a: Act): Step[] {
    const r = this.rnd, rest: Step = { g: 'none', sec: 0.8 + r() * 1.6 };
    if (a === 'phone') return [{ g: 'pocket', sec: 1 }, { g: 'phone', sec: 7 + r() * 8, hold: true }, { g: 'pocket', sec: 0.9, hold: true }, rest];
    if (a === 'watch') return [{ g: 'watch', sec: 5 + r() * 5 }, rest];
    if (a === 'wave') return [{ g: 'wave', sec: 2.2 + r() * 1.2 }, rest];
    if (a === 'talk') return [{ g: 'talk', sec: 3 + r() * 3 }, rest];
    if (a === 'arms') return [{ g: 'pose', sec: 5 + r() * 5 }, rest];
    if (a === 'stroll' && this.o.free) for (let k = 0; k < 8; k++) {
      const d = 2 + r() * 2.5, t = r() * Math.PI * 2, x = this.home.x + Math.sin(t) * d, z = this.home.z + Math.cos(t) * d; let ok = true;
      for (let f = 0.2; f <= 1; f += 0.2) ok &&= this.o.free(this.home.x + (x - this.home.x) * f, this.home.z + (z - this.home.z) * f);
      if (ok) return [{ g: 'none', sec: 20, to: { x, z } }, { g: 'watch', sec: 2.5 + r() * 2.5 }, { g: 'none', sec: 20, to: this.home }, { g: 'none', sec: 1, yaw: this.home.yaw }, rest];
    }
    return [{ g: 'none', sec: 2 + r() * 3 }];
  }
  update(dt: number, busy = false): void {
    const h = this.h, p = h.root.position; if (busy) return;
    let s = this.steps[0]; if (!s) { this.act = this.pick(); this.steps = this.plan(this.act); s = this.steps[0]!; }
    h.holding = !!s.hold; h.gesture = s.g; h.pose = 'stand'; s.sec -= dt; let done = s.sec <= 0;
    if (s.yaw !== undefined) { const a = turn(h.root.rotation.y, s.yaw); h.root.rotation.y += a * Math.min(1, dt * 5); done = Math.abs(a) < 0.03 || done; }
    if (s.to) {
      const dx = s.to.x - p.x, dz = s.to.z - p.z, d = Math.hypot(dx, dz), a = turn(h.root.rotation.y, Math.atan2(-dx, -dz)); done ||= d < 0.05;
      if (d >= 0.05) { h.root.rotation.y += a * Math.min(1, dt * 6); h.pose = 'walk'; h.walkSpeed = 1.05;
        if (Math.abs(a) < 0.6) { const st = Math.min(d, 1.05 * dt), x = p.x + (dx / d) * st, z = p.z + (dz / d) * st; if (this.o.free && !this.o.free(x, z) && (this.stuck += dt) < 3) { h.pose = 'stand'; s.sec += dt; } else { p.x = x; p.z = z; this.stuck = 0; } } }
    }
    if (done) this.steps.shift();
  }
}

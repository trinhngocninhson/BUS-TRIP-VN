import { ROUTE } from '../../../Shared/route.ts';
import { clamp } from '../world/noise.ts';
import { curvature, laneOffset, metresPerS, STOP } from '../world/routePath.ts';

export type DriverState = 'Waiting' | 'Boarding' | 'Ready' | 'Starting' | 'Driving' | 'ApproachingStop' | 'Braking' | 'Parked' | 'WaitingForDeparture' | 'Resuming' | 'EmergencyStop';
export interface DriverInput { go: boolean; doorsClosed: boolean; emergency: boolean; paused: boolean; maxSpeed: number; wet: number; leadGap: number; leadSpeed: number }
const A_MAX = 1.0, B = 1.35, LAT = 1.7;
/** Longitudinal driver model: curve-limited speed, IDM following, constant-deceleration stop at an exact point. Moves only by integrating speed. */
export class Driver {
  s: number = ROUTE.startS; speed = 0; accel = 0; state: DriverState = 'Boarding'; stopIndex = 0; braking = false; steer = 0; onArrive: (final: boolean) => void = () => {};
  private arrived = true;
  constructor(stopIndex = 0, s: number = ROUTE.startS) { this.stopIndex = stopIndex; this.s = s; }
  get target(): number { return this.stopIndex === 0 ? STOP.s : ROUTE.endS; }
  get distanceToStop(): number { let m = 0; const n = 24, d = (this.target - this.s) / n; for (let i = 0; i < n; i++) m += metresPerS(this.s + d * (i + 0.5)) * d; return Math.max(0, m); }
  /** Called by the Trip Manager only once everyone is seated and doors are shut. */
  depart(): void { this.arrived = false; this.state = this.stopIndex === 0 ? 'Starting' : 'Resuming'; }
  get moving(): boolean { return this.speed > 0.05; }
  update(dt: number, i: DriverInput): void {
    if (i.paused) { this.accel = 0; return; }
    let a: number; const dist = this.distanceToStop;
    if (i.emergency) { a = -4.5; this.state = 'EmergencyStop'; }
    else if (this.arrived || !i.go || !i.doorsClosed) { a = -B; if (!this.moving) this.state = this.arrived ? (this.state === 'Parked' || this.state === 'WaitingForDeparture' ? this.state : 'Boarding') : 'Waiting'; }
    else {
      if (this.state === 'EmergencyStop' || this.state === 'Waiting') this.state = 'Resuming';
      let v = i.maxSpeed * (1 - 0.2 * i.wet);
      for (let k = 0; k < 9; k++) { const c = Math.abs(curvature(this.s + k * 9)), vc = Math.sqrt((LAT * (1 - 0.25 * i.wet)) / Math.max(c, 1e-4)); v = Math.min(v, Math.sqrt(vc * vc + 2 * 0.8 * k * 9)); }
      a = A_MAX * (1 - Math.pow(this.speed / Math.max(v, 0.1), 4));
      if (i.leadGap < 200) { const want = 5 + this.speed * 1.4 + (this.speed * (this.speed - i.leadSpeed)) / (2 * Math.sqrt(A_MAX * B)); a -= A_MAX * Math.pow(Math.max(0, want) / Math.max(1, i.leadGap), 2); }
      const need = (this.speed * this.speed) / (2 * Math.max(0.15, dist - 0.3));
      if (need > B * 0.8) { a = Math.min(a, -need); this.state = dist < 25 ? 'Braking' : 'ApproachingStop'; }
      else if (dist < 130) { this.state = 'ApproachingStop'; a = Math.min(a, dist < 6 ? 0.25 : a); }
      else if (this.speed > 4) this.state = 'Driving';
      a = clamp(a, -5, A_MAX);
      if (dist < 0.45 && this.speed < 0.6) { this.speed = 0; this.accel = 0; this.arrived = true; this.state = 'Parked'; this.braking = true; const fin = this.stopIndex > 0; this.stopIndex++; this.onArrive(fin); return; }
      if (dist < 6 && this.speed < 0.5) a = 0.3; // creep the last metres
    }
    this.accel += (a - this.accel) * Math.min(1, dt * 3);
    if (a < -4) this.accel = a;
    this.speed = Math.max(0, this.speed + this.accel * dt); if (this.speed === 0 && a <= 0) this.accel = 0;
    this.s = Math.min(this.target, this.s + (this.speed * dt) / metresPerS(this.s));
    this.braking = this.accel < -0.25 || this.speed < 0.05;
    const c = curvature(this.s + 3) + ((laneOffset(this.s + 12) - laneOffset(this.s + 6)) / 36) * 1.2;
    this.steer += (clamp(-c * 6.5, -0.5, 0.5) - this.steer) * Math.min(1, dt * 4);
  }
}

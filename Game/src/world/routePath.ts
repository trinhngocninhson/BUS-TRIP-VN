import { ROUTE } from '../../../Shared/route.ts';
import { clamp, fbm, noise, ridged, smooth } from './noise.ts';
// The road is a function of s: z = -s, x = fx(s), y = fy(s). Lateral offset d: +right (direction of travel).
export const STOP = ROUTE.stops[0]!;
/** Loop length; every function of s below is periodic in it (route coordinate s and s + LOOP are the same place). */
export const LOOP = ROUTE.length;
export const wrap = (s: number): number => ((s % LOOP) + LOOP) % LOOP;
const TAU = (Math.PI * 2) / LOOP, SEAM = 150;
const mountain = (s0: number): number => { const s = wrap(s0); return smooth(700, 1000, s) * (1 - smooth(2250, 2450, s)) + smooth(2850, 3050, s) * (1 - smooth(3750, 3950, s)); };
export const fx = (s: number): number => 60 * Math.sin(s * TAU * 2) + 26 * Math.sin(s * TAU * 6 + 1) + 13 * mountain(s) * Math.sin(s * TAU * 14);
export const fy = (s: number): number => 5 * Math.sin(s * TAU * 2 + 0.5) + 3.5 * mountain(s) * Math.sin(s * TAU * 8);
const E = 0.5;
export const dfx = (s: number): number => (fx(s + E) - fx(s - E)) / (2 * E);
export const dfy = (s: number): number => (fy(s + E) - fy(s - E)) / (2 * E);
/** Signed curvature in 1/m (positive = turning right). */
export function curvature(s: number): number { const h = 4, d2 = (fx(s + h) - 2 * fx(s) + fx(s - h)) / (h * h); return d2 / Math.pow(1 + dfx(s) ** 2, 1.5); }
export const metresPerS = (s: number): number => Math.hypot(1, dfx(s), dfy(s));
/** Heading as rotation.y for an object whose forward is -Z. */
export const heading = (s: number): number => -Math.atan2(dfx(s), 1);
export const pitch = (s: number): number => Math.atan2(dfy(s), Math.hypot(1, dfx(s)));
export function pointAt(s: number, d: number): { x: number; y: number; z: number } {
  const k = 1 / Math.hypot(1, dfx(s)), nx = k, nz = dfx(s) * k; // right-hand normal of the tangent (dfx,-1)
  return { x: fx(s) + nx * d, y: fy(s), z: -s + nz * d };
}
export const HALF = 5.5;
export const layby = (s0: number): number => { const s = wrap(s0), f = (c: number): number => smooth(c - 60, c - 28, s) * (1 - smooth(c + 22, c + 55, s)); return Math.max(f(STOP.s), f(ROUTE.startS)); };
export const laneOffset = (s: number): number => 2 + layby(s) * 5;
export const village = (s0: number): number => { const s = wrap(s0); return Math.max(1 - smooth(360, 460, s), smooth(1480, 1540, s) * (1 - smooth(1800, 1860, s)), smooth(2480, 2520, s) * (1 - smooth(2760, 2820, s)), smooth(3980, 4040, s)); };
export const riverY = (s: number): number => -13 - 1.7 * (1 - Math.cos(s * TAU));
const paddy = (s: number, d: number): number => smooth(0.5, 0.56, noise(s / 170 + 5, 2.5)) * smooth(13, 16, d) * (1 - smooth(58, 66, d)) * (1 - village(s));
/** Value at s, using the unwrapped coordinate so that the last SEAM metres of the lap blend into the first ones without a step. */
function looped(s: number, f: (u: number) => number): number { const u = wrap(s); if (u < LOOP - SEAM) return f(u); const t = smooth(LOOP - SEAM, LOOP, u); return f(u) * (1 - t) + f(u - LOOP) * t; }
/** Terrain height at route coordinate s and lateral offset d. */
export function ground(s: number, d: number): number { return looped(s, (u) => groundAt(u, d)); }
function groundAt(s: number, d: number): number {
  const y = fy(s), edge = HALF + (d > 0 ? layby(s) * 5 : 0), a = Math.abs(d);
  if (a < edge + 0.8) return y - 0.16;
  const wx = fx(s) + d, detail = (fbm(wx / 26, s / 26, 4) - 0.5) * 3.2;
  if (d > 0) {
    const off = d - edge, ditch = -0.5 * smooth(0.8, 1.6, off) * (1 - smooth(2.2, 3.4, off));
    const far = smooth(48, 210, d), hills = far * (34 + 105 * fbm(wx / 210, s / 210, 4)) + far * 26 * ridged(wx / 95, s / 95, 3);
    const karst = smooth(120, 240, d) * 95 * Math.pow(smooth(0.52, 0.86, noise(wx / 105 + 3, s / 105)), 1.2);
    return y - 0.16 + ditch + detail * smooth(14, 60, d) * (1 - paddy(s, d)) + hills + karst - paddy(s, d) * 0.5;
  }
  const ry = riverY(s), bank = smooth(14, 40, a), beyond = smooth(82, 104, a), far = smooth(118, 290, a);
  const bed = ry - 2.2 + detail * 0.25, plain = ry + 3.2 + detail * 0.7;
  const near = y - 0.16 + (bed - y + 0.16) * bank;
  return (near + (plain - near) * beyond) + detail * bank * (1 - beyond) * 0.4 + far * (50 + 130 * fbm(wx / 230, s / 230, 4)) + smooth(180, 300, a) * 90 * Math.pow(smooth(0.5, 0.85, noise(wx / 120, s / 120)), 1.2);
}
export function kind(s0: number, d: number): number { const u = wrap(s0), s = u > LOOP - SEAM / 2 ? u - LOOP : u;
  const a = Math.abs(d), edge = HALF + (d > 0 ? layby(s) * 5 : 0);
  if (d > 12 && paddy(s, d) > 0.5) return 2;
  return Math.max(1 - smooth(edge + 0.6, edge + 2.8, a), village(s) * smooth(6, 9, d) * (1 - smooth(34, 44, d)) * 0.9, d < 0 ? smooth(32, 40, a) * (1 - smooth(84, 90, a)) : 0);
}
/** Height at a world position near the road (approximate inverse of pointAt). */
export function worldGround(x: number, z: number): number {
  let s = clamp(-z, 0, ROUTE.extent), d = x - fx(s);
  for (let i = 0; i < 4; i++) { const p = pointAt(s, d), k = Math.hypot(1, dfx(s)); s += -(z - p.z) * 0.9 / k; d += (x - p.x) * 0.9 / Math.max(0.6, 1); }
  const a = Math.abs(d), edge = HALF + (d > 0 ? layby(s) * 5 : 0);
  return a < edge ? fy(s) : ground(s, d);
}

import { fbm } from './noise.ts';
/** Sculpted stone hands that carry the sky bridge of Bà Nà, modelled for the game as blended limbs. No graphics here, so tests can measure them.
 *  Local axes: x across the bridge (fingers on +x, thumb on −x), y up from the deck, z along the bridge. */
type Joint = [x: number, y: number, z: number, r: number];
const FINGERS: Joint[][] = [
  [[1.6, -4.6, -3.3, 1.5], [4.6, -2.2, -4.0, 1.25], [5.3, 1.2, -4.3, 1.02], [5.2, 4.1, -4.4, 1.0], [4.7, 6.1, -4.4, 0.8]],
  [[1.9, -4.7, -1.1, 1.55], [5.0, -2.1, -1.4, 1.3], [5.8, 1.9, -1.5, 1.08], [5.7, 5.5, -1.5, 1.05], [5.1, 7.9, -1.5, 0.84]],
  [[1.8, -4.7, 1.2, 1.5], [4.9, -2.2, 1.2, 1.26], [5.6, 1.7, 1.3, 1.05], [5.5, 5.0, 1.35, 1.02], [4.9, 7.2, 1.4, 0.8]],
  [[1.4, -4.9, 3.2, 1.4], [4.4, -2.6, 3.8, 1.12], [5.0, 0.6, 4.1, 0.92], [4.9, 3.0, 4.2, 0.9], [4.5, 4.7, 4.3, 0.7]],
];
const THUMB: Joint[] = [[-1.2, -5.4, -1.2, 2.1], [-4.4, -3.6, -2.4, 1.75], [-5.5, -0.4, -2.9, 1.35], [-5.4, 2.9, -3.1, 1.32], [-4.9, 5.2, -3.1, 1.0]];
const PALM: Joint[] = [[1.6, -5.0, -2.2, 1.9], [0.4, -5.8, 0, 2.2], [1.2, -5.2, 2.4, 1.8], [-1.6, -6.2, 0.8, 2.3], [-3.4, -9.5, 1.6, 2.5], [-5.6, -14, 2.6, 2.7], [-7.4, -20, 3.4, 3.0]];
const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - (h * h * k) / 4; };
function limb(js: Joint[], x: number, y: number, z: number): number {
  let d = 1e9; for (let i = 1; i < js.length; i++) { const a = js[i - 1]!, b = js[i]!, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz))); d = smin(d, Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) - (a[3] + (b[3] - a[3]) * t), 0.35); } return d;
}
/** Distance to the stone (negative inside). */
export function handField(x: number, y: number, z: number): number {
  let f = 1e9; for (const j of FINGERS) f = smin(f, limb(j, x, y, z), 0.3);
  const d = smin(smin(f, limb(PALM, x, y, z), 1.1), limb(THUMB, x, y, z), 0.9); return d > 1 ? d : d + (fbm(x * 0.7 + 5, y * 0.7 + z * 0.9, 4) - 0.5) * 0.3 + Math.max(0, 0.04 - Math.abs(Math.sin(y * 1.9 + z * 0.3)) * 0.25) * (y > 0 ? 1 : 0);
}
/** Surface mesh of a distance field (naive surface nets): one vertex per cell the surface passes through. */
export function surface(f: (x: number, y: number, z: number) => number, min: [number, number, number], max: [number, number, number], s: number): { p: number[]; n: number[]; i: number[] } {
  const N = [0, 1, 2].map((a) => Math.ceil((max[a]! - min[a]!) / s) + 1) as [number, number, number], [X, Y, Z] = N, V = new Float32Array(X * Y * Z), at = (i: number, j: number, k: number): number => i + X * (j + Y * k);
  for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) V[at(i, j, k)] = f(min[0] + i * s, min[1] + j * s, min[2] + k * s);
  const id = new Int32Array(V.length).fill(-1), p: number[] = [], n: number[] = [], I: number[] = [];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; for (let e = 0; e < 8; e++) for (const b of [1, 2, 4]) { if (e & b) continue; const g = e | b, a0 = V[at(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))]!, a1 = V[at(i + (g & 1), j + ((g >> 1) & 1), k + (g >> 2))]!; if (a0 < 0 === a1 < 0) continue; const t = a0 / (a0 - a1); c++; x += (e & 1) + (b === 1 ? t : 0); y += ((e >> 1) & 1) + (b === 2 ? t : 0); z += (e >> 2) + (b === 4 ? t : 0); }
    if (!c) continue; id[at(i, j, k)] = p.length / 3; const P = [min[0] + (i + x / c) * s, min[1] + (j + y / c) * s, min[2] + (k + z / c) * s] as [number, number, number], h = 0.12, g = [0, 1, 2].map((a) => { const u = [...P] as typeof P, v = [...P] as typeof P; u[a]! += h; v[a]! -= h; return f(...u) - f(...v); }), l = Math.hypot(...g) || 1; p.push(...P); n.push(g[0]! / l, g[1]! / l, g[2]! / l);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const v = V[at(i, j, k)]! < 0;
    if (v !== V[at(i + 1, j, k)]! < 0) quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j, k)]!, id[at(i, j - 1, k)]!, !v);
    if (v !== V[at(i, j + 1, k)]! < 0) quad(id[at(i - 1, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, id[at(i, j, k - 1)]!, !v);
    if (v !== V[at(i, j, k + 1)]! < 0) quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, id[at(i - 1, j, k)]!, !v); }
  return { p, n, i: I };
}

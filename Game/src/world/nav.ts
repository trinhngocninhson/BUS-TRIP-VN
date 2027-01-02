import { clamp } from './noise.ts';
export type Ground = (x: number, z: number, y: number) => number | null;
export interface Aim { x: number; z: number; left: number; tight: boolean }
export interface Area { x0: number; x1: number; z0: number; z1: number }
const C = 0.6, S2 = Math.SQRT2;
/** Walking routes over whatever `ground` says can be walked on: a 0.6 m grid, sampled once, with one distance field per destination.
 *  People follow the field round railings, statues and cliffs and down the real stairs instead of cutting straight across. */
export class Nav {
  readonly w: number; readonly h: number; private y: Float32Array; private fields = new Map<string, Float32Array>();
  constructor(private ground: Ground, private a: Area) {
    this.w = Math.ceil((a.x1 - a.x0) / C) + 1; this.h = Math.ceil((a.z1 - a.z0) / C) + 1; this.y = new Float32Array(this.w * this.h);
    for (let j = 0, o = 0; j < this.h; j++) for (let i = 0; i < this.w; i++, o++) this.y[o] = ground(a.x0 + i * C, a.z0 + j * C, 50) ?? NaN;
  }
  private cell(x: number, z: number): number { const i = Math.round((x - this.a.x0) / C), j = Math.round((z - this.a.z0) / C); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  /** Index of a position in a distance field. */
  index(x: number, z: number): number { return this.cell(x, z); }
  private at(c: number): { x: number; z: number } { return { x: this.a.x0 + (c % this.w) * C, z: this.a.z0 + Math.floor(c / this.w) * C }; }
  private ok(c: number): boolean { return c >= 0 && !Number.isNaN(this.y[c]!); }
  /** Nearest walkable cell centre; with `to`, only cells from which that field's destination can be reached. */
  snap(x: number, z: number, to?: Float32Array, max = 30): { x: number; z: number } | null {
    const good = (c: number): boolean => this.ok(c) && (!to || to[c]! < Infinity), c0 = this.cell(x, z); if (good(c0)) return { x, z };
    const ci = Math.round((x - this.a.x0) / C), cj = Math.round((z - this.a.z0) / C); let best = -1, bd = Infinity;
    for (let r = 1; r <= max / C && (best < 0 || r * r <= bd); r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r) { const a = ci + i, b = cj + j; if (a < 0 || b < 0 || a >= this.w || b >= this.h) continue; const c = b * this.w + a, d = i * i + j * j; if (d < bd && good(c)) { bd = d; best = c; } }
    return best < 0 ? null : this.at(best);
  }
  /** Walking distance from every cell to (x, z); Infinity where there is no way. The last few destinations are kept. */
  field(x: number, z: number): Float32Array {
    const s = this.snap(x, z), key = s ? String(this.cell(s.x, s.z)) : 'none', hit = this.fields.get(key); if (hit) { this.fields.delete(key); this.fields.set(key, hit); return hit; }
    const n = this.w * this.h, d = new Float32Array(n).fill(Infinity), W = this.w, Y = this.y;
    if (s) { // Dijkstra with a binary heap
      const heap: number[] = [], key2: number[] = []; const push = (c: number, v: number): void => { let i = heap.length; heap.push(c); key2.push(v); while (i) { const p = (i - 1) >> 1; if (key2[p]! <= v) break; heap[i] = heap[p]!; key2[i] = key2[p]!; i = p; } heap[i] = c; key2[i] = v; };
      const pop = (): [number, number] => { const c = heap[0]!, v = key2[0]!, lc = heap.pop()!, lv = key2.pop()!, m = heap.length; if (m) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= m) break; if (k + 1 < m && key2[k + 1]! < key2[k]!) k++; if (key2[k]! >= lv) break; heap[i] = heap[k]!; key2[i] = key2[k]!; i = k; } heap[i] = lc; key2[i] = lv; } return [c, v]; };
      const c0 = this.cell(s.x, s.z); d[c0] = 0; push(c0, 0);
      while (heap.length) { const [c, v] = pop(); if (v > d[c]!) continue; const i = c % W, j = (c / W) | 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if ((!a && !b) || i + a < 0 || i + a >= W || j + b < 0 || j + b >= this.h) continue; const e = c + b * W + a; if (Number.isNaN(Y[e]!) || Math.abs(Y[e]! - Y[c]!) > 0.55) continue;
          if (a && b && (Number.isNaN(Y[c + a]!) || Number.isNaN(Y[c + b * W]!))) continue; // no squeezing past corners
          let near = 0; if (i + a > 0 && Number.isNaN(Y[e - 1]!)) near++; if (i + a < W - 1 && Number.isNaN(Y[e + 1]!)) near++; const q = Math.fround(v + C * (a && b ? S2 : 1) * (near ? 1.35 : 1)); if (q < d[e]!) { d[e] = q; push(e, q); } } } }
    this.fields.set(key, d); if (this.fields.size > 48) this.fields.delete(this.fields.keys().next().value!); return d;
  }
  /** Nothing in the way and no drop on the straight line between two points, with `elbow` metres to spare on both sides. */
  clear(x0: number, z0: number, x1: number, z1: number, elbow = 0.12): boolean {
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(l / 0.15)), sx = l ? (-(z1 - z0) / l) * elbow : 0, sz = l ? ((x1 - x0) / l) * elbow : 0; let y = NaN;
    for (let k = 1; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n, v = this.ground(x, z, 50); if (v === null || Math.abs(v - y) > 0.35 || this.ground(x + sx, z + sz, 50) === null || this.ground(x - sx, z - sz, 50) === null) return false; y = v; }
    return true;
  }
  /** Where to head now on the way to the field's destination, and the walking distance left. Null when there is no way from here.
   *  `tight`: a short step past an obstacle that has to be finished before choosing again. */
  next(f: Float32Array, x: number, z: number): Aim | null {
    const s = this.snap(x, z, f, 6); if (!s) return null; let c = this.cell(s.x, s.z); const left = f[c]!, own = this.at(c), way: number[] = [];
    while (way.length < 14 && f[c]! > 0) {
      const i = c % this.w, j = (c / this.w) | 0; let n = c; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (i + a < 0 || i + a >= this.w || j + b < 0 || j + b >= this.h) continue; const e = c + b * this.w + a; if (f[e]! < f[n]! && Math.abs(this.y[e]! - this.y[c]!) <= 0.55 && (!(a && b) || (this.ok(c + a) && this.ok(c + b * this.w)))) n = e; }
      if (n === c) break; way.push((c = n));
    }
    for (const k of [13, 9, 6, 4, 2, 1, 0]) if (k < way.length) { const p = this.at(way[k]!); if (this.clear(x, z, p.x, p.z)) return { ...p, left, tight: false }; } // as far along the way as one can see
    if (way.length) { const p = this.at(way[0]!); if (this.clear(x, z, p.x, p.z, 0) || Math.hypot(own.x - x, own.z - z) < 0.08) return { ...p, left, tight: true }; }
    return { ...own, left, tight: true }; // blocked: first to the middle of this cell
  }
  /** Next heading for somebody at `p` who wants to stand at `to`; `hub` is a shared destination close to it, so that a group needs one field. */
  aim(p: { x: number; z: number }, to: { x: number; z: number }, hub: { x: number; z: number }): Aim | null {
    const d = Math.hypot(to.x - p.x, to.z - p.z), straight = { x: to.x, z: to.z, left: d, tight: false }; if (this.clear(p.x, p.z, to.x, to.z) || (d < 0.9 && this.clear(p.x, p.z, to.x, to.z, 0))) return straight;
    const a = this.next(this.field(hub.x, hub.z), p.x, p.z); if (a && a.left > 4) return a; const b = this.next(this.field(to.x, to.z), p.x, p.z); return b && b.left < 0.1 ? straight : b;
  }
  /** `n` standing places near (x, z), `gap` apart, each reachable: the wanted places where possible, else the closest free ones. */
  places(want: { x: number; z: number }[], f: Float32Array, keep: { x: number; z: number; r: number }, gap = 0.72): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [], free = (p: { x: number; z: number }): boolean => Math.hypot(p.x - keep.x, p.z - keep.z) > keep.r && out.every((o) => Math.hypot(o.x - p.x, o.z - p.z) >= gap);
    const good = (p: { x: number; z: number }): boolean => { const c = this.cell(p.x, p.z); return this.ok(c) && this.ground(p.x, p.z, 50) !== null && f[c]! < 25 && f[c]! < Math.hypot(p.x - keep.x, p.z - keep.z) * 1.6 + 1.5; };
    let spare: { x: number; z: number; d: number }[] | null = null;
    for (const p of want) { if (good(p) && free(p)) { out.push(p); continue; }
      spare ??= [...f].flatMap((d, c) => (d < 25 ? [{ ...this.at(c), d }] : [])).sort((a, b) => a.d - b.d); const q = spare.find(free); out.push(q ? { x: q.x, z: q.z } : { x: clamp(p.x, this.a.x0, this.a.x1), z: p.z }); }
    return out;
  }
}

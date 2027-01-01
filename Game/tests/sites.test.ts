import { describe, expect, it } from 'vitest';
import { Nav } from '../src/world/nav.ts';
import { handField } from '../src/world/sculpt.ts';
import { landAt, SITES, walkAt, type Plan } from '../src/world/siteLayout.ts';
describe('walking routes', () => {
  // Stairs between two levels with a wall beside them, like the temple stairs: the straight line leads over thin air.
  const g = (x: number, z: number): number | null => (z > 10 ? (Math.abs(x) < 10 ? 0 : null) : z > -10 ? (Math.abs(x) < 2 ? (z - 10) * 0.45 : null) : z > -30 && Math.abs(x) < 15 ? -9 : null), nav = new Nav(g, { x0: -16, x1: 16, z0: -31, z1: 25 });
  it('go round through the stairs, never through the air', () => {
    const f = nav.field(12, -14); let p = { x: -8, z: 14 }, steps = 0, len = 0;
    while (Math.hypot(p.x - 12, p.z + 14) > 0.5 && steps++ < 3000) { const n = nav.next(f, p.x, p.z)!, d = Math.hypot(n.x - p.x, n.z - p.z), s = Math.min(d, 0.06); if (d > 0) p = { x: p.x + ((n.x - p.x) / d) * s, z: p.z + ((n.z - p.z) / d) * s }; len += s; expect([[0, 0], [0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].some(([a, b]) => g(p.x + a!, p.z + b!) !== null), `${p.x},${p.z}`).toBe(true); } // may brush an edge by a hand's breadth: real edges keep 15 cm in hand
    expect(Math.hypot(p.x - 12, p.z + 14)).toBeLessThan(0.6); expect(len).toBeLessThan(50);
  });
  it('gives everybody a separate, reachable place even in the middle of the stairs', () => {
    const f = nav.field(0, 0), want = Array.from({ length: 20 }, (_, k) => ({ x: ((k % 5) - 2) * 0.85, z: -2.2 - Math.floor(k / 5) })), q = nav.places(want, f, { x: 0, z: 0, r: 1.1 });
    q.forEach((a, i) => { expect(g(a.x, a.z)).not.toBeNull(); q.forEach((b, j) => { if (j > i) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.6); }); });
  });
  it('reports no way instead of walking through a wall', () => { const n = new Nav((x) => (Math.abs(x) < 1 ? null : 0), { x0: -9, x1: 9, z0: -9, z1: 9 }); expect(n.next(n.field(6, 0), -6, 0)).toBeNull(); });
});
describe('stone hands of Bà Nà', () => {
  it('hold the bridge without reaching into the way of walkers', () => { for (let x = -2.9; x <= 2.9; x += 0.2) for (let z = -7; z <= 7; z += 0.25) for (let y = -0.3; y <= 9; y += 0.3) expect(handField(x, y, z), `${x},${y},${z}`).toBeGreaterThan(0); });
  it('rise above the railing on both sides', () => { expect(handField(5.5, 5, -1.5)).toBeLessThan(0); expect(handField(-5.3, 3.5, -3)).toBeLessThan(0); });
});
describe.each(Object.values(SITES))('site $id', (s: Plan) => {
  const nav = new Nav((x, z) => walkAt(s, x, z), s.area), home = nav.field(2, 60);
  it('every sight, sign and waypoint can be reached on foot from the bus', () => {
    for (const [i, w] of s.waypoints.entries()) { const p = nav.snap(w.x, w.z, home, 1.2); expect(p, `điểm ${i}`).not.toBeNull(); for (const n of w.next) expect(s.waypoints[n], `${i}→${n}`).toBeDefined(); }
    for (const i of s.infos) expect(nav.snap(i.x, i.z, home, 2.5), i.id).not.toBeNull(); expect(nav.snap(s.photo[0], s.photo[1], home, 0.9)).not.toBeNull();
  });
  it('a group called together anywhere runs there without wandering, whatever its pace', () => {
    for (const spot of s.waypoints.slice(1)) { // the same stepping rules as PassengerManager.go
      const c = nav.snap(spot.x, spot.z, home)!, f = nav.field(c.x, c.z), want = Array.from({ length: 10 }, (_, k) => ({ x: c.x + ((k % 5) - 2) * 0.85, z: c.z - 2.2 - Math.floor(k / 5) })), q = nav.places(want, f, { x: c.x, z: c.z, r: 1.1 });
      for (const [i, from] of [s.waypoints[0]!, s.waypoints.at(-1)!, s.waypoints[Math.floor(s.waypoints.length / 2)]!].entries()) for (const v of [1.3, 3.9]) {
        const to = q[i * 3]!, a0 = nav.snap(from.x + 0.3, from.z + 0.2, home)!, p = { ...a0 }, need = f[nav.index(p.x, p.z)]!; let aim = null as ReturnType<Nav['aim']>, t = 0, len = 0;
        for (let k = 0; k < (need / v + 12) * 30 && Math.hypot(p.x - to.x, p.z - to.z) > 0.12; k++) { if ((t -= 1 / 30) <= 0 || !aim || Math.hypot(aim.x - p.x, aim.z - p.z) < (aim.tight ? 0.05 : 0.35)) { aim = nav.aim(p, to, c); t = aim?.tight ? 1.2 : 0.4; } if (!aim) break; const d = Math.hypot(aim.x - p.x, aim.z - p.z), st = Math.min(d, v / 30); if (d > 0) { p.x += ((aim.x - p.x) / d) * st; p.z += ((aim.z - p.z) / d) * st; } len += st; }
        expect(Math.hypot(p.x - to.x, p.z - to.z), `${from.x},${from.z} → ${to.x.toFixed(1)},${to.z.toFixed(1)} @${v}`).toBeLessThan(0.13); expect(len).toBeLessThan(need * 1.15 + 6);
      }
    }
  }, 60000);
  it('paths never jump in height, sink under the land or under water', () => {
    for (let x = s.area.x0; x < s.area.x1; x += 0.5) for (let z = s.area.z0; z < s.area.z1; z += 0.5) { const y = walkAt(s, x, z); if (y === null) continue; if (s.water !== null) expect(y).toBeGreaterThan(s.water);
      for (const [a, b] of [[0.5, 0], [0, 0.5]] as const) { const q = walkAt(s, x + a, z + b); if (q !== null) expect(Math.abs(q - y), `${x},${z}`).toBeLessThan(0.5); } expect(landAt(s, x, z).y, `đất ${x},${z}`).toBeLessThan(y + 0.35); }
  });
});

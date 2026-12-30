import { describe, expect, it } from 'vitest';
import { SceneCoordinator, type SceneHooks } from '../src/core/coordinator.ts';
import { Driver } from '../src/vehicle/driver.ts';
import { curvature, fx, fy, dfy, ground, HALF, laneOffset, layby, LOOP, pointAt, STOP, worldGround } from '../src/world/routePath.ts';
import { ROUTE } from '../../Shared/route.ts';
import { VEHICLES } from '../../Shared/vehicles.ts';

function hooks(o: { failDest?: number; hangDest?: boolean; failRoad?: number } = {}) {
  const st = { road: 0, dest: 0, black: 1, maxWorlds: 0, exposed: false, states: [] as string[], checkpoints: 0 }; let fd = o.failDest ?? 0, fr = o.failRoad ?? 0;
  const chk = (): void => { st.maxWorlds = Math.max(st.maxWorlds, st.road + st.dest); if (st.black < 1) st.exposed = true; };
  const h: SceneHooks = { fade: async (v) => { st.black = v; }, loading: () => {}, prepareDestination: async () => {}, saveCheckpoint: () => { st.checkpoints++; }, saveVisit: () => {}, unloadRoad: () => { chk(); st.road = 0; }, unloadDestination: () => { chk(); st.dest = 0; },
    loadDestination: async (_p, sig) => { chk(); if (o.hangDest) await new Promise((_r, j) => sig.addEventListener('abort', () => j(new Error('x')))); if (fd-- > 0) throw new Error('hỏng'); st.dest++; chk(); }, loadRoad: async () => { chk(); if (fr-- > 0) throw new Error('hỏng'); st.road++; chk(); },
    validateDestination: () => null, validateRoad: () => null, placeAtDestination: () => {}, restoreBus: () => {}, onDestinationActive: () => {}, onRoadActive: () => {}, state: (s) => { st.states.push(s); } };
  return { h, st };
}
const opt = { timeoutMs: 60, retries: 1, backoffMs: 1 };
describe('scene coordinator', () => {
  it('TEST-036/037/039 full round trip: one world at a time, always black while switching', async () => {
    const { h, st } = hooks(), c = new SceneCoordinator(h, opt); await c.boot(); expect(await c.toDestination('X')).toBe(true); expect([st.road, st.dest]).toEqual([0, 1]); expect(await c.toRoad()).toBe(true);
    expect([st.road, st.dest, st.maxWorlds, st.exposed, st.checkpoints]).toEqual([1, 0, 1, false, 1]); expect(c.state).toBe('ROAD_DRIVING');
    expect(st.states.filter((s) => s.startsWith('UNLOAD'))).toEqual(['UNLOAD_ROAD_WORLD', 'UNLOAD_DESTINATION_WORLD']);
  });
  it('retries once, then succeeds', async () => { const { h, st } = hooks({ failDest: 1 }), c = new SceneCoordinator(h, opt); await c.boot(); expect(await c.toDestination('X')).toBe(true); expect(st.dest).toBe(1); });
  it('TEST-040 timeout or failure returns to the road world', async () => { for (const o of [{ failDest: 9 }, { hangDest: true }]) { const { h, st } = hooks(o), c = new SceneCoordinator(h, opt); await c.boot(); expect(await c.toDestination('X')).toBe(false); expect([st.road, st.dest]).toEqual([1, 0]); expect(c.world).toBe('road'); expect(st.black).toBe(0); } });
  it('failed return stays black and can be retried', async () => { const { h, st } = hooks(), c = new SceneCoordinator(h, opt); await c.boot(); await c.toDestination('X'); const real = h.loadRoad; h.loadRoad = async () => { throw new Error('x'); }; expect(await c.toRoad()).toBe(false); expect(st.black).toBe(1); h.loadRoad = real; expect(await c.toRoad()).toBe(true); });
  it('ignores overlapping requests', async () => { const { h, st } = hooks(), c = new SceneCoordinator(h, opt); await c.boot(); const r = await Promise.all([c.toDestination('X'), c.toDestination('X')]); expect(r.sort()).toEqual([false, true]); expect(st.dest).toBe(1); });
});
describe('driver & route', () => {
  const inp = { go: true, doorsClosed: true, emergency: false, paused: false, maxSpeed: 15.3, wet: 0, leadGap: 999, leadSpeed: 0 };
  it('TEST-005/006 drives continuously and stops exactly at the stop, then at the end', () => {
    const d = new Driver(); let arrivals = 0, maxJump = 0, maxLat = 0; d.onArrive = () => { arrivals++; };
    for (const target of [STOP.s, ROUTE.endS]) { d.depart(); const n = arrivals; for (let i = 0; i < 60 * 900 && arrivals === n; i++) { const s = d.s; d.update(1 / 60, inp); maxJump = Math.max(maxJump, d.s - s); maxLat = Math.max(maxLat, d.speed ** 2 * Math.abs(curvature(d.s))); } expect(arrivals).toBe(n + 1); expect(Math.abs(d.s - target)).toBeLessThan(0.6); expect(d.speed).toBe(0); }
    expect(maxJump).toBeLessThan(0.3); expect(maxLat).toBeLessThan(2.4);
  });
  it('never moves with doors open; emergency stop works; keeps distance', () => {
    const d = new Driver(); d.depart(); for (let i = 0; i < 300; i++) d.update(1 / 60, { ...inp, doorsClosed: false }); expect(d.s).toBe(ROUTE.startS);
    for (let i = 0; i < 1200; i++) d.update(1 / 60, inp); expect(d.speed).toBeGreaterThan(5); let t = 0; while (d.speed > 0 && t < 10) { d.update(1 / 60, { ...inp, emergency: true }); t += 1 / 60; } expect(t).toBeLessThan(5);
    for (let i = 0; i < 1800; i++) d.update(1 / 60, { ...inp, leadGap: 4, leadSpeed: 0 }); expect(d.speed).toBeLessThan(0.6);
  });
  it('road is drivable: gentle grade, sane curves, lane kept right, ground meets road', () => {
    for (let s = 0; s < ROUTE.length; s += 5) { expect(Math.abs(dfy(s))).toBeLessThan(0.09); expect(Math.abs(curvature(s))).toBeLessThan(1 / 60); expect(laneOffset(s)).toBeGreaterThan(1.2); const e = ground(s, -HALF); expect(Math.abs(e - fy(s))).toBeLessThan(0.3); }
    const p = pointAt(1000, 3); expect(Math.abs(worldGround(p.x, p.z) - fy(1000))).toBeLessThan(0.1);
  });
  it('vehicle layouts are unique and inside the body', () => { for (const v of VEHICLES) { expect(new Set(v.seats.map((s) => s.id)).size).toBe(v.seats.length); expect(v.seats.length).toBeLessThanOrEqual(40); for (const s of v.seats) { expect(Math.abs(s.x)).toBeLessThan(v.width / 2 - 0.2); expect(Math.abs(s.z)).toBeLessThan(v.length / 2 - 0.3); } } });
  it('the road is a closed loop: one lap later is the same place, with no step at the seam', () => {
    expect(ROUTE.endS - ROUTE.startS).toBe(LOOP);
    for (let q = 0; q < LOOP; q += 37) { expect(fx(q + LOOP)).toBeCloseTo(fx(q), 6); expect(fy(q + LOOP)).toBeCloseTo(fy(q), 6); expect(layby(q + LOOP)).toBeCloseTo(layby(q), 6); for (const d of [-60, -9, 0, 9, 40]) expect(ground(q + LOOP, d)).toBeCloseTo(ground(q, d), 6); }
    for (const d of [-200, -60, -20, 0, 8, 30, 120, 260]) { let seam = 0, rest = 0; for (let q = 0; q < LOOP; q += 1) { const v = Math.abs(ground(q + 1, d) - ground(q, d)); if (q > LOOP - 170) seam = Math.max(seam, v); else rest = Math.max(rest, v); } expect(seam).toBeLessThanOrEqual(rest); } // no steeper than terrain elsewhere
    expect(layby(ROUTE.endS)).toBeCloseTo(layby(ROUTE.startS), 6); // the return stop is the departure lay-by
  });
});

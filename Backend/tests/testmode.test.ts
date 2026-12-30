import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { LiveEvent, Snapshot } from '../../Shared/contracts/index.ts';
import { startServer } from '../src/server.ts';
import type { Ports } from '../src/api/commands.ts';

const ports: Ports = { connect: async () => {}, disconnect: async () => {}, update: async () => null, openFolder: async () => {}, devMode: false };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('test mode', () => {
  it('keeps test data apart from live data, simulates viewers, persists the mode', async () => {
    const dataDir = join(mkdtempSync(join(tmpdir(), 'bt-')), 'data');
    let s = await startServer({ dataDir, webDir: dataDir, port: 0, version: '1', ports });
    const post = async (cmd: string, args?: unknown) => { const r = await fetch(`http://127.0.0.1:${s.port}/api/cmd`, { method: 'POST', headers: { 'x-session-token': s.token }, body: JSON.stringify({ cmd, args }) }); return { status: r.status, body: (await r.json()) as { error?: string } }; };
    const state = async () => (await (await fetch(`http://127.0.0.1:${s.port}/api/state`, { headers: { 'x-session-token': s.token } })).json()) as Snapshot;

    expect((await state()).mode).toBe('live');
    expect((await post('test.simStart', { viewers: 3, perMinute: 600, gifts: true })).status).toBe(400); // test mode only
    await post('passenger.add', { name: 'Khách thật' }); await post('settings.update', { visitSeconds: 300 });

    expect((await post('mode.set', { mode: 'test' })).status).toBe(200);
    let st = await state(); expect(st.mode).toBe('test'); expect(st.passengers).toHaveLength(0); expect(st.settings.visitSeconds).toBe(300);

    expect((await post('test.simStart', { viewers: 4, perMinute: 600, gifts: false })).status).toBe(200);
    for (let i = 0; i < 100 && (await state()).passengers.length < 4; i++) await wait(100); // joins are staggered ~0.45 s apart
    st = await state(); expect(st.sim.running).toBe(true); expect(st.passengers.length).toBe(4);
    expect(st.passengers.every((p) => p.source === 'SIMULATOR' && p.name.includes('(thử)'))).toBe(true);
    expect((await post('test.preflight')).body.error).toMatch(/game/); // needs the game window

    await post('mode.set', { mode: 'live' });
    st = await state(); expect(st.mode).toBe('live'); expect(st.sim.running).toBe(false);
    expect(st.passengers.map((p) => p.name)).toEqual(['Khách thật']);
    expect(s.engine.db.get<{ n: number }>("SELECT COUNT(*) n FROM users WHERE source='SIMULATOR'")!.n).toBe(0);

    await post('mode.set', { mode: 'test' }); expect((await state()).passengers).toHaveLength(4); // test data kept
    await s.close();
    s = await startServer({ dataDir, webDir: dataDir, port: 0, version: '1', ports });
    expect((await state()).mode).toBe('test'); // remembered after restart
    expect((await post('test.reset')).status).toBe(200);
    st = await state(); expect(st.mode).toBe('test'); expect(st.passengers).toHaveLength(0);
    await post('mode.set', { mode: 'live' }); expect((await state()).passengers).toHaveLength(1);
    await s.close();
  }, 30000); // starts and restarts a real server several times; slow on a busy CPU
  it('never lets simulator events reach LIVE data, even when they are still queued at the switch', async () => {
    const dataDir = join(mkdtempSync(join(tmpdir(), 'bt-')), 'data'), s = await startServer({ dataDir, webDir: dataDir, port: 0, version: '1', ports });
    const post = (cmd: string, args?: unknown) => fetch(`http://127.0.0.1:${s.port}/api/cmd`, { method: 'POST', headers: { 'x-session-token': s.token }, body: JSON.stringify({ cmd, args }) });
    const sim = (i: number): LiveEvent => ({ v: 1, id: `simulator:q${i}`, kind: 'comment', source: 'SIMULATOR', reliability: 'HIGH', timestamp: Date.now(), actor: { id: `sim-${i}`, name: `Ảo ${i} (thử)` }, text: 'LÊN XE' });
    await post('mode.set', { mode: 'test' });
    for (let i = 0; i < 40; i++) s.ingest(sim(i)); // more than one drain tick holds
    await post('mode.set', { mode: 'live' });
    const n = (): number => s.engine.db.get<{ n: number }>("SELECT COUNT(*) n FROM users WHERE source='SIMULATOR'")!.n;
    expect(s.mode).toBe('live'); expect(n()).toBe(0);
    s.ingest(sim(99)); await wait(300); expect(n()).toBe(0); // a stray one after the switch is dropped too
    await post('mode.set', { mode: 'test' }); expect(n()).toBe(40); // the queued ones landed in TEST data
    await s.close();
  }, 20000);
});

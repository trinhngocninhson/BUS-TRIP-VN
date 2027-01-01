import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import type { Snapshot } from '../../Shared/contracts/index.ts';
import { OPEN_DESTINATIONS } from '../../Shared/route.ts';
import { startServer } from '../src/server.ts';
import { ACHIEVEMENTS, QUIZ } from '../src/services/content.ts';
import { MIGRATIONS } from '../src/database/migrations.ts';
import type { Ports } from '../src/api/commands.ts';

const ports: Ports = { connect: async () => {}, disconnect: async () => {}, update: async () => null, openFolder: async () => {}, devMode: false };
const open = async () => {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'bt-')), 'data'), s = await startServer({ dataDir, webDir: dataDir, port: 0, version: '1', ports }), h = { 'x-session-token': s.token }, url = `http://127.0.0.1:${s.port}/api/`;
  return { s, dataDir, cmd: async (cmd: string, args: unknown = {}) => (await fetch(`${url}cmd`, { method: 'POST', headers: h, body: JSON.stringify({ cmd, args }) })).status, snap: async () => (await (await fetch(`${url}state`, { headers: h })).json()) as Snapshot };
};
it('takes the trip waiting at the station to the chosen site, now and on the next trips', async () => {
  const { s, cmd, snap } = await open();
  expect((await snap()).trip).toMatchObject({ destinationId: 'thach_long', status: 'boarding' });
  expect(await cmd('settings.update', { destinationId: 'hoi_an' })).toBe(200);
  expect((await snap()).trip).toMatchObject({ destinationId: 'hoi_an', name: 'Chuyến đi Phố cổ Hội An', destination: 'Phố cổ Hội An – Đà Nẵng' });
  expect(await cmd('settings.update', { destinationId: 'Huế' })).toBe(400); // no world for it yet
  expect(await cmd('trip.create', { vehicleId: 'coach', vipSeats: 0 })).toBe(200); expect((await snap()).trip.destinationId).toBe('hoi_an');
  await s.close();
}, 20000);
it('a confirmed vote sets the destination', async () => {
  const { s, cmd, snap } = await open();
  expect(await cmd('vote.start', { title: 'Đi đâu?', destinationIds: ['trang_an', 'sa_vi'], seconds: 60 })).toBe(200); expect(await cmd('vote.close')).toBe(200); expect(await cmd('vote.confirm', { code: '2' })).toBe(200);
  expect(await snap()).toMatchObject({ trip: { destinationId: 'sa_vi' }, settings: { destinationId: 'sa_vi' }, vote: { status: 'confirmed' } }); await s.close();
}, 20000);
it('every open destination has a passport stamp and quiz questions', () => { for (const d of OPEN_DESTINATIONS) { expect(ACHIEVEMENTS.some((a) => a.id === d.id), d.id).toBe(true); expect(QUIZ.filter((q) => q.at === d.id).length, d.id).toBeGreaterThanOrEqual(3); } });
it('data from an earlier version keeps its trips, which went to the temple', () => {
  const db = new DatabaseSync(':memory:'); for (const m of MIGRATIONS.slice(0, -1)) db.exec(m); db.exec('PRAGMA foreign_keys=OFF'); db.exec("INSERT INTO trips(name,route_id,vehicle_id,vip_seats,status,created_at) VALUES('cũ','r','coach',0,'boarding',1)"); db.exec(MIGRATIONS.at(-1)!);
  expect(db.prepare('SELECT destination_id d FROM trips').get()).toMatchObject({ d: 'thach_long' }); db.close();
});

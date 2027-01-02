import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { Snapshot } from '../../Shared/contracts/index.ts';
import { BUS_STATIONS, stationById } from '../../Shared/route.ts';
import { startServer } from '../src/server.ts';
import type { Ports } from '../src/api/commands.ts';

const ports: Ports = { connect: async () => {}, disconnect: async () => {}, update: async () => null, openFolder: async () => {}, devMode: false };

it('stores the bus station and trip speed chosen by the admin, and rejects other values', async () => {
  const dataDir = join(mkdtempSync(join(tmpdir(), 'bt-')), 'data'), s = await startServer({ dataDir, webDir: dataDir, port: 0, version: '1', ports });
  const post = async (args: unknown) => (await fetch(`http://127.0.0.1:${s.port}/api/cmd`, { method: 'POST', headers: { 'x-session-token': s.token }, body: JSON.stringify({ cmd: 'settings.update', args }) })).status;
  const settings = async () => ((await (await fetch(`http://127.0.0.1:${s.port}/api/state`, { headers: { 'x-session-token': s.token } })).json()) as Snapshot).settings;
  expect((await settings()).stationId).toBe('thai_nguyen'); expect((await settings()).tripSpeed).toBe(1);
  expect(await post({ stationId: 'giap_bat', tripSpeed: 1.5 })).toBe(200);
  expect(await settings()).toMatchObject({ stationId: 'giap_bat', tripSpeed: 1.5 });
  expect(await post({ tripSpeed: 4 })).toBe(400); expect(await post({ stationId: 'nowhere' })).toBe(400);
  expect(await settings()).toMatchObject({ stationId: 'giap_bat', tripSpeed: 1.5 });
  expect(stationById('nowhere').id).toBe(BUS_STATIONS[0].id);
  await s.close();
}, 20000);

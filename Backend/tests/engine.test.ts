import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import type { LiveEvent } from '../../Shared/contracts/index.ts';
import { Db } from '../src/database/db.ts';
import { Engine } from '../src/services/engine.ts';
import { AvatarCache } from '../src/services/avatars.ts';
import { startServer } from '../src/server.ts';
import { runCommand, type Ports } from '../src/api/commands.ts';

let dir: string, db: Db, e: Engine, clock: number, n = 0;
const ports: Ports = { connect: async () => {}, disconnect: async () => {}, update: async () => null, openFolder: async () => {}, devMode: false };
const say = (name: string, text: string, id = `c${n++}`): LiveEvent => ({ v: 1, id, kind: 'comment', source: 'MANUAL', reliability: 'HIGH', timestamp: 0, actor: { name }, text });
const gift = (name: string, count: number, o: { final?: boolean; streakId?: string; id?: string } = {}): LiveEvent => ({ v: 1, id: o.id ?? `g${n++}`, kind: 'gift', source: 'MANUAL', reliability: 'HIGH', timestamp: 0, actor: { name }, gift: { giftId: '1', name: 'Hoa hồng', count, final: o.final ?? true, ...(o.streakId ? { streakId: o.streakId } : {}) } });
const rule = (): void => { db.run("INSERT INTO gift_rules(name,gift,min_count,tier) VALUES('r','Hoa Hồng',5,'premium')"); };
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'bt-')); db = new Db(join(dir, 'a.sqlite'), join(dir, 'b')); clock = 1e12; e = new Engine(db, 't', () => clock); });

describe('boarding', () => {
  it('TEST-009 free bus accepts LÊN XE with or without accents', () => {
    expect(e.ingest(say('An', 'lên xe')).result).toContain('đã có ghế');
    expect(e.ingest(say('Binh', 'LEN XE')).result).toContain('đã có ghế');
    expect(e.passengers().map((p) => p.seatId)).toEqual(['1A', '1B']);
  });
  it('TEST-012/013/014 no duplicate seats, 41st goes to waitlist and is promoted', () => {
    for (let i = 0; i < 41; i++) e.ingest(say(`K${i}`, 'LÊN XE'));
    const p = e.passengers();
    expect(p.length).toBe(40); expect(new Set(p.map((x) => x.seatId)).size).toBe(40);
    expect(e.snapshot().waitlist).toBe(1);
    e.leave(p[0]!.userId);
    expect(e.passengers().some((x) => x.name === 'K40')).toBe(true);
  });
  it('one seat per account; closed after departure', () => {
    e.ingest(say('An', 'LÊN XE')); expect(e.ingest(say('An', 'LÊN XE')).result).toContain('đã ở trên xe');
    e.gameStatus('driving'); expect(e.ingest(say('B', 'LÊN XE')).result).toContain('chưa thể');
  });
  it('free passengers never lose seats to VIP pool', () => { e.ingest(say('An', 'LÊN XE')); expect(() => e.setVipSeats(4)).toThrow(); expect(() => e.changeBus('limousine')).toThrow(); });
});
describe('gifts', () => {
  it('TEST-010/011 premium requires exactly one verified token', () => {
    rule(); e.createTrip('limousine', 0);
    expect(e.ingest(say('An', 'LÊN XE VIP')).result).toContain('chưa đủ điều kiện');
    expect(e.ingest(gift('An', 4)).result).toBe('NO_RULE');
    expect(e.ingest(gift('An', 5, { streakId: 's', final: false })).result).toBe('STREAK_PENDING');
    expect(e.ingest(gift('An', 6, { streakId: 's', id: 'x' })).result).toBe('TOKEN');
    expect(e.ingest(gift('An', 6, { streakId: 's', id: 'x' })).status).toBe('duplicate');
    expect(e.ingest(gift('An', 6, { streakId: 's' })).result).toBe('DUPLICATE_STREAK');
    expect(e.ingest(say('An', 'LÊN XE VIP')).result).toContain('đã có ghế');
    expect(db.get<{ n: number }>('SELECT COUNT(*) n FROM boarding_tokens')!.n).toBe(1);
  });
  it('malformed gift goes to dead letter without breaking', () => { expect(e.ingest({ ...gift('A', 1), gift: { giftId: '', name: '', count: 0, final: true } }).status).toBe('dead'); });
});
describe('gameplay', () => {
  it('TEST-021 missions need distinct real actions', () => {
    for (let i = 0; i < 9; i++) e.gameAction('inspect_row', 'r1');
    expect(e.missions().find((m) => m.id === 'aisle')!.progress).toBe(1);
    for (let i = 2; i < 6; i++) e.gameAction('inspect_row', `r${i}`);
    expect(e.missions().find((m) => m.id === 'aisle')!.status).toBe('done');
    e.gameAction('place_sign'); expect(e.missions().find((m) => m.id === 'sign')!.progress).toBe(0);
  });
  it('TEST-022 events respect trip state and position', () => {
    expect(() => e.startEvent('scenic')).toThrow();
    e.gameStatus('driving'); e.telemetry.s = 3000; expect(() => e.startEvent('scenic')).toThrow();
    e.telemetry.s = 1000; e.startEvent('scenic'); expect(e.currentEvent()!.template).toBe('scenic');
    clock += 21e3; e.tick(() => 1); expect(e.currentEvent()).toBeNull();
  });
  it('quiz answers are not leaked and count once', () => {
    e.gameStatus('driving'); e.startEvent('quiz'); expect(e.currentEvent()!.data).not.toHaveProperty('answers');
    const a = (JSON.parse(db.get<{ data: string }>('SELECT data FROM events')!.data) as { answers: string[] }).answers[0]!;
    expect(e.ingest(say('An', a)).result).toContain('ĐÚNG'); expect(e.ingest(say('An', a)).result).toBeUndefined();
  });
  it('TEST-023 one vote per account; unbuilt destinations cannot be applied', () => {
    e.startVote('Đi đâu?', ['thach_long', 'Huế'], 60);
    e.ingest(say('An', 'BÌNH CHỌN 1')); expect(e.ingest(say('An', 'BÌNH CHỌN 2')).result).toContain('rồi');
    expect(e.vote()!.options.map((o) => o.count)).toEqual([1, 0]);
    clock += 61e3; e.tick(() => 1); expect(() => e.confirmVote('2')).toThrow(); e.confirmVote('1');
  });
  it('TEST-028 referral converts exactly once, no self-invite', () => {
    const code = e.ingest(say('An', 'RỦ BẠN')).result!.match(/BUS-\w{6}/)![0];
    e.ingest(say('An', `LÊN XE ${code}`)); expect(e.snapshot().referralConversions).toBe(0);
    e.ingest(say('Bi', `LÊN XE ${code}`)); e.ingest(say('Bi', 'XUỐNG XE')); e.ingest(say('Bi', `LÊN XE ${code}`));
    expect(e.snapshot().referralConversions).toBe(1);
  });
  it('spam is limited and text sanitised', () => {
    const r = Array.from({ length: 20 }, () => e.ingest(say('S', 'hi')).result); expect(r.filter((x) => x === 'RATE_LIMITED').length).toBe(15);
    expect(e.cleanText('<b>vcl</b>\u202e ok vcl')).toBe('b *** /b ok ***');
  });
  it('visit timer pauses', () => {
    e.gameStatus('driving'); e.gameStatus('exploring'); const end = e.trip().visitEndsAt!;
    e.setPaused(true); clock += 60e3; e.setPaused(false); expect(e.trip().visitEndsAt).toBe(end + 60e3);
  });
});
describe('new trip and Về bến', () => {
  it('TEST-037 nobody carries over: last trip\'s viewers must board again (gift again on a gift-only bus)', () => {
    const cmds: string[] = []; e.onMessage = (m) => { if (m.type === 'command') cmds.push(m.name); };
    e.ingest(say('An', 'LÊN XE')); e.ingest(say('Binh', 'LÊN XE')); e.gameStatus('driving');
    expect(() => e.createTrip('coach', 0)).toThrow('Về bến');
    const old = e.trip().id; e.resetToStation();
    expect(cmds.at(-1)).toBe('to_station'); expect(e.trip().id).not.toBe(old); expect(e.trip().status).toBe('boarding'); expect(e.passengers()).toHaveLength(0);
    e.ingest(say('An', 'hello')); expect(e.passengers()).toHaveLength(0); // chatting alone does not board
    expect(e.ingest(say('An', 'LÊN XE')).result).toContain('đã có ghế'); expect(e.passengers().map((p) => p.name)).toEqual(['An']);
    // gift-only bus: the token from a gift is for this trip only
    rule(); e.createTrip('limousine', 0); expect(e.passengers()).toHaveLength(0);
    expect(e.ingest(gift('Binh', 5)).result).toBe('TOKEN'); expect(e.ingest(say('Binh', 'LÊN XE')).result).toContain('đã có ghế');
    e.createTrip('limousine', 0);
    expect(e.ingest(say('Binh', 'LÊN XE')).result).toContain('chưa đủ điều kiện'); expect(e.passengers()).toHaveLength(0);
  });
});
describe('check-in muster', () => {
  it('TEST-036 checks in everyone the conductor lined up, once, only at the site', () => {
    for (const k of ['An', 'Binh', 'Chi']) e.ingest(say(k, 'LÊN XE'));
    const ids = e.passengers().map((p) => p.userId);
    expect(e.groupCheckin(ids)).toBe(0); // still boarding: not at the site yet
    e.gameStatus('driving'); e.gameStatus('exploring');
    expect(e.groupCheckin([...ids, ids[0]!, 9999])).toBe(3); // duplicates and unknown ids ignored
    expect(e.groupCheckin(ids)).toBe(0);
    expect(e.snapshot().missions.find((m) => m.id === 'checkins')!.progress).toBe(3);
  });
});
describe('storage', () => {
  it('TEST-024 passport survives restart', () => {
    e.ingest(say('An', 'LÊN XE')); e.gameStatus('driving'); e.gameStatus('finished'); db.close();
    db = new Db(join(dir, 'a.sqlite'), join(dir, 'b')); e = new Engine(db);
    expect(e.leaderboard('trips')).toEqual([{ name: 'An', value: 1 }]);
  });
  it('TEST-033 backup/restore; corrupt backup rejected with data intact', () => {
    e.ingest(say('An', 'LÊN XE')); const b = db.backup('manual'); e.ingest(say('Bi', 'LÊN XE'));
    writeFileSync(join(dir, 'b', 'bad.sqlite'), 'nope'); expect(() => db.restore('bad.sqlite')).toThrow(); expect(e.passengers().length).toBe(2);
    db.restore(b); e.reload(); expect(e.passengers().length).toBe(1);
  });
  it('TEST-015 avatar failures fall back; foreign hosts refused', async () => {
    e.ingest(say('An', 'LÊN XE')); const id = e.passengers()[0]!.userId; let calls = 0;
    const a = new AvatarCache(db, join(dir, 'av'), (async () => { calls++; throw new Error('x'); }) as typeof fetch);
    expect(await a.request(id, 'https://evil.example/a.jpg')).toBe(false); expect(calls).toBe(0);
    expect(await a.request(id, 'https://p16.tiktokcdn.com/a.jpg')).toBe(false); expect(calls).toBe(1); expect(e.passengers()[0]!.hasAvatar).toBe(false);
  });
});
describe('api', () => {
  it('requires token, validates input, audits, blocks simulator in production', async () => {
    const s = await startServer({ dataDir: join(dir, 'srv'), webDir: dir, port: 0, version: '1', ports });
    const base = `http://127.0.0.1:${s.port}/api/`;
    expect((await fetch(base + 'state')).status).toBe(401);
    const post = (cmd: string, args?: unknown) => fetch(base + 'cmd', { method: 'POST', headers: { 'x-session-token': s.token }, body: JSON.stringify({ cmd, args }) });
    expect((await post('passenger.add', { name: 'An' })).status).toBe(200);
    expect(s.engine.passengers()[0]!.source).toBe('MANUAL'); // TEST-020
    expect((await post('settings.update', { visitSeconds: -1 })).status).toBe(400);
    expect((await post('dev.simulate', { count: 5 })).status).toBe(400);
    expect((await post('connector.connect')).status).toBe(400);
    expect((await fetch(`http://127.0.0.1:${s.port}/..%2f..%2fetc/passwd`)).status).not.toBe(200);
    expect(s.engine.db.get<{ n: number }>('SELECT COUNT(*) n FROM admin_audit_logs')!.n).toBe(4);
    await s.close();
  });
  it('unknown command rejected', async () => { await expect(runCommand({ engine: e, avatars: null as never, ports, ingest: () => 0, test: null as never }, 'constructor', {})).rejects.toThrow(); });
});

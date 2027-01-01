import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AppMode, LiveEvent, Settings, SimOptions } from '../../../Shared/contracts/index.ts';
import type { Engine } from '../services/engine.ts';
import { OPEN_DESTINATIONS, BUS_STATIONS } from '../../../Shared/route.ts';
import type { AvatarCache } from '../services/avatars.ts';

export interface Ports { connect(): Promise<void>; disconnect(): Promise<void>; update(action: 'check' | 'download' | 'install'): Promise<unknown>; openFolder(kind: 'photos' | 'backups' | 'data'): Promise<void>; devMode: boolean }
export interface TestPorts {
  mode(): AppMode; setMode(m: AppMode): Promise<void>; resetTest(): Promise<void>; simStart(o: SimOptions): void; simStop(): void;
  preflight(): void; preflightDone(r: { checks: Record<string, boolean>; errors: string[] }): void;
}
export interface Ctx { readonly engine: Engine; readonly avatars: AvatarCache; ports: Ports; ingest: (e: LiveEvent) => unknown; test: TestPorts }

const name = z.string().trim().min(1).max(40), id = z.number().int().positive(), none = z.object({}).strict();
const list = z.array(z.string().trim().min(1).max(40)).min(1).max(12);
const settingsPatch = z.object({
  maxPassengers: z.number().int().min(1).max(40), visitSeconds: z.number().int().min(30).max(3600), gatherSeconds: z.number().int().min(5).max(300), fadeSeconds: z.number().min(0.2).max(5),
  bubbleSeconds: z.number().min(2).max(20), maxBubbles: z.number().int().min(0).max(20), maxCommentLength: z.number().int().min(20).max(300), blockedWords: z.array(z.string().max(40)).max(300),
  keywords: z.object({ join: list, joinVip: list, leave: list, checkin: list, photo: list, vote: list, invite: list, mission: list }),
  weather: z.enum(['clear', 'cloudy', 'rain', 'fog']), timeOfDay: z.number().min(0).max(24), wind: z.number().min(0).max(1), trafficDensity: z.number().min(0).max(1), laneMode: z.enum(['two_way', 'one_way']),
  quality: z.enum(['AUTO', 'LOW', 'MEDIUM', 'HIGH', 'ULTRA']), fpsLimit: z.union([z.literal(30), z.literal(60)]), volume: z.number().min(0).max(1), maxSpeedKmh: z.number().min(20).max(80), stationId: z.enum(BUS_STATIONS.map((s) => s.id) as [string, ...string[]]), destinationId: z.enum(OPEN_DESTINATIONS.map((d) => d.id) as [string, ...string[]]), tripSpeed: z.union([z.literal(1), z.literal(1.5), z.literal(2), z.literal(3), z.literal(5)]),
  hudProfile: z.enum(['CLEAN', 'FULL', 'PHOTO', 'STOP', 'VOTING']), hud: z.record(z.string(), z.boolean()), showLoadingText: z.boolean(), avatarFaces: z.boolean(), liveUrl: z.string().max(200), connectorRiskAccepted: z.boolean(),
  selectors: z.object({ row: z.string().min(1).max(200), name: z.string().min(1).max(200), text: z.string().min(1).max(200) }),
  referral: z.object({ enabled: z.boolean(), xp: z.number().int().min(0).max(1000), maxUses: z.number().int().min(1).max(1000), hours: z.number().min(1).max(720) }),
  leaderboards: z.object({ xp: z.boolean(), checkins: z.boolean(), missions: z.boolean(), trips: z.boolean(), connectors: z.boolean() }),
  randomEvents: z.object({ enabled: z.boolean(), minGapSeconds: z.number().min(5).max(3600), probability: z.number().min(0).max(1) }),
  retention: z.object({ commentDays: z.number().int().min(1).max(365), avatarDays: z.number().int().min(1).max(365), logDays: z.number().int().min(1).max(365) }),
  levels: z.array(z.object({ name, xp: z.number().int().min(0) })).min(1).max(12),
}).partial().strict();

function def<S extends z.ZodType>(schema: S, run: (c: Ctx, a: z.infer<S>) => unknown) { return { schema, run: run as (c: Ctx, a: unknown) => unknown }; }
const manual = (kind: LiveEvent['kind'], who: string, rest: Partial<LiveEvent>, source: LiveEvent['source'] = 'MANUAL'): LiveEvent =>
  ({ v: 1, id: `${source.toLowerCase()}:${randomUUID()}`, kind, source, reliability: 'HIGH', timestamp: Date.now(), actor: { name: who }, ...rest });
const testOnly = (c: Ctx): void => { if (c.test.mode() !== 'test') throw new Error('Chỉ dùng trong CHẾ ĐỘ THỬ'); };
const game = (n: Parameters<Engine['onMessage']>[0] & { type: 'command' }) => def(none, ({ engine }) => { if (!engine.gameConnected) throw new Error('Cửa sổ game chưa sẵn sàng'); engine.onMessage(n); });

/** Every admin button maps to exactly one validated, audited command. */
export const COMMANDS = {
  'trip.reset': def(none, (c) => c.engine.resetToStation()),
  'trip.create': def(z.object({ vehicleId: z.string(), vipSeats: z.number().int().min(0).max(40).default(0) }), (c, a) => c.engine.createTrip(a.vehicleId, a.vipSeats)),
  'trip.start': def(none, (c) => c.engine.startTrip()),
  'trip.pause': def(none, (c) => c.engine.setPaused(true)),
  'trip.resume': def(none, (c) => c.engine.setPaused(false)),
  'trip.emergency': def(z.object({ on: z.boolean() }), (c, a) => c.engine.setEmergency(a.on)),
  'trip.boarding': def(z.object({ open: z.boolean() }), (c, a) => c.engine.setBoarding(a.open)),
  'trip.changeBus': def(z.object({ vehicleId: z.string() }), (c, a) => c.engine.changeBus(a.vehicleId)),
  'trip.vipSeats': def(z.object({ count: z.number().int().min(0).max(40) }), (c, a) => c.engine.setVipSeats(a.count)),
  'passenger.add': def(z.object({ name, comment: z.string().max(200).default('LÊN XE') }), (c, a) => c.ingest(manual('comment', a.name, { text: a.comment }))),
  'passenger.remove': def(z.object({ userId: id }), (c, a) => { if (!c.engine.leave(a.userId)) throw new Error('Khách không có trên xe'); }),
  'passenger.move': def(z.object({ userId: id, seatId: z.string().max(8) }), (c, a) => c.engine.moveSeat(a.userId, a.seatId)),
  'passenger.persona': def(z.object({ userId: id, gender: z.enum(['nam', 'nu']).nullable().optional(), age: z.enum(['child', 'young', 'middle', 'old']).nullable().optional() }), (c, a) => c.engine.setPersona(a.userId, { ...(a.gender !== undefined ? { gender: a.gender } : {}), ...(a.age !== undefined ? { age: a.age } : {}) }, 'admin')),
  'passenger.erase': def(z.object({ userId: id }), (c, a) => { c.avatars.remove(a.userId); c.engine.leave(a.userId); c.engine.db.run('DELETE FROM users WHERE id=?', a.userId); c.engine.onChange(); }),
  'gift.manual': def(z.object({ name, gift: z.string().trim().min(1).max(60), count: z.number().int().min(1).max(100000) }), (c, a) => c.ingest(manual('gift', a.name, { gift: { giftId: a.gift, name: a.gift, count: a.count, final: true } }))),
  'giftRule.add': def(z.object({ name, gift: z.string().trim().min(1).max(60), minCount: z.number().int().min(1), tier: z.enum(['premium', 'vip']), quota: z.number().int().min(1).nullable().default(null), hours: z.number().min(1).max(8760).nullable().default(null) }),
    (c, a) => { c.engine.db.run('INSERT INTO gift_rules(name,gift,min_count,tier,quota,valid_until) VALUES(?,?,?,?,?,?)', a.name, a.gift, a.minCount, a.tier, a.quota, a.hours ? Date.now() + a.hours * 3600e3 : null); }),
  'giftRule.toggle': def(z.object({ id, active: z.boolean() }), (c, a) => { c.engine.db.run('UPDATE gift_rules SET active=? WHERE id=?', a.active ? 1 : 0, a.id); }),
  'event.start': def(z.object({ template: z.string() }), (c, a) => c.engine.startEvent(a.template)),
  'event.stop': def(none, (c) => { const e = c.engine.currentEvent(); if (!e) throw new Error('Không có sự kiện đang chạy'); c.engine.endEvent(e.id, 'stopped'); }),
  'vote.start': def(z.object({ title: z.string().trim().min(1).max(80), destinationIds: z.array(z.string()).min(2).max(5), seconds: z.number().int().min(10).max(1800) }), (c, a) => c.engine.startVote(a.title, a.destinationIds, a.seconds)),
  'vote.close': def(none, (c) => c.engine.closeVote()),
  'vote.confirm': def(z.object({ code: z.string().max(2) }), (c, a) => c.engine.confirmVote(a.code)),
  'referral.create': def(none, (c) => c.engine.createReferral(null)),
  'referral.copied': def(z.object({ code: z.string().max(12) }), (c, a) => { c.engine.db.run('UPDATE referrals SET copies=copies+1 WHERE code=?', a.code); }),
  'settings.update': def(settingsPatch, (c, a) => c.engine.updateSettings(a as Partial<Settings>)),
  'connector.connect': def(none, async (c) => { if (!c.engine.settings.connectorRiskAccepted) throw new Error('Cần đọc và chấp nhận cảnh báo rủi ro trước'); await c.ports.connect(); }),
  'connector.disconnect': def(none, (c) => c.ports.disconnect()),
  'game.photo': game({ type: 'command', name: 'photo' }),
  'game.testDestination': game({ type: 'command', name: 'test_destination' }),
  'game.testReturn': game({ type: 'command', name: 'test_return' }),
  'game.reloadDestination': game({ type: 'command', name: 'reload_destination' }),
  'game.emergencyReturn': game({ type: 'command', name: 'emergency_return' }),
  'game.gather': game({ type: 'command', name: 'gather' }),
  'game.benchmark': game({ type: 'command', name: 'benchmark' }),
  'game.door': game({ type: 'command', name: 'door' }),
  'backup.create': def(none, (c) => c.engine.db.backup('manual')),
  'backup.restore': def(z.object({ name: z.string().regex(/^[\w.-]+\.sqlite$/) }), (c, a) => { c.engine.db.restore(a.name); c.engine.reload(); }),
  'folder.open': def(z.object({ kind: z.enum(['photos', 'backups', 'data']) }), (c, a) => c.ports.openFolder(a.kind)),
  'update.check': def(none, (c) => c.ports.update('check')),
  'update.download': def(none, (c) => c.ports.update('download')),
  'update.install': def(none, (c) => { c.engine.db.backup('pre-update'); return c.ports.update('install'); }),
  'mode.set': def(z.object({ mode: z.enum(['live', 'test']) }), (c, a) => { if (c.test.mode() === a.mode) return; return c.test.setMode(a.mode); }),
  'test.reset': def(none, (c) => { testOnly(c); return c.test.resetTest(); }),
  'test.simStart': def(z.object({ viewers: z.number().int().min(1).max(200), perMinute: z.number().int().min(1).max(600), gifts: z.boolean() }), (c, a) => { testOnly(c); c.test.simStart(a); }),
  'test.simStop': def(none, (c) => c.test.simStop()),
  'test.preflight': def(none, (c) => { testOnly(c); if (!c.engine.gameConnected) throw new Error('Cửa sổ game chưa sẵn sàng'); c.test.preflight(); }),
  'test.preflightResult': def(z.object({ checks: z.record(z.string(), z.boolean()), errors: z.array(z.string().max(2000)).max(20) }), (c, a) => c.test.preflightDone(a)),
  /** Test mode or development build only – events are labelled SIMULATOR and never reported as TikTok. */
  'dev.simulate': def(z.object({ count: z.number().int().min(1).max(200) }), (c, a) => { if (!c.ports.devMode && c.test.mode() !== 'test') throw new Error('Chỉ dùng trong chế độ thử'); for (let i = 0; i < a.count; i++) c.ingest(manual('comment', `SIM ${i + 1}`, { text: 'LÊN XE' }, 'SIMULATOR')); }),
};
export type CommandId = keyof typeof COMMANDS;
export async function runCommand(c: Ctx, cmd: string, args: unknown): Promise<unknown> {
  const d = Object.hasOwn(COMMANDS, cmd) ? COMMANDS[cmd as CommandId] : undefined;
  if (!d) throw new Error(`Lệnh không tồn tại: ${cmd}`);
  let error: string | null = null;
  try {
    const p = d.schema.safeParse(args ?? {});
    if (!p.success) throw new Error('Dữ liệu không hợp lệ: ' + p.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; '));
    return await d.run(c, p.data);
  } catch (e) { error = e instanceof Error ? e.message : String(e); throw e; }
  finally { c.engine.db.run('INSERT INTO admin_audit_logs(command,args,ok,error,created_at) VALUES(?,?,?,?,?)', cmd, JSON.stringify(args ?? {}).slice(0, 1000), error ? 0 : 1, error, Date.now()); }
}
/** Read-only tables for admin pages. */
export const LISTS: Record<string, (e: Engine) => unknown> = {
  comments: (e) => e.db.all('SELECT c.id,u.display_name name,c.text,c.source,c.command,c.result,c.created_at time FROM comments c LEFT JOIN users u ON u.id=c.user_id ORDER BY c.id DESC LIMIT 200'),
  gifts: (e) => e.db.all('SELECT g.id,u.display_name name,g.gift,g.count,g.source,g.created_at time,(SELECT status FROM boarding_tokens b WHERE b.gift_event_id=g.id) token FROM gift_events g JOIN users u ON u.id=g.user_id ORDER BY g.created_at DESC LIMIT 200'),
  giftRules: (e) => e.db.all('SELECT * FROM gift_rules ORDER BY id DESC'),
  waitlist: (e) => e.db.all('SELECT u.id userId,u.display_name name,w.tier,w.created_at time FROM waitlist_entries w JOIN users u ON u.id=w.user_id WHERE w.trip_id=? ORDER BY w.id', e.trip().id),
  referrals: (e) => e.db.all('SELECT r.code,u.display_name inviter,r.copies,r.max_uses,r.expires_at,(SELECT COUNT(*) FROM referral_conversions c WHERE c.code=r.code) conversions FROM referrals r LEFT JOIN users u ON u.id=r.inviter_id ORDER BY r.created_at DESC LIMIT 200'),
  passports: (e) => e.db.all<{ xp: number }>(`SELECT u.id userId,u.display_name name,u.source,p.xp,p.total_trips trips,p.missions_done missions,(SELECT COUNT(*) FROM passenger_checkins c WHERE c.user_id=u.id) checkins,
    (SELECT group_concat(a.name,', ') FROM passenger_achievements x JOIN achievements a ON a.id=x.achievement_id WHERE x.user_id=u.id) badges,
    (SELECT group_concat(DISTINCT v.name) FROM trip_passengers tp JOIN trips t ON t.id=tp.trip_id JOIN vehicle_definitions v ON v.id=t.vehicle_id WHERE tp.user_id=u.id) vehicles FROM users u JOIN passenger_profiles p ON p.user_id=u.id ORDER BY p.xp DESC LIMIT 300`).map((r) => ({ ...r, level: e.level(r.xp) })),
  leaderboards: (e) => Object.fromEntries((['xp', 'checkins', 'missions', 'trips', 'connectors'] as const).map((b) => [b, e.leaderboard(b)])),
  photos: (e) => e.db.all('SELECT id,trip_id,template,ratio,location,path,created_at time FROM photos ORDER BY id DESC LIMIT 100'),
  trips: (e) => e.db.all("SELECT t.id,v.name vehicle,t.status,t.created_at time,(SELECT COUNT(*) FROM trip_passengers p WHERE p.trip_id=t.id AND p.status='Occupied') passengers FROM trips t JOIN vehicle_definitions v ON v.id=t.vehicle_id ORDER BY t.id DESC LIMIT 50"),
  logs: (e) => e.db.all('SELECT * FROM system_logs ORDER BY id DESC LIMIT 200'),
  audit: (e) => e.db.all('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 200'),
  health: (e) => e.db.all('SELECT * FROM connector_health ORDER BY id DESC LIMIT 50'),
  backups: (e) => e.db.listBackups(),
};

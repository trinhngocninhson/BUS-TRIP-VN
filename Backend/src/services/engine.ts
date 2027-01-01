import { randomInt } from 'node:crypto';
import type {
  CommandName, GameAction, GameEventView, LeaderboardId, LiveEvent, MissionView, Passenger, ServerMessage, Settings, EngineSnapshot, TierId, TripCheckpoint,
  TripStatus, TripView, VoteView, ConnectorStatus, EventSource,
} from '../../../Shared/contracts/index.ts';
import { normalizeText } from '../../../Shared/text.ts';
import { AGE_NAME, GENDER_NAME, parsePersona, resolvePersona, type AgeGroup, type Gender, type Persona } from '../../../Shared/persona.ts';
import { destinationById, DESTINATIONS, ROUTE } from '../../../Shared/route.ts';
import { TIERS, VEHICLES, vehicleById } from '../../../Shared/vehicles.ts';
import type { Db } from '../database/db.ts';
import { ACHIEVEMENTS, DEFAULT_SETTINGS, EVENT_TEMPLATES, MISSIONS, QUIZ, type MissionTrigger } from './content.ts';

interface TripRow { id: number; name: string; route_id: string; vehicle_id: string; vip_seats: number; status: TripStatus; paused: number; boarding_open: number; emergency: number; visit_ends_at: number | null; visit_left: number | null; stop_index: number; destination_id: string; checkpoint: string | null }
interface UserRow { id: number; display_name: string; reliability: string; source_uid: string }
export type JoinResult = 'SEATED' | 'ALREADY' | 'NEED_GIFT' | 'WAITLIST' | 'CLOSED';
const JOIN_TEXT: Record<JoinResult, string> = {
  SEATED: 'đã có ghế', ALREADY: 'đã ở trên xe', NEED_GIFT: 'chưa đủ điều kiện quà tặng cho ghế cao cấp', WAITLIST: 'vào danh sách chờ (hết ghế)', CLOSED: 'chưa thể lên xe lúc này',
};
const tripName = (destinationId: string): string => `Chuyến đi ${destinationById(destinationId).name}`;
const isPremium = (t: TierId): boolean => t === 'premium' || t === 'vip';

/** Single source of truth for trip, seats, gifts, votes, missions, events and passports. */
export class Engine {
  settings: Settings;
  connector: ConnectorStatus = { adapter: 'manual', state: 'DISCONNECTED', detail: 'Chưa kết nối TikTok – đang dùng chế độ thủ công', lastEventAt: null, received: 0 };
  gameConnected = false;
  scene = 'BOOT';
  telemetry = { s: 0, speed: 0, fps: 0, quality: '' };
  onMessage: (m: ServerMessage) => void = () => {};
  onChange: () => void = () => {};
  private lastEventEnd = Date.now();
  private buckets = new Map<number, { tokens: number; at: number }>();

  constructor(readonly db: Db, readonly version = '0.0.0', private now: () => number = Date.now) {
    this.seed();
    this.settings = this.loadSettings();
    if (!this.tripRow()) this.createTrip('coach', 0);
  }

  // ---------- setup ----------
  private seed(): void {
    this.db.tx(() => {
      for (const t of TIERS) this.db.run('INSERT OR IGNORE INTO vehicle_tiers(id,name,gift_required) VALUES(?,?,?)', t.id, t.name, isPremium(t.id) ? 1 : 0);
      for (const v of VEHICLES) {
        this.db.run('INSERT INTO vehicle_definitions(id,name,tier_id,seat_count) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, seat_count=excluded.seat_count', v.id, v.name, v.tier, v.seats.length);
        v.seats.forEach((s, i) => this.db.run('INSERT OR IGNORE INTO seats VALUES(?,?,?,?)', v.id, s.id, s.deck, i));
      }
      this.db.run('INSERT OR IGNORE INTO routes VALUES(?,?,?)', ROUTE.id, ROUTE.name, ROUTE.length);
      for (const s of ROUTE.stops) this.db.run('INSERT OR IGNORE INTO route_stops VALUES(?,?,?,?,?)', ROUTE.id, s.index, s.s, s.name, s.worldId);
      for (const a of ACHIEVEMENTS) this.db.run('INSERT OR IGNORE INTO achievements VALUES(?,?,?)', a.id, a.name, a.description);
    });
  }
  loadSettings(): Settings {
    const row = this.db.get<{ value: string }>("SELECT value FROM app_settings WHERE key='settings'");
    const s = row ? (JSON.parse(row.value) as Partial<Settings>) : {};
    const d = DEFAULT_SETTINGS;
    return { ...structuredClone(d), ...s, hud: { ...d.hud, ...s.hud }, keywords: { ...d.keywords, ...s.keywords }, referral: { ...d.referral, ...s.referral }, leaderboards: { ...d.leaderboards, ...s.leaderboards }, randomEvents: { ...d.randomEvents, ...s.randomEvents }, retention: { ...d.retention, ...s.retention }, selectors: { ...d.selectors, ...s.selectors } };
  }
  updateSettings(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    this.db.run("INSERT INTO app_settings VALUES('settings',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(this.settings));
    // A new destination applies to the trip still waiting at the station; a trip under way keeps its own.
    if (patch.destinationId) this.db.run("UPDATE trips SET destination_id=?, name=? WHERE id=? AND status='boarding'", patch.destinationId, tripName(patch.destinationId), this.tripRow()?.id ?? 0);
    this.onChange();
  }
  /** Re-read everything after a database restore. */
  reload(): void { this.settings = this.loadSettings(); if (!this.tripRow()) this.createTrip('coach', 0); this.onChange(); }
  log(level: 'info' | 'warn' | 'error', area: string, message: string): void { this.db.run('INSERT INTO system_logs(level,area,message,created_at) VALUES(?,?,?,?)', level, area, message.slice(0, 500), this.now()); }
  private toast(text: string, level: 'info' | 'good' | 'warn' = 'info'): void { this.onMessage({ type: 'toast', text, level }); }

  // ---------- trip ----------
  private tripRow(): TripRow | undefined { return this.db.get<TripRow>("SELECT * FROM trips WHERE status<>'finished' ORDER BY id DESC LIMIT 1") ?? this.db.get<TripRow>('SELECT * FROM trips ORDER BY id DESC LIMIT 1'); }
  trip(): TripView {
    const t = this.tripRow()!, d = destinationById(t.destination_id);
    return { id: t.id, name: t.name, routeId: t.route_id, vehicleId: t.vehicle_id, tier: vehicleById(t.vehicle_id).tier, vipSeats: t.vip_seats, status: t.status, paused: !!t.paused, boardingOpen: !!t.boarding_open,
      emergency: !!t.emergency, visitEndsAt: t.visit_ends_at, stopIndex: t.stop_index, destinationId: d.id, destination: `${d.name} – ${d.place}`, checkpoint: t.checkpoint ? (JSON.parse(t.checkpoint) as TripCheckpoint) : null };
  }
  /** A new, empty trip. Nobody carries over: viewers from the last trip board again with LÊN XE (or a gift for a gift-only bus).
   *  `force` ends a trip still under way (the admin's "Về bến"). */
  createTrip(vehicleId: string, vipSeats: number, o: { force?: boolean; command?: 'reset_road' | 'to_station' } = {}): number {
    const v = vehicleById(vehicleId);
    const cur = this.tripRow();
    if (!o.force && cur && cur.status !== 'finished' && cur.status !== 'boarding') throw new Error('Chuyến hiện tại chưa kết thúc. Dùng "Về bến" để huỷ chuyến này và trở về bến xe.');
    const id = this.db.tx(() => {
      if (cur) { this.db.run("UPDATE trips SET status='finished', finished_at=COALESCE(finished_at,?) WHERE id=?", this.now(), cur.id); }
      const r = this.db.run("INSERT INTO trips(name,route_id,destination_id,vehicle_id,vip_seats,status,created_at) VALUES(?,?,?,?,?,'boarding',?)", tripName(this.settings.destinationId), ROUTE.id, destinationById(this.settings.destinationId).id, v.id, Math.min(Math.max(0, vipSeats), v.seats.length), this.now());
      for (const m of MISSIONS) this.db.run('INSERT INTO mission_progress(trip_id,mission_id) VALUES(?,?)', r.id, m.id);
      return r.id;
    });
    this.onChange();
    this.onMessage({ type: 'command', name: o.command ?? 'reset_road' });
    return id;
  }
  /** Admin "Về bến": drop the current trip wherever it is (road, visit site) and put the conductor back at the bus station with an empty bus. */
  resetToStation(): number { const t = this.trip(), id = this.createTrip(t.vehicleId, t.vipSeats, { force: true, command: 'to_station' }); this.toast('Đã huỷ chuyến cũ – lơ xe về bến, xe trống chờ khách mới', 'info'); return id; }
  changeBus(vehicleId: string): void {
    const t = this.trip(), v = vehicleById(vehicleId);
    if (t.status !== 'boarding') throw new Error('Chỉ đổi xe khi đang đón khách');
    if (isPremium(v.tier) && this.passengers().some((p) => !isPremium(p.tier))) throw new Error('Có khách miễn phí trên xe – không thể đổi sang xe yêu cầu quà');
    this.db.tx(() => {
      const pax = this.passengers();
      if (pax.length > v.seats.length) throw new Error(`Xe mới chỉ có ${v.seats.length} chỗ, đang có ${pax.length} khách`);
      this.db.run("UPDATE trip_passengers SET seat_id='tmp-'||id WHERE trip_id=? AND status='Occupied'", t.id);
      const vip = pax.filter((p) => isPremium(p.tier)), rest = pax.filter((p) => !isPremium(p.tier));
      [...vip, ...rest].forEach((p, i) => this.db.run("UPDATE trip_passengers SET seat_id=? WHERE trip_id=? AND user_id=? AND status='Occupied'", v.seats[i]!.id, t.id, p.userId));
      this.db.run('UPDATE trips SET vehicle_id=?, vip_seats=MIN(vip_seats,?) WHERE id=?', v.id, v.seats.length, t.id);
    });
    this.onChange();
  }
  setVipSeats(n: number): void {
    const t = this.trip();
    const vipIds = new Set(vehicleById(t.vehicleId).seats.slice(0, n).map((s) => s.id));
    if (this.passengers().some((p) => vipIds.has(p.seatId) && !isPremium(p.tier))) throw new Error('Có khách miễn phí đang ngồi ở các ghế này – không được lấy ghế của họ');
    this.db.run('UPDATE trips SET vip_seats=? WHERE id=?', n, t.id);
    this.onChange();
  }
  setBoarding(open: boolean): void {
    if (open && this.trip().status !== 'boarding') throw new Error('Chỉ mở đăng ký khi xe đang ở bến');
    this.db.run('UPDATE trips SET boarding_open=? WHERE id=?', open ? 1 : 0, this.trip().id);
    this.onChange();
  }
  startTrip(): void {
    const t = this.trip();
    if (t.status !== 'boarding') throw new Error('Chuyến đã khởi hành');
    if (!this.gameConnected) throw new Error('Cửa sổ game chưa sẵn sàng');
    this.onMessage({ type: 'command', name: 'start' });
  }
  setPaused(p: boolean): void {
    const t = this.tripRow()!;
    if (p === !!t.paused) return;
    const left = p && t.visit_ends_at ? Math.max(0, t.visit_ends_at - this.now()) : null;
    const ends = !p && t.visit_left != null ? this.now() + t.visit_left : p ? null : t.visit_ends_at;
    this.db.run('UPDATE trips SET paused=?, visit_left=?, visit_ends_at=? WHERE id=?', p ? 1 : 0, left, ends, t.id);
    this.onChange();
  }
  setEmergency(on: boolean): void { this.db.run('UPDATE trips SET emergency=? WHERE id=?', on ? 1 : 0, this.trip().id); this.toast(on ? 'DỪNG KHẨN CẤP' : 'Tiếp tục hành trình', on ? 'warn' : 'good'); this.onChange(); }
  /** Reported by the game when the real scene/driver state changes. */
  gameStatus(status: TripStatus): void {
    const t = this.trip();
    const allowed: Record<TripStatus, TripStatus[]> = { boarding: ['driving'], driving: ['exploring', 'finished'], exploring: ['gathering', 'driving'], gathering: ['driving'], finished: [] };
    if (t.status === status || !allowed[t.status].includes(status)) return;
    this.db.tx(() => {
      if (status === 'exploring') this.db.run('UPDATE trips SET status=?, visit_ends_at=? WHERE id=?', status, this.now() + this.settings.visitSeconds * 1000, t.id);
      else if (status === 'driving') this.db.run('UPDATE trips SET status=?, boarding_open=0, visit_ends_at=NULL, visit_left=NULL, stop_index=stop_index+? WHERE id=?', status, t.status === 'boarding' ? 0 : 1, t.id);
      else if (status === 'finished') {
        this.db.run('UPDATE trips SET status=?, finished_at=? WHERE id=?', status, this.now(), t.id);
        for (const p of this.passengers()) { this.db.run('UPDATE passenger_profiles SET total_trips=total_trips+1, xp=xp+50 WHERE user_id=?', p.userId); this.award(p.userId, 'first_trip'); }
      } else this.db.run('UPDATE trips SET status=? WHERE id=?', status, t.id);
    });
    this.log('info', 'trip', `Chuyến ${t.id}: ${t.status} -> ${status}`);
    this.onChange();
  }
  saveCheckpoint(c: TripCheckpoint): void {
    const t = this.trip();
    if (c.tripId !== t.id) throw new Error('Checkpoint không thuộc chuyến hiện tại');
    this.db.run('UPDATE trips SET checkpoint=? WHERE id=?', JSON.stringify(c), t.id);
  }

  // ---------- users & seats ----------
  user(ev: Pick<LiveEvent, 'source' | 'reliability' | 'actor'>): UserRow {
    const uid = ev.actor.id ?? `name:${ev.actor.name.trim().toLowerCase()}`;
    const name = ev.actor.name.trim().slice(0, 40) || 'Khách';
    this.db.run('INSERT INTO users(source,source_uid,display_name,reliability,created_at,last_seen) VALUES(?,?,?,?,?,?) ON CONFLICT(source,source_uid) DO UPDATE SET display_name=excluded.display_name,last_seen=excluded.last_seen',
      ev.source, uid, name, ev.actor.id ? ev.reliability : 'LOW', this.now(), this.now());
    const u = this.db.get<UserRow>('SELECT id,display_name,reliability,source_uid FROM users WHERE source=? AND source_uid=?', ev.source, uid)!;
    this.db.run('INSERT OR IGNORE INTO passenger_profiles(user_id,seed) VALUES(?,?)', u.id, randomInt(1, 2 ** 31));
    return u;
  }
  passengers(): Passenger[] {
    const t = this.trip();
    return this.db.all<{ id: number; user_id: number; display_name: string; seat_id: string; seed: number; xp: number; tier: TierId; source: EventSource; av: number; ck: number; gender: Gender | null; age_group: AgeGroup | null; persona_source: 'chat' | 'admin' | null }>(
      `SELECT tp.id,tp.user_id,u.display_name,tp.seat_id,pp.seed,pp.xp,pp.gender,pp.age_group,pp.persona_source,tp.tier,u.source,
        EXISTS(SELECT 1 FROM passenger_avatars a WHERE a.user_id=u.id AND a.status='ok') av, EXISTS(SELECT 1 FROM passenger_checkins c WHERE c.user_id=u.id AND c.trip_id=tp.trip_id) ck
       FROM trip_passengers tp JOIN users u ON u.id=tp.user_id JOIN passenger_profiles pp ON pp.user_id=u.id WHERE tp.trip_id=? AND tp.status='Occupied' ORDER BY tp.id`, t.id)
      .map((r) => ({ id: r.id, userId: r.user_id, name: r.display_name, seatId: r.seat_id, seed: r.seed, xp: r.xp, tier: r.tier, source: r.source, hasAvatar: !!r.av, checkedIn: !!r.ck, level: this.level(r.xp), ...resolvePersona(r.display_name, r.seed, r.gender, r.age_group, r.persona_source), lookSeed: (Math.imul(r.seed ^ Math.imul(t.id, 0x9e3779b1), 0x85ebca6b) >>> 1) || 1 }));
  }
  /** Gender/age chosen by the viewer in chat or by the operator; null clears a value back to the automatic choice. */
  setPersona(userId: number, p: { gender?: Gender | null; age?: AgeGroup | null }, source: 'chat' | 'admin'): void {
    if (p.gender !== undefined) this.db.run('UPDATE passenger_profiles SET gender=?, persona_source=? WHERE user_id=?', p.gender, source, userId);
    if (p.age !== undefined) this.db.run('UPDATE passenger_profiles SET age_group=?, persona_source=? WHERE user_id=?', p.age, source, userId);
    this.onChange();
  }
  private personaFromChat(u: UserRow, p: Persona): string { this.setPersona(u.id, p, 'chat'); return `nhân vật ${[p.gender && GENDER_NAME[p.gender].toLowerCase(), p.age && AGE_NAME[p.age].toLowerCase()].filter(Boolean).join(', ')}`; }
  level(xp: number): string { return [...this.settings.levels].sort((a, b) => a.xp - b.xp).filter((l) => xp >= l.xp).at(-1)?.name ?? 'Khách mới'; }
  capacity(): number { return Math.min(this.settings.maxPassengers, vehicleById(this.trip().vehicleId).seats.length); }

  join(userId: number, wantVip: boolean): { result: JoinResult; seatId?: string } {
    return this.db.tx(() => {
      const t = this.trip(), v = vehicleById(t.vehicleId);
      const mine = this.db.get<{ seat_id: string }>("SELECT seat_id FROM trip_passengers WHERE trip_id=? AND user_id=? AND status='Occupied'", t.id, userId);
      if (mine) return { result: 'ALREADY' as const, seatId: mine.seat_id };
      if (!t.boardingOpen || t.status !== 'boarding') return { result: 'CLOSED' as const };
      const premiumBus = isPremium(v.tier);
      const token = this.db.get<{ id: number; tier: TierId }>("SELECT id,tier FROM boarding_tokens WHERE user_id=? AND trip_id=? AND status='ACTIVE' ORDER BY tier='vip' DESC LIMIT 1", userId, t.id);
      const premium = premiumBus || (wantVip && t.vipSeats > 0);
      if (wantVip && !premium) return { result: 'NEED_GIFT' as const };
      if (premium && (!token || (v.tier === 'vip' && token.tier !== 'vip'))) return { result: 'NEED_GIFT' as const };
      const taken = new Set(this.db.all<{ seat_id: string }>("SELECT seat_id FROM trip_passengers WHERE trip_id=? AND status='Occupied'", t.id).map((r) => r.seat_id));
      const pool = premiumBus ? v.seats : premium ? v.seats.slice(0, t.vipSeats) : v.seats.slice(t.vipSeats);
      const seat = taken.size < this.capacity() ? pool.find((s) => !taken.has(s.id)) : undefined;
      const tier: TierId = premium ? token!.tier : v.tier;
      if (!seat) {
        this.db.run('INSERT OR IGNORE INTO waitlist_entries(trip_id,user_id,tier,created_at) VALUES(?,?,?,?)', t.id, userId, tier, this.now());
        return { result: 'WAITLIST' as const };
      }
      this.db.run("INSERT INTO trip_passengers(trip_id,user_id,seat_id,tier,status,joined_at) VALUES(?,?,?,?,'Occupied',?)", t.id, userId, seat.id, tier, this.now());
      if (premium) this.db.run("UPDATE boarding_tokens SET status='USED' WHERE id=?", token!.id);
      this.db.run('DELETE FROM waitlist_entries WHERE trip_id=? AND user_id=?', t.id, userId);
      return { result: 'SEATED' as const, seatId: seat.id };
    });
  }
  leave(userId: number): boolean {
    const t = this.trip();
    const ok = this.db.run("UPDATE trip_passengers SET status='Left' WHERE trip_id=? AND user_id=? AND status='Occupied'", t.id, userId).changes > 0;
    this.db.run('DELETE FROM waitlist_entries WHERE trip_id=? AND user_id=?', t.id, userId);
    if (ok && t.status === 'boarding' && t.boardingOpen) {
      for (const w of this.db.all<{ user_id: number; tier: TierId }>('SELECT user_id,tier FROM waitlist_entries WHERE trip_id=? ORDER BY id', t.id)) {
        if (this.join(w.user_id, isPremium(w.tier)).result === 'SEATED') break;
      }
    }
    this.onChange();
    return ok;
  }
  moveSeat(userId: number, seatId: string): void {
    const t = this.trip(), v = vehicleById(t.vehicleId), idx = v.seats.findIndex((s) => s.id === seatId);
    if (idx < 0) throw new Error('Ghế không tồn tại');
    const p = this.passengers().find((x) => x.userId === userId);
    if (!p) throw new Error('Khách không có trên xe');
    if (idx < t.vipSeats && !isPremium(p.tier)) throw new Error('Đây là ghế cao cấp');
    if (this.passengers().some((x) => x.seatId === seatId)) throw new Error('Ghế đã có người');
    this.db.run("UPDATE trip_passengers SET seat_id=? WHERE trip_id=? AND user_id=? AND status='Occupied'", seatId, t.id, userId);
    this.onChange();
  }

  // ---------- live events ----------
  /** Idempotent: the same event id is processed at most once. */
  ingest(ev: LiveEvent): { status: 'ok' | 'duplicate' | 'dead'; result?: string } {
    if (this.db.get('SELECT 1 FROM processed_events WHERE event_id=?', ev.id)) return { status: 'duplicate' };
    try {
      const result = this.db.tx(() => {
        this.db.run("INSERT INTO processed_events VALUES(?,?,?,'ok',NULL,?)", ev.id, ev.kind, ev.source, this.now());
        if (ev.kind === 'comment') return this.comment(ev);
        if (ev.kind === 'gift') return this.gift(ev);
        return undefined;
      });
      this.onChange();
      return { status: 'ok', ...(result ? { result } : {}) };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.db.run("INSERT OR IGNORE INTO processed_events VALUES(?,?,?,'dead',?,?)", ev.id, ev.kind, ev.source, msg, this.now());
      this.log('error', 'events', `Dead-letter ${ev.kind}: ${msg}`);
      return { status: 'dead', result: msg };
    }
  }
  private allow(userId: number): boolean {
    const n = this.now(), b = this.buckets.get(userId) ?? { tokens: 5, at: n };
    b.tokens = Math.min(5, b.tokens + (n - b.at) / 1500); b.at = n;
    this.buckets.set(userId, b);
    if (this.buckets.size > 5000) this.buckets.delete(this.buckets.keys().next().value!);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }
  cleanText(raw: string): string {
    let t = raw.replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e<>]/g, ' ').replace(/\s+/g, ' ').trim();
    for (const w of this.settings.blockedWords) if (w.trim()) t = t.replace(new RegExp(`(^|[^\\p{L}])(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=$|[^\\p{L}])`, 'giu'), (_m, a: string, b: string) => a + '*'.repeat(b.length));
    return [...t].slice(0, this.settings.maxCommentLength).join('');
  }
  parseCommand(text: string): { name: CommandName; rest: string } | null {
    const n = normalizeText(text);
    const all = (Object.entries(this.settings.keywords) as [CommandName, string[]][]).flatMap(([name, ks]) => ks.map((k) => ({ name, k: normalizeText(k) }))).filter((x) => x.k).sort((a, b) => b.k.length - a.k.length);
    for (const { name, k } of all) if (n === k || n.startsWith(k + ' ')) return { name, rest: n.slice(k.length).trim() };
    return null;
  }
  private comment(ev: LiveEvent): string {
    const u = this.user(ev);
    if (!this.allow(u.id)) return 'RATE_LIMITED';
    const raw = ev.text ?? '', text = this.cleanText(raw), t = this.trip();
    if (!text) return 'EMPTY';
    const cmd = this.parseCommand(raw);
    let result = '';
    if (cmd) result = this.execute(cmd.name, cmd.rest, u);
    // "nữ 25" on its own, or after the boarding word: "lên xe nữ 25"
    const who = cmd ? (cmd.name === 'join' || cmd.name === 'joinVip') && cmd.rest ? parsePersona(/năm(?!\p{L})/iu.test(raw.normalize('NFC')) ? '-' : cmd.rest, true) : null : parsePersona(raw);
    if (who) result = [result, this.personaFromChat(u, who)].filter(Boolean).join(' · ');
    const quiz = this.checkQuiz(u, raw);
    if (quiz) result = quiz;
    this.db.run('INSERT OR IGNORE INTO comments(event_id,trip_id,user_id,text,source,command,result,created_at) VALUES(?,?,?,?,?,?,?,?)', ev.id, t.id, u.id, text, ev.source, cmd?.name ?? null, result || null, this.now());
    this.progress('comment', ev.id);
    this.onMessage({ type: 'chat', name: u.display_name, text, userId: u.id, handle: u.source_uid.startsWith('@') ? u.source_uid.slice(1) : null, source: ev.source });
    if (result) this.toast(`${u.display_name}: ${result}`);
    return result;
  }
  private execute(name: CommandName, rest: string, u: UserRow): string {
    const t = this.trip();
    switch (name) {
      case 'join': case 'joinVip': {
        const r = this.join(u.id, name === 'joinVip');
        const code = rest.match(/BUS-[A-Z0-9]{6}/)?.[0];
        if (code && r.result === 'SEATED') this.convertReferral(code, u);
        return JOIN_TEXT[r.result] + (r.seatId ? ` ${r.seatId}` : '');
      }
      case 'leave': return this.leave(u.id) ? 'đã xuống xe' : 'chưa ở trên xe';
      case 'checkin': return this.checkin(u.id);
      case 'photo': {
        const e = this.currentEvent();
        if (e?.template !== 'quick_photo') return 'chưa có lượt chụp ảnh đang mở';
        this.db.run('INSERT OR IGNORE INTO event_participants VALUES(?,?,?)', e.id, u.id, 'joined');
        return 'đã ghi tên chụp ảnh';
      }
      case 'vote': return this.castVote(u.id, rest);
      case 'invite': {
        if (!this.settings.referral.enabled) return 'tính năng rủ bạn đang tắt';
        const code = rest.match(/BUS-[A-Z0-9]{6}/)?.[0];
        if (code) { const r = this.join(u.id, false); if (r.result === 'SEATED') this.convertReferral(code, u); return JOIN_TEXT[r.result]; }
        return `mã rủ bạn: ${this.createReferral(u.id)}`;
      }
      case 'mission': return `nhiệm vụ: ${this.missions().find((m) => m.status === 'active' && m.type !== 'conductor')?.title ?? 'đã hoàn thành hết'} (chuyến ${t.id})`;
    }
  }
  /** Conductor's muster at the site: everyone who stood in line is checked in (same rules as the CHECKIN comment). */
  groupCheckin(userIds: number[]): number {
    let n = 0, why = ''; for (const id of new Set(userIds)) { const r = this.checkin(id); if (r === 'check-in thành công!') n++; else why ||= r; }
    this.toast(n ? `Tập hợp xong: ${n} khách đã check-in` : `Tập hợp xong: không có lượt check-in mới (${why || 'không có khách'})`, n ? 'good' : 'info'); this.onChange(); return n;
  }
  private checkin(userId: number): string {
    const t = this.trip();
    if (t.status !== 'exploring' && t.status !== 'gathering') return 'chưa tới điểm tham quan';
    if (!this.passengers().some((p) => p.userId === userId)) return 'cần lên xe trước khi check-in';
    const r = this.db.run('INSERT OR IGNORE INTO passenger_checkins VALUES(?,?,?,?)', userId, t.id, t.destinationId, this.now());
    if (!r.changes) return 'đã check-in rồi';
    this.db.run('UPDATE passenger_profiles SET xp=xp+20 WHERE user_id=?', userId);
    this.award(userId, t.destinationId);
    this.progress('checkin', `u${userId}`);
    return 'check-in thành công!';
  }
  private award(userId: number, id: string): void { this.db.run('INSERT OR IGNORE INTO passenger_achievements VALUES(?,?,?)', userId, id, this.now()); }

  // ---------- gifts ----------
  private gift(ev: LiveEvent): string {
    const g = ev.gift;
    if (!g || !Number.isInteger(g.count) || g.count < 1) throw new Error('Sự kiện quà thiếu dữ liệu');
    if (!g.final) return 'STREAK_PENDING';
    const u = this.user(ev), t = this.trip();
    const key = g.streakId ? `streak:${ev.source}:${g.streakId}` : ev.id;
    if (!this.db.run('INSERT OR IGNORE INTO gift_events VALUES(?,?,?,?,?,?)', key, u.id, g.name, g.count, ev.source, this.now()).changes) return 'DUPLICATE_STREAK';
    this.onMessage({ type: 'gift', name: u.display_name, gift: g.name, count: g.count, source: ev.source });
    const rule = this.db.all<{ id: number; gift: string; min_count: number; tier: TierId; quota: number | null; valid_until: number | null }>('SELECT * FROM gift_rules WHERE active=1 ORDER BY min_count DESC').find((r) =>
      [normalizeText(g.name), normalizeText(g.giftId)].includes(normalizeText(r.gift)) && g.count >= r.min_count && (!r.valid_until || r.valid_until > this.now()) &&
      (r.quota == null || this.db.get<{ n: number }>('SELECT COUNT(*) n FROM boarding_tokens WHERE rule_id=? AND trip_id=?', r.id, t.id)!.n < r.quota));
    if (!rule) return 'NO_RULE';
    this.db.run("INSERT INTO boarding_tokens(user_id,trip_id,rule_id,gift_event_id,tier,status,created_at) VALUES(?,?,?,?,?,'ACTIVE',?)", u.id, t.id, rule.id, key, rule.tier, this.now());
    this.toast(`${u.display_name} đã đủ điều kiện ghế cao cấp – bình luận LÊN XE VIP`, 'good');
    return 'TOKEN';
  }

  // ---------- referral ----------
  createReferral(inviterId: number | null): string {
    const t = this.trip();
    if (inviterId) { const old = this.db.get<{ code: string }>('SELECT code FROM referrals WHERE inviter_id=? AND trip_id=? AND expires_at>?', inviterId, t.id, this.now()); if (old) return old.code; }
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = 'BUS-' + Array.from({ length: 6 }, () => abc[randomInt(abc.length)]).join('');
    this.db.run('INSERT INTO referrals(code,inviter_id,trip_id,max_uses,expires_at,created_at) VALUES(?,?,?,?,?,?)', code, inviterId, t.id, this.settings.referral.maxUses, this.now() + this.settings.referral.hours * 3600e3, this.now());
    this.onChange();
    return code;
  }
  private convertReferral(code: string, u: UserRow): boolean {
    const r = this.db.get<{ inviter_id: number | null; max_uses: number }>('SELECT * FROM referrals WHERE code=? AND expires_at>?', code, this.now());
    if (!this.settings.referral.enabled || !r || r.inviter_id === u.id) return false;
    if (this.db.get<{ n: number }>('SELECT COUNT(*) n FROM referral_conversions WHERE code=?', code)!.n >= r.max_uses) return false;
    if (this.db.get<{ n: number }>('SELECT COUNT(*) n FROM trip_passengers WHERE user_id=?', u.id)!.n > 1) return false; // only brand-new passengers count
    if (!this.db.run('INSERT OR IGNORE INTO referral_conversions VALUES(?,?,?,?)', u.id, code, u.reliability, this.now()).changes) return false;
    if (r.inviter_id) { this.db.run('UPDATE passenger_profiles SET xp=xp+? WHERE user_id=?', this.settings.referral.xp, r.inviter_id); this.award(r.inviter_id, 'connector'); }
    return true;
  }

  // ---------- votes ----------
  startVote(title: string, destinationIds: string[], seconds: number): void {
    if (this.vote()?.status === 'open') throw new Error('Đang có cuộc bình chọn khác');
    const opts = destinationIds.map((id) => DESTINATIONS.find((d) => d.id === id) ?? (() => { throw new Error(`Địa điểm không hợp lệ: ${id}`); })());
    if (new Set(destinationIds).size !== opts.length || opts.length < 2 || opts.length > 5) throw new Error('Cần 2–5 địa điểm khác nhau');
    this.db.tx(() => {
      const v = this.db.run("INSERT INTO vote_sessions(trip_id,title,status,ends_at) VALUES(?,?,'open',?)", this.trip().id, title, this.now() + seconds * 1000).id;
      opts.forEach((o, i) => this.db.run('INSERT INTO vote_options VALUES(?,?,?,?)', v, String(i + 1), o.id, o.name));
    });
    this.onChange();
  }
  castVote(userId: number, code: string): string {
    const v = this.vote();
    if (!v || v.status !== 'open') return 'chưa có bình chọn đang mở';
    if (!v.options.some((o) => o.code === code)) return `mã không hợp lệ (1–${v.options.length})`;
    if (!this.db.run('INSERT OR IGNORE INTO votes VALUES(?,?,?,?)', v.id, userId, code, this.now()).changes) return 'bạn đã bình chọn rồi';
    this.progress('vote_cast', `v${v.id}u${userId}`);
    return `đã bình chọn ${code}`;
  }
  vote(): VoteView | null {
    const v = this.db.get<{ id: number; title: string; status: VoteView['status']; ends_at: number }>('SELECT * FROM vote_sessions WHERE trip_id=? ORDER BY id DESC LIMIT 1', this.trip().id);
    if (!v) return null;
    const options = this.db.all<{ code: string; name: string; destination_id: string; n: number }>('SELECT o.code,o.name,o.destination_id,(SELECT COUNT(*) FROM votes x WHERE x.vote_id=o.vote_id AND x.code=o.code) n FROM vote_options o WHERE vote_id=? ORDER BY code', v.id)
      .map((o) => ({ code: o.code, name: o.name, count: o.n, available: !!DESTINATIONS.find((d) => d.id === o.destination_id)?.available }));
    return { id: v.id, title: v.title, endsAt: v.ends_at, status: v.status, options };
  }
  closeVote(): void { const v = this.vote(); if (v?.status === 'open') this.db.run("UPDATE vote_sessions SET status='closed' WHERE id=?", v.id); this.onChange(); }
  confirmVote(code: string): void {
    const v = this.vote(), o = v?.options.find((x) => x.code === code);
    if (!v || v.status !== 'closed' || !o) throw new Error('Cần đóng bình chọn trước khi xác nhận');
    if (!o.available) throw new Error(`"${o.name}" chưa được dựng trong phiên bản này nên không thể áp dụng`);
    const dest = this.db.get<{ destination_id: string }>('SELECT destination_id FROM vote_options WHERE vote_id=? AND code=?', v.id, code)!.destination_id;
    this.db.run("UPDATE vote_sessions SET status='confirmed' WHERE id=?", v.id); this.updateSettings({ destinationId: dest });
    this.toast(`Điểm đến được chọn: ${o.name}${this.trip().destinationId === dest ? '' : ' (áp dụng từ chuyến sau)'}`, 'good'); this.onChange();
  }

  // ---------- missions ----------
  missions(): MissionView[] {
    return this.db.all<{ mission_id: string; progress: number; status: 'active' | 'done' }>('SELECT * FROM mission_progress WHERE trip_id=?', this.trip().id)
      .flatMap((r) => { const d = MISSIONS.find((m) => m.id === r.mission_id); return d ? [{ id: d.id, type: d.type, title: d.title, target: d.target, progress: r.progress, status: r.status }] : []; });
  }
  /** `key` makes progress idempotent (same row / same passenger never counts twice). */
  progress(trigger: MissionTrigger, key: string): void {
    const t = this.trip();
    if (t.status === 'finished') return;
    for (const d of MISSIONS.filter((m) => m.trigger === trigger)) {
      const cur = this.db.get<{ progress: number; status: string }>('SELECT * FROM mission_progress WHERE trip_id=? AND mission_id=?', t.id, d.id);
      if (!cur || cur.status === 'done') continue;
      if (!this.db.run('INSERT OR IGNORE INTO mission_audit(trip_id,mission_id,key,created_at) VALUES(?,?,?,?)', t.id, d.id, key, this.now()).changes) continue;
      const p = cur.progress + 1, done = p >= d.target;
      this.db.run('UPDATE mission_progress SET progress=?,status=?,done_at=? WHERE trip_id=? AND mission_id=?', p, done ? 'done' : 'active', done ? this.now() : null, t.id, d.id);
      if (done) {
        for (const x of this.passengers()) this.db.run('UPDATE passenger_profiles SET xp=xp+?, missions_done=missions_done+1 WHERE user_id=?', d.xp, x.userId);
        this.toast(`Hoàn thành nhiệm vụ: ${d.title}`, 'good');
      }
    }
  }
  gameAction(action: GameAction, key?: string): void {
    const t = this.trip();
    if (action === 'door_open_at_stop' && t.status !== 'driving') return;
    if ((action === 'place_sign' || action === 'read_info') && t.status !== 'exploring' && t.status !== 'gathering') return;
    if (action === 'pickup_item') { const e = this.currentEvent(); if (e?.template !== 'lost_item') return; this.endEvent(e.id, 'done'); this.toast('Lơ xe đã tìm thấy đồ thất lạc!', 'good'); }
    this.progress(action, key ?? action);
    this.onChange();
  }

  // ---------- random events ----------
  currentEvent(): GameEventView | null {
    const e = this.db.get<{ id: number; template: string; data: string; ends_at: number }>("SELECT * FROM events WHERE trip_id=? AND status='active' ORDER BY id DESC LIMIT 1", this.trip().id);
    if (!e) return null;
    const { answers: _hidden, ...data } = JSON.parse(e.data) as Record<string, unknown>;
    const tpl = EVENT_TEMPLATES.find((x) => x.id === e.template)!;
    return { id: e.id, template: e.template, title: tpl.title, text: (data.text as string) || tpl.text, endsAt: e.ends_at, data };
  }
  eligible(id: string): string | null {
    const tpl = EVENT_TEMPLATES.find((x) => x.id === id), t = this.trip(), s = this.telemetry.s;
    if (!tpl) return 'Sự kiện không tồn tại';
    if (t.paused || t.emergency) return 'Chuyến đang tạm dừng';
    if (!tpl.status.includes(t.status)) return 'Không phù hợp với trạng thái chuyến đi hiện tại';
    if (t.status === 'driving' && ((tpl.minS != null && s < tpl.minS) || (tpl.maxS != null && s > tpl.maxS))) return 'Xe không ở đoạn đường phù hợp';
    if (id === 'guide' && !this.passengers().length) return 'Chưa có hành khách';
    if (this.currentEvent()) return 'Đang có sự kiện khác';
    return null;
  }
  startEvent(id: string): void {
    const why = this.eligible(id);
    if (why) throw new Error(why);
    const tpl = EVENT_TEMPLATES.find((x) => x.id === id)!;
    const data: Record<string, unknown> = {};
    if (id === 'quiz') { const here = this.trip().destinationId, qs = QUIZ.filter((x) => x.at === here), q = qs[randomInt(qs.length)]!; data.text = `${q.q} Trả lời bằng bình luận!`; data.answers = q.a; }
    if (id === 'guide') { const ps = this.passengers(), p = ps[randomInt(ps.length)]!; data.text = `${p.name} được mời làm hướng dẫn viên của đoàn.`; data.userId = p.userId; }
    if (id === 'lost_item') { const seats = vehicleById(this.trip().vehicleId).seats.filter((s) => s.deck === 0); data.seatId = seats[randomInt(seats.length)]!.id; }
    this.db.run("INSERT INTO events(trip_id,template,data,status,starts_at,ends_at) VALUES(?,?,?,'active',?,?)", this.trip().id, id, JSON.stringify(data), this.now(), this.now() + tpl.seconds * 1000);
    this.onChange();
  }
  endEvent(id: number, status: 'done' | 'expired' | 'stopped'): void { this.db.run('UPDATE events SET status=? WHERE id=?', status, id); this.lastEventEnd = this.now(); this.onChange(); }
  private checkQuiz(u: UserRow, raw: string): string | null {
    const e = this.db.get<{ id: number; data: string }>("SELECT * FROM events WHERE trip_id=? AND status='active' AND template='quiz'", this.trip().id);
    if (!e) return null;
    const { answers } = JSON.parse(e.data) as { answers: string[] };
    if (!answers.includes(normalizeText(raw))) return null;
    if (!this.db.run('INSERT OR IGNORE INTO event_participants VALUES(?,?,?)', e.id, u.id, 'correct').changes) return null;
    this.db.run('UPDATE passenger_profiles SET xp=xp+10 WHERE user_id=?', u.id);
    this.award(u.id, 'scholar');
    this.progress('quiz_correct', `e${e.id}u${u.id}`);
    return 'trả lời ĐÚNG!';
  }
  /** Called once per second by the server. */
  tick(random: () => number = Math.random): void {
    const e = this.currentEvent(), n = this.now();
    if (e && e.endsAt <= n) this.endEvent(e.id, 'expired');
    const v = this.vote();
    if (v?.status === 'open' && v.endsAt <= n) this.closeVote();
    const cfg = this.settings.randomEvents;
    if (cfg.enabled && this.gameConnected && !e && n - this.lastEventEnd > cfg.minGapSeconds * 1000 && random() < cfg.probability / 10) {
      const ok = EVENT_TEMPLATES.filter((t) => !this.eligible(t.id) && !this.db.get('SELECT 1 FROM events WHERE trip_id=? AND template=? AND starts_at>?', this.trip().id, t.id, n - t.cooldown * 1000));
      if (ok.length) this.startEvent(ok[Math.floor(random() * ok.length)]!.id);
    }
  }
  purge(): void {
    const day = 86400e3, r = this.settings.retention, n = this.now();
    this.db.run('DELETE FROM comments WHERE created_at<?', n - r.commentDays * day);
    this.db.run('DELETE FROM processed_events WHERE created_at<?', n - 7 * day);
    for (const t of ['system_logs', 'admin_audit_logs', 'connector_health']) this.db.run(`DELETE FROM ${t} WHERE created_at<?`, n - r.logDays * day);
  }

  // ---------- views ----------
  leaderboard(board: LeaderboardId): { name: string; value: number }[] {
    if (!this.settings.leaderboards[board]) return [];
    const expr: Record<LeaderboardId, string> = {
      xp: 'pp.xp', trips: 'pp.total_trips', missions: 'pp.missions_done',
      checkins: '(SELECT COUNT(*) FROM passenger_checkins c WHERE c.user_id=u.id)',
      connectors: '(SELECT COUNT(*) FROM referral_conversions rc JOIN referrals r ON r.code=rc.code WHERE r.inviter_id=u.id)',
    };
    return this.db.all<{ name: string; value: number }>(`SELECT * FROM (SELECT u.display_name name, ${expr[board]} value FROM users u JOIN passenger_profiles pp ON pp.user_id=u.id) WHERE value>0 ORDER BY value DESC LIMIT 10`);
  }
  snapshot(): EngineSnapshot {
    const passengers = this.passengers(), trip = this.trip(), capacity = this.capacity();
    return { version: this.version, trip, passengers, capacity, seatsFree: capacity - passengers.length,
      waitlist: this.db.get<{ n: number }>('SELECT COUNT(*) n FROM waitlist_entries WHERE trip_id=?', trip.id)!.n,
      settings: this.settings, missions: this.missions(), event: this.currentEvent(), vote: this.vote(),
      leaderboard: this.settings.hud.leaderboard ? { board: 'xp', rows: this.leaderboard('xp').slice(0, 5) } : null,
      connector: this.connector, gameConnected: this.gameConnected, scene: this.scene,
      referralConversions: this.db.get<{ n: number }>('SELECT COUNT(*) n FROM referral_conversions')!.n };
  }
}

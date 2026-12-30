import type { HudPart, HudProfile, ServerMessage, Snapshot } from '../../../Shared/contracts/index.ts';
import { vehicleById } from '../../../Shared/vehicles.ts';
import { ROUTE } from '../../../Shared/route.ts';
import { fx, STOP } from '../world/routePath.ts';
import type { ThachLongWorld } from '../world/thachLong.ts';
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const el = (tag: string, text = '', cls = ''): HTMLElement => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const PROFILE: Record<HudProfile, HudPart[]> = { CLEAN: [], FULL: ['trip', 'vehicle', 'location', 'minimap', 'passengers', 'chat', 'missions', 'events', 'vote', 'gifts', 'leaderboard'], PHOTO: ['trip', 'location', 'events'], STOP: ['trip', 'location', 'minimap', 'passengers', 'events'], VOTING: ['trip', 'vote', 'chat', 'passengers'] };
export interface MapState { s: number; heading: number; kmh: number; eta: number | null; dist: number; px: number; pz: number; pyaw: number; temple: ThachLongWorld | null; station?: string }
/** Stream-safe HUD: never renders tokens, file paths, logs or admin data. All dynamic text goes through textContent. */
export class Hud {
  private bigT: ReturnType<typeof setTimeout> | null = null; missionsAll = false; private last: Snapshot | null = null;
  private on(s: Snapshot, p: HudPart): boolean { return s.settings.hud[p] && PROFILE[s.settings.hudProfile].includes(p); }
  render(s: Snapshot): void {
    this.last = s; const show = (id: string, v: boolean): void => { $(id).style.display = v ? '' : 'none'; }; document.body.classList.toggle('clean', s.settings.hudProfile === 'CLEAN');
    show('h-trip', this.on(s, 'trip')); $('t-name').textContent = s.trip.name; const where: Record<string, string> = { boarding: 'Đang đón khách', driving: 'Đang trên đường', exploring: 'Đang tham quan', gathering: 'Tập trung lên xe', finished: 'Đã kết thúc chuyến' };
    $('t-place').textContent = [this.on(s, 'location') ? (s.trip.emergency ? 'DỪNG KHẨN CẤP' : s.trip.paused ? 'Tạm dừng' : where[s.trip.status]) : '', this.on(s, 'vehicle') ? vehicleById(s.trip.vehicleId).name : ''].filter(Boolean).join(' · ');
    show('h-right', this.on(s, 'minimap')); const m = $('h-missions'); m.replaceChildren(); if (this.on(s, 'missions')) for (const x of [...s.missions].sort((a, b) => +(a.status === 'done') - +(b.status === 'done')).slice(0, this.missionsAll ? 20 : 3)) { const d = el('div', '', x.status); d.append(el('span', x.title), el('span', `${x.progress}/${x.target}`)); m.append(d); }
    const st = $('h-stats'); st.replaceChildren(); if (this.on(s, 'passengers')) for (const [n, t] of [[s.passengers.length, 'khách'], [s.seatsFree, 'ghế trống'], ...(s.waitlist ? [[s.waitlist, 'đang chờ']] : [])] as [number, string][]) { const q = el('span'); q.append(el('b', String(n)), t); st.append(q); }
    show('h-chat', this.on(s, 'chat')); const v = $('h-vote'); v.replaceChildren(); if (s.vote && s.vote.status !== 'confirmed' && this.on(s, 'vote')) { v.append(el('b', s.vote.title + (s.vote.status === 'closed' ? ' (đã đóng)' : ''))); const tot = Math.max(1, s.vote.options.reduce((a, o) => a + o.count, 0)); for (const o of s.vote.options) { const d = el('div'), i = el('i'); i.style.width = `${(o.count / tot) * 100}%`; d.append(i, el('span', `${o.code}. ${o.name}`), el('span', String(o.count))); v.append(d); } if (s.vote.status === 'open') v.append(el('small', 'Bình luận: BÌNH CHỌN + số')); }
    const b = $('h-board'); b.replaceChildren(); if (s.leaderboard?.rows.length && this.on(s, 'leaderboard') && !v.childElementCount) { b.append(el('b', 'Hành khách tích cực')); for (const r of s.leaderboard.rows) { const p = el('p'); p.append(el('span', r.name), el('span', String(r.value))); b.append(p); } }
    this.tick();
  }
  tick(): void { const s = this.last; if (!s) return; const e = $('h-event'); e.replaceChildren(); if (s.event && this.on(s, 'events')) e.append(el('b', s.event.title), el('span', `${s.event.text} (${Math.max(0, Math.ceil((s.event.endsAt - Date.now()) / 1000))} giây)`)); }
  message(m: ServerMessage): void {
    if (m.type === 'toast') this.toast(m.text, m.level); if (m.type === 'gift' && this.last && this.on(this.last, 'gifts')) this.big(`${m.name} tặng ${m.gift} ×${m.count}${m.source === 'MANUAL' ? ' (chủ LIVE xác nhận)' : ''}`, 4);
    if (m.type === 'chat') { const p = el('p'); p.append(el('b', m.name), m.text); const c = $('h-chat'); c.append(p); while (c.childElementCount > 6) c.firstElementChild!.remove(); setTimeout(() => p.remove(), 15000); }
  }
  toast(t: string, level = 'info'): void { const p = el('p', t, level), c = $('toasts'); c.append(p); while (c.childElementCount > 3) c.firstElementChild!.remove(); setTimeout(() => p.remove(), 4000); }
  big(t: string, sec = 4): void { $('big').textContent = t; if (this.bigT) clearTimeout(this.bigT); this.bigT = setTimeout(() => { $('big').textContent = ''; }, sec * 1000); }
  prompt(t: string | null): void { const p = $('prompt'); if ((p.dataset.t ?? '') === (t ?? '')) return; p.dataset.t = t ?? ''; p.replaceChildren(); if (t) p.append(el('kbd', 'E'), t); }
  loading(text: string, pr: { done: number; total: number } | null, err = '', visible = true): void { $('l-text').textContent = visible ? text : ''; const i = $('l-ind'); i.style.visibility = visible ? '' : 'hidden'; i.classList.toggle('real', !!pr); (i.firstElementChild as HTMLElement).style.width = pr ? `${(pr.done / pr.total) * 100}%` : ''; $('l-err').textContent = err ? 'Có lỗi khi tải, đang xử lý…' : ''; }
  fade(to: 0 | 1, sec: number): Promise<void> { const f = $('fade'); f.style.transitionDuration = `${sec}s`; void f.offsetWidth; f.style.opacity = String(to); return new Promise((r) => setTimeout(r, sec * 1000 + 30)); }
  map(m: MapState): void {
    $('t-next').textContent = m.temple ? 'Khu tham quan' : `${Math.round(m.kmh)} km/h · còn ${m.dist >= 1000 ? (m.dist / 1000).toFixed(1) + ' km' : Math.round(m.dist) + ' m'}${m.eta ? ` · ~${Math.ceil(m.eta / 60)} phút` : ''}`;
    this.draw($<HTMLCanvasElement>('minimap'), m, false); const big = $('bigmap'); if (!big.hidden) this.draw(big.firstElementChild as HTMLCanvasElement, m, true);
  }
  private draw(c: HTMLCanvasElement, m: MapState, big: boolean): void {
    const g = c.getContext('2d')!, W = c.width, H = c.height; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#31432f'; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round'; const arrow = (x: number, y: number, a: number, col: string, k: number): void => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.strokeStyle = '#10201c'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11 * k); g.lineTo(7 * k, 8 * k); g.lineTo(0, 4 * k); g.lineTo(-7 * k, 8 * k); g.closePath(); g.fill(); g.stroke(); g.restore(); };
    if (m.temple) { const k = big ? 3.2 : 1.05, cx = W / 2, cy = big ? H * 0.38 : H / 2 + (m.pz) * k, X = (x: number): number => cx + (big ? x : x - m.px) * k, Y = (z: number): number => (big ? cy + z * k + 90 : cy + (z - m.pz) * k - m.pz * k); g.strokeStyle = '#d8ccb0'; g.lineWidth = 5 * (big ? 2 : 1); g.beginPath(); m.temple.waypoints.forEach((w, i) => { if (![5, 6, 7, 8].includes(i)) g.lineTo(X(w.x), Y(w.z)); }); g.stroke(); g.fillStyle = '#6b8296'; g.fillRect(X(-17), Y(-38), 34 * k, 32 * k); g.fillStyle = '#b3261e'; g.beginPath(); g.arc(X(0), Y(-22), 4 * k, 0, 7); g.fill(); g.fillStyle = '#e6ab35'; g.beginPath(); g.arc(X(13), Y(-72), 17 * k, 0, 7); g.fill(); g.fillStyle = '#17201c'; g.beginPath(); g.arc(X(0), Y(-116), 7 * k, 0, 7); g.fill(); if (big) { g.fillStyle = '#f5efdf'; g.font = '20px "Segoe UI",Arial'; for (const [t, x, z] of [['Bãi dừng (game)', 24, 58], ['Cổng', 12, 44], ['Kinh luân', 20, -20], ['Tháp cờ Lungta', 33, -72], ['Cửa hang', 14, -118]] as const) g.fillText(t, X(x), Y(z)); } arrow(X(m.px), Y(m.pz), -m.pyaw, '#fff', big ? 1.4 : 1); return; }
    if (big) { // the whole loop: start/return bus station at the top, clockwise
      const R = Math.min(W, H) * 0.34, P = (q: number): [number, number] => { const t = -Math.PI / 2 + ((q - ROUTE.startS) / ROUTE.length) * Math.PI * 2, r = R + fx(q) * 0.45; return [W / 2 + Math.cos(t) * r, H / 2 + Math.sin(t) * r]; };
      const ring = (s0: number, s1: number, col: string, w: number): void => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let q = s0; q <= s1 + 0.1; q += 12) g.lineTo(...P(Math.min(q, s1))); g.stroke(); };
      ring(ROUTE.startS, ROUTE.endS, '#10201c', 13); ring(ROUTE.startS, ROUTE.endS, '#efe5cb', 8); ring(ROUTE.startS, Math.max(ROUTE.startS, Math.min(m.s, ROUTE.endS)), '#e6ab35', 8);
      for (const [q, t] of [[ROUTE.startS, m.station ?? 'Bến xe'], [STOP.s, 'Chùa Thạch Long']] as [number, string][]) { const [x, y] = P(q); g.fillStyle = '#c4372a'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#f5efdf'; g.font = '22px "Segoe UI",Arial'; g.textAlign = 'center'; g.fillText(t, x, y + (y < H / 2 ? -24 : 38)); g.textAlign = 'left'; }
      g.fillStyle = '#f5efdf'; g.font = '18px "Segoe UI",Arial'; g.textAlign = 'center'; g.fillText(`Vòng khép kín ${(ROUTE.length / 1000).toFixed(1).replace('.', ',')} km · đã đi ${Math.round(((Math.min(m.s, ROUTE.endS) - ROUTE.startS) / ROUTE.length) * 100)}%`, W / 2, H / 2); g.textAlign = 'left';
      const [ax, ay] = P(m.s), [bx, by] = P(m.s + 6); arrow(ax, ay, Math.atan2(by - ay, bx - ax) + Math.PI / 2, '#fff', 1.4); return;
    }
    const k = big ? Math.min((W - 120) / ROUTE.length, 0.24) : 0.26, X = (s: number): [number, number] => big ? [60 + s * k, H / 2 + fx(s) * k * 2.2] : [W / 2 + (fx(s) - fx(m.s)) * k * 1, H * 0.62 - (s - m.s) * k]; const a = big ? 0 : Math.max(0, m.s - 400), b = big ? ROUTE.length : Math.min(ROUTE.endS, m.s + 700);
    const line = (s0: number, s1: number, col: string, w: number): void => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let s = s0; s <= s1; s += 12) g.lineTo(...X(s)); g.stroke(); }; line(a, b, '#10201c', big ? 13 : 11); line(a, b, '#efe5cb', big ? 8 : 6); if (m.s > a) line(a, m.s, '#e6ab35', big ? 8 : 6);
    for (const [s, t] of [[ROUTE.startS, 'Xuất phát'], [STOP.s, 'Chùa Thạch Long'], [ROUTE.endS, 'Về bến']] as [number, string][]) { const [x, y] = X(s); g.fillStyle = '#c4372a'; g.beginPath(); g.arc(x, y, big ? 11 : 8, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); if (big) { g.fillStyle = '#f5efdf'; g.font = '22px "Segoe UI",Arial'; g.textAlign = 'center'; g.fillText(t, Math.min(W - 80, Math.max(80, x)), y - 26); g.textAlign = 'left'; } }
    arrow(...X(m.s), (big ? Math.PI / 2 : 0) - m.heading, '#fff', big ? 1.4 : 1.1);
  }
}

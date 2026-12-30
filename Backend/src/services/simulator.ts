import { randomUUID } from 'node:crypto';
import type { LiveEvent, SimOptions, SimView } from '../../../Shared/contracts/index.ts';
import type { Engine } from './engine.ts';

const FAMILY = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng', 'Bùi', 'Đỗ', 'Ngô'];
const GIVEN = ['Minh Anh', 'Quốc Bảo', 'Thu Hà', 'Lan Hương', 'Đức Long', 'Ngọc Trinh', 'Tuấn Kiệt', 'Hải Yến', 'Phương Thảo', 'Gia Huy', 'Bảo Ngọc', 'Thanh Tùng', 'Mai Chi', 'Khánh Linh', 'Văn Nam', 'Thùy Dung', 'Hoàng Phúc', 'Diệu Linh', 'Trung Kiên', 'Yến Nhi'];
const CHAT = ['Đẹp quá!', 'Chào cả nhà', 'Xe chạy êm ghê', 'Bao giờ tới chùa vậy?', 'Mình ở Thái Nguyên nè', 'Cảnh núi đẹp thật', 'Hello bác tài', 'Cho mình ngồi cạnh cửa sổ nha', 'Chùa Thạch Long ở đâu thế?', 'Tuyệt vời'];

/** Test-mode only: fake viewers whose events are labelled SIMULATOR and go through the normal queue. */
export class Simulator {
  view: SimView = { running: false, sent: 0, viewers: 12, perMinute: 30, gifts: true };
  private timer: ReturnType<typeof setTimeout> | null = null; private names: string[] = []; private rnd = Math.random;
  constructor(private engine: () => Engine, private push: (e: LiveEvent) => void, private changed: () => void) {}
  start(o: SimOptions): void {
    this.stop(); this.view = { ...o, running: true, sent: 0 };
    this.names = Array.from({ length: o.viewers }, (_, i) => `${FAMILY[i % FAMILY.length]} ${GIVEN[(i * 7) % GIVEN.length]}${i >= GIVEN.length ? ' ' + (i + 1) : ''} (thử)`);
    // Everyone asks for a seat first, spread over the first seconds, like a real opening rush.
    this.names.forEach((n, i) => setTimeout(() => { if (this.view.running) this.emit(n, this.word('join')); }, 300 + i * 450));
    this.loop(); this.changed();
  }
  stop(): void { if (this.timer) clearTimeout(this.timer); this.timer = null; if (this.view.running) { this.view = { ...this.view, running: false }; this.changed(); } }
  private loop(): void { this.timer = setTimeout(() => { if (!this.view.running) return; this.step(); this.loop(); }, (60000 / Math.max(1, this.view.perMinute)) * (0.5 + this.rnd())); }
  private word(k: keyof Engine['settings']['keywords']): string { const l = this.engine().settings.keywords[k]; return l[Math.floor(this.rnd() * l.length)] ?? ''; }
  private step(): void {
    const e = this.engine(), who = this.names[Math.floor(this.rnd() * this.names.length)]!, r = this.rnd(), vote = e.snapshot().vote;
    // A viewer without a seat keeps asking to board (its first request can be rate-limited behind its own chat).
    if (!e.passengers().some((p) => p.name === who)) return this.emit(who, this.word('join'));
    if (vote?.status === 'open' && r < 0.35) return this.emit(who, `${this.word('vote')} ${vote.options[Math.floor(this.rnd() * vote.options.length)]!.code}`);
    if (this.view.gifts && r < 0.08) { const rule = e.db.get<{ gift: string; min_count: number }>('SELECT gift,min_count FROM gift_rules WHERE active=1 ORDER BY RANDOM() LIMIT 1'); return this.emit(who, '', { giftId: rule?.gift ?? 'Hoa hồng', name: rule?.gift ?? 'Hoa hồng', count: rule?.min_count ?? 1, final: true }); }
    if (r < 0.18) return this.emit(who, this.word('checkin'));
    if (r < 0.24) return this.emit(who, this.word('photo'));
    if (r < 0.28) return this.emit(who, this.word('join'));
    this.emit(who, CHAT[Math.floor(this.rnd() * CHAT.length)]!);
  }
  private emit(name: string, text: string, gift?: LiveEvent['gift']): void {
    this.push({ v: 1, id: `simulator:${randomUUID()}`, kind: gift ? 'gift' : 'comment', source: 'SIMULATOR', reliability: 'HIGH', timestamp: Date.now(), actor: { id: `sim-${name}`, name }, ...(gift ? { gift } : { text }) });
    this.view.sent++; if (this.view.sent % 5 === 0) this.changed();
  }
}

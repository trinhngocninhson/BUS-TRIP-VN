import type { ConnectorState, LiveEvent, Settings } from '../../../Shared/contracts/index.ts';
import type { LiveAdapter } from '../adapter.ts';

export interface VisibleRow { name: string; text: string; avatar: string | null; handle: string | null; old?: boolean }
export interface ScanResult { rows: VisibleRow[]; matched: number; broken: number; verify: boolean; /** The page shows a LIVE (chat, comment box or picture), not just its grey loading frame. */ ready?: boolean }
/** Minimal browser surface; Desktop provides a real, visible Electron window the host signs in to by hand. */
export interface BrowserPort {
  open(url: string): Promise<void>;
  scan(script: string): Promise<ScanResult>;
  close(): Promise<void>;
  onClosed: () => void;
}
/** Runs inside the page (isolated world). Reads only what is already visible on screen. Comments already there when the page opens are marked `old`. */
export function scanScript(sel: Settings['selectors']): string {
  return `(() => {
    const S = globalThis.__busTripSeen ??= { map: new WeakMap(), first: true, since: 0 };
    const out = { rows: [], matched: 0, broken: 0, verify: !!document.querySelector('[class*="captcha" i],[id*="captcha" i]'), ready: false };
    // A selector list is tried in the order written (querySelector would return whichever element comes first in the page).
    const pick = (row, list) => { for (const s of list.split(/,(?![^\\[]*\\])/)) { const e = row.querySelector(s.trim()); if (e) return e; } return null; };
    // Pieces of text in an element; badges, name and message are separate nodes on TikTok.
    const nodes = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; let x; while ((x = w.nextNode())) if (x.nodeValue.trim()) out.push(x); return out; };
    const join = (l) => l.map((x) => x.nodeValue.trim()).join(' ').replace(/\\s+/g, ' ').trim(), words = (e) => join(nodes(e));
    const box = (x) => { const g = document.createRange(); g.selectNodeContents(x); return g.getBoundingClientRect(); };
    const block = (x) => { let e = x.parentElement; while (e && /^(inline|contents)/.test(getComputedStyle(e).display)) e = e.parentElement; return e; };
    // The message without the sender's name and badges (rank "No. 1", fan club, level…): these share the name's line, the message is a block of its own below it.
    const message = (n, t) => { const all = nodes(t).filter((x) => !n.contains(x)), line = box(n), own = line.height ? all.filter((x) => { const b = block(x); return b && !b.contains(n) && box(x).top >= line.bottom - 3; }) : []; return { text: join(own.length ? own : all), sure: own.length > 0 }; };
    const BADGE = /^(Host|Chủ phòng|Người tổ chức|Moderator|Mod|Quản trị viên|Người kiểm duyệt|(?:Top|No\\.?|N[ºo°]\\.?|Hạng|Lv\\.?|Level|Cấp) ?\\d+|#\\d+)\\s+/i;
    for (const row of document.querySelectorAll(${JSON.stringify(sel.row)})) {
      const n = pick(row, ${JSON.stringify(sel.name)}), t = pick(row, ${JSON.stringify(sel.text)});
      if (!n || !t) { out.broken++; continue; }
      out.matched++;
      const name = words(n); let { text, sure } = message(n, t);
      for (let i = 0; i < 4 && !sure && BADGE.test(text + ' '); i++) text = (text + ' ').replace(BADGE, '').trim();
      const href = row.querySelector('a[href*="/@"]')?.getAttribute('href') ?? '', handle = (href.match(/\\/@([\\w.]{2,24})/) ?? [])[1] ?? null, key = name + '\\n' + text;
      if (S.map.get(row) === key) continue;
      S.map.set(row, key);
      if (name && text) out.rows.push({ ...(S.first ? { old: true } : {}), name, text, avatar: row.querySelector('img')?.src ?? null, handle });
    }
    out.ready = out.matched > 0 || !!document.querySelector('[contenteditable="true"]') || [...document.querySelectorAll('video')].some((v) => v.readyState >= 2);
    // A quiet LIVE has no history to skip: after a few seconds of empty chat, the first comment counts.
    if (out.ready) S.since ||= Date.now();
    if (out.matched || (S.since && Date.now() - S.since > 5000)) S.first = false;
    return out;
  })()`;
}
export function isLiveUrl(url: string): boolean {
  try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)tiktok\.com$/.test(u.hostname) && /^\/@[\w.-]+\/live\/?$/.test(u.pathname); } catch { return false; }
}

const READING = 'Đang đọc bình luận hiển thị trên trang LIVE', WAITING = 'Chưa thấy khung chat. Hãy tự đăng nhập trong cửa sổ TikTok nếu được yêu cầu.';

/** EXPERIMENTAL: opt-in, comments only. Stops instead of guessing when the page layout changes; never touches login or CAPTCHA. */
export class VisibleUiAdapter implements LiveAdapter {
  readonly id = 'visible-ui';
  onEvent: (e: LiveEvent) => void = () => {};
  onStatus: (s: ConnectorState, d: string) => void = () => {};
  private timer: ReturnType<typeof setTimeout> | null = null;
  private session = ''; private seq = 0; private run = 0; private url = '';
  private seen = new Set<string>(); private started = false; private blankSince = 0; private reloads = 0; private lastReload = 0;
  constructor(private port: BrowserPort, private selectors: () => Settings['selectors'], private intervalMs = 1000, private blankMs = 45e3) {
    port.onClosed = () => { if (this.session) { this.stop(); this.onStatus('DISCONNECTED', 'Cửa sổ TikTok đã đóng'); } };
  }
  async connect(url: string): Promise<void> {
    if (!isLiveUrl(url)) throw new Error('Đường dẫn phải có dạng https://www.tiktok.com/@ten_tai_khoan/live');
    // Pressing connect again while it works must not reload the page.
    if (this.session && this.url === url && this.reading) { this.onStatus('RECEIVING', READING); return; }
    this.stop();
    const run = this.run;
    this.session = Date.now().toString(36); this.seq = 0; this.url = url; this.seen.clear(); this.started = false; this.blankSince = 0; this.reloads = 0;
    this.onStatus('CONNECTING', 'Đang mở trang LIVE…');
    for (let i = 0; ; i++) {
      try { await this.port.open(url); break; }
      catch (e) {
        if (i >= 3 || run !== this.run) { this.stop(); this.onStatus('ERROR', `Không mở được trang LIVE: ${e instanceof Error ? e.message : e}`); return; }
        this.onStatus('CONNECTING', `Thử lại lần ${i + 1}…`);
        await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
      }
    }
    if (run !== this.run) return;
    this.onStatus('WAITING_FOR_CHAT', WAITING);
    this.loop(run, 0);
  }
  private loop(run: number, brokenScans: number): void {
    this.timer = setTimeout(async () => {
      let broken = brokenScans, ready = false;
      try {
        const r = await this.port.scan(scanScript(this.selectors()));
        if (run !== this.run) return;
        ready = r.ready ?? r.matched > 0;
        if (r.verify) { ready = true; this.say('WAITING_FOR_CHAT', 'TikTok yêu cầu xác minh – hãy tự hoàn thành trong cửa sổ TikTok.'); }
        if (r.broken > 0 && r.matched === 0) {
          if (++broken >= 5) { this.stop(); this.onStatus('PARSER_ERROR', 'Giao diện TikTok đã thay đổi – đã dừng đọc để tránh sai dữ liệu. Cập nhật selector trong Admin hoặc dùng chế độ thủ công.'); return; }
        } else broken = 0;
        if (ready && !r.verify) { if (r.matched || this.reading) this.say('RECEIVING', READING); else this.say('WAITING_FOR_CHAT', 'Đã vào phiên LIVE, đang chờ bình luận đầu tiên'); }
        for (const x of r.rows) this.row(x);
        if (r.matched) this.started = true;
      } catch { if (run !== this.run) return; }
      await this.recover(ready);
      if (run === this.run) this.loop(run, broken);
    }, this.intervalMs);
  }
  /** Comments found when a page opens were there before – except after a reload in mid-LIVE, when those not seen yet arrived meanwhile. */
  private row(x: VisibleRow): void {
    const key = x.name + '\n' + x.text, known = this.seen.has(key);
    this.seen.delete(key); this.seen.add(key); if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value!);
    if (x.old && (!this.started || known)) return;
    this.onEvent({ v: 1, id: `ui:${this.session}:${this.seq++}`, kind: 'comment', source: 'VISIBLE_UI_AUTOMATION', reliability: 'LOW', timestamp: Date.now(), actor: { name: x.name, ...(x.handle ? { id: '@' + x.handle } : {}), ...(x.avatar ? { avatarUrl: x.avatar } : {}) }, text: x.text.slice(0, 500) });
  }
  /** A page stuck on its grey frame is opened again, a few times and ever more slowly; then the host is told what to do. */
  private async recover(ready: boolean): Promise<void> {
    const now = Date.now();
    if (ready) { this.blankSince = 0; if (now - this.lastReload > 10 * this.blankMs) this.reloads = 0; return; }
    this.blankSince ||= now;
    const blank = now - this.blankSince;
    if (blank < this.blankMs / 4) return;
    if (this.reloads >= 3) { this.say('WAITING_FOR_CHAT', 'Trang TikTok vẫn trống sau 3 lần mở lại. Kiểm tra phiên LIVE còn phát, chờ vài phút rồi nhấn Ngắt và Kết nối lại'); return; }
    this.say('WAITING_FOR_CHAT', 'Trang TikTok đang trống, chưa đọc được bình luận. Nếu không tự hiện lại, game sẽ mở lại trang');
    if (blank < this.blankMs * 2 ** this.reloads) return;
    this.reloads++; this.lastReload = now; this.blankSince = 0;
    this.say('CONNECTING', `Trang TikTok trống, đang mở lại (lần ${this.reloads}/3)`);
    try { await this.port.open(this.url); } catch { /* the next scans decide */ }
  }
  private last = ''; private reading = false;
  private say(s: ConnectorState, d: string): void { this.reading = s === 'RECEIVING'; if (this.last !== s + d) { this.last = s + d; this.onStatus(s, d); } }
  private stop(): void { this.run++; this.session = ''; this.last = ''; this.reading = false; if (this.timer) clearTimeout(this.timer); this.timer = null; }
  async disconnect(): Promise<void> { this.stop(); await this.port.close(); this.onStatus('DISCONNECTED', 'Đã ngắt kết nối – đang dùng chế độ thủ công'); }
}

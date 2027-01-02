import type { ConnectorState, LiveEvent, Settings } from '../../../Shared/contracts/index.ts';
import type { LiveAdapter } from '../adapter.ts';

export interface VisibleRow { name: string; text: string; avatar: string | null; handle: string | null }
export interface ScanResult { rows: VisibleRow[]; matched: number; broken: number; verify: boolean }
/** Minimal browser surface; Desktop provides a real, visible Electron window the host signs in to by hand. */
export interface BrowserPort {
  open(url: string): Promise<void>;
  scan(script: string): Promise<ScanResult>;
  close(): Promise<void>;
  onClosed: () => void;
}
/** Runs inside the page (isolated world). Reads only what is already visible on screen. First scan only marks history as seen. */
export function scanScript(sel: Settings['selectors']): string {
  return `(() => {
    const S = globalThis.__busTripSeen ??= { map: new WeakMap(), first: true };
    const out = { rows: [], matched: 0, broken: 0, verify: !!document.querySelector('[class*="captcha" i],[id*="captcha" i]') };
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
      if (!S.first && name && text) out.rows.push({ name, text, avatar: row.querySelector('img')?.src ?? null, handle });
    }
    if (out.matched) S.first = false;
    return out;
  })()`;
}
export function isLiveUrl(url: string): boolean {
  try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)tiktok\.com$/.test(u.hostname) && /^\/@[\w.-]+\/live\/?$/.test(u.pathname); } catch { return false; }
}

/** EXPERIMENTAL: opt-in, comments only. Stops instead of guessing when the page layout changes; never touches login or CAPTCHA. */
export class VisibleUiAdapter implements LiveAdapter {
  readonly id = 'visible-ui';
  onEvent: (e: LiveEvent) => void = () => {};
  onStatus: (s: ConnectorState, d: string) => void = () => {};
  private timer: ReturnType<typeof setTimeout> | null = null;
  private session = ''; private seq = 0; private run = 0;
  constructor(private port: BrowserPort, private selectors: () => Settings['selectors'], private intervalMs = 1000) {
    port.onClosed = () => { if (this.session) { this.stop(); this.onStatus('DISCONNECTED', 'Cửa sổ TikTok đã đóng'); } };
  }
  async connect(url: string): Promise<void> {
    if (!isLiveUrl(url)) throw new Error('Đường dẫn phải có dạng https://www.tiktok.com/@ten_tai_khoan/live');
    this.stop();
    const run = this.run;
    this.session = Date.now().toString(36); this.seq = 0;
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
    this.onStatus('WAITING_FOR_CHAT', 'Chưa thấy khung chat. Hãy tự đăng nhập trong cửa sổ TikTok nếu được yêu cầu.');
    this.loop(run, 0, false);
  }
  private loop(run: number, brokenScans: number, receiving: boolean): void {
    this.timer = setTimeout(async () => {
      let broken = brokenScans, rec = receiving;
      try {
        const r = await this.port.scan(scanScript(this.selectors()));
        if (run !== this.run) return;
        if (r.verify) this.onStatus('WAITING_FOR_CHAT', 'TikTok yêu cầu xác minh – hãy tự hoàn thành trong cửa sổ TikTok.');
        if (r.broken > 0 && r.matched === 0) {
          if (++broken >= 5) { this.stop(); this.onStatus('PARSER_ERROR', 'Giao diện TikTok đã thay đổi – đã dừng đọc để tránh sai dữ liệu. Cập nhật selector trong Admin hoặc dùng chế độ thủ công.'); return; }
        } else broken = 0;
        if (r.matched && !rec) { rec = true; this.onStatus('RECEIVING', 'Đang đọc bình luận hiển thị trên trang LIVE'); }
        for (const x of r.rows) this.onEvent({ v: 1, id: `ui:${this.session}:${this.seq++}`, kind: 'comment', source: 'VISIBLE_UI_AUTOMATION', reliability: 'LOW', timestamp: Date.now(), actor: { name: x.name, ...(x.handle ? { id: '@' + x.handle } : {}), ...(x.avatar ? { avatarUrl: x.avatar } : {}) }, text: x.text.slice(0, 500) });
      } catch { if (run !== this.run) return; }
      this.loop(run, broken, rec);
    }, this.intervalMs);
  }
  private stop(): void { this.run++; this.session = ''; if (this.timer) clearTimeout(this.timer); this.timer = null; }
  async disconnect(): Promise<void> { this.stop(); await this.port.close(); this.onStatus('DISCONNECTED', 'Đã ngắt kết nối – đang dùng chế độ thủ công'); }
}

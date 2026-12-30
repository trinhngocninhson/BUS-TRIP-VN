import type { ConnectorState, LiveEvent, Settings } from '../../../Shared/contracts/index.ts';
import type { LiveAdapter } from '../adapter.ts';

export interface VisibleRow { name: string; text: string; avatar: string | null }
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
    for (const row of document.querySelectorAll(${JSON.stringify(sel.row)})) {
      const n = row.querySelector(${JSON.stringify(sel.name)}), t = row.querySelector(${JSON.stringify(sel.text)});
      if (!n || !t) { out.broken++; continue; }
      out.matched++;
      const name = n.textContent.trim(), text = t.textContent.trim(), key = name + '\\n' + text;
      if (S.map.get(row) === key) continue;
      S.map.set(row, key);
      if (!S.first && name && text) out.rows.push({ name, text, avatar: row.querySelector('img')?.src ?? null });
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
        for (const x of r.rows) this.onEvent({ v: 1, id: `ui:${this.session}:${this.seq++}`, kind: 'comment', source: 'VISIBLE_UI_AUTOMATION', reliability: 'LOW', timestamp: Date.now(), actor: { name: x.name, ...(x.avatar ? { avatarUrl: x.avatar } : {}) }, text: x.text.slice(0, 500) });
      } catch { if (run !== this.run) return; }
      this.loop(run, broken, rec);
    }, this.intervalMs);
  }
  private stop(): void { this.run++; this.session = ''; if (this.timer) clearTimeout(this.timer); this.timer = null; }
  async disconnect(): Promise<void> { this.stop(); await this.port.close(); this.onStatus('DISCONNECTED', 'Đã ngắt kết nối – đang dùng chế độ thủ công'); }
}

import { join } from 'node:path';
import { BrowserWindow, session } from 'electron';
import type { BrowserPort, ScanResult } from '../TikTokConnector/src/adapters/visibleUi.ts';
/** Visible TikTok window with its own profile. The host signs in by hand; cookies stay in that profile and are never read or logged. */
export class TikTokWindow implements BrowserPort {
  private win: BrowserWindow | null = null; private seq = 0; private waiting = new Map<number, (r: ScanResult | null) => void>(); onClosed: () => void = () => {};
  constructor(private log: (m: string) => void = () => {}, private allowHttp = false) {}
  private make(): BrowserWindow {
    const ses = session.fromPartition('persist:tiktok'); ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
    const w = new BrowserWindow({ width: 1100, height: 760, title: 'TikTok LIVE – đăng nhập thủ công tại đây', autoHideMenuBar: true, webPreferences: { preload: join(__dirname, 'tiktokPreload.cjs'), session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } }), c = w.webContents; c.setAudioMuted(true);
    const ok = (u: string): boolean => { try { return new URL(u).protocol === 'https:' || this.allowHttp; } catch { return false; } }; c.on('will-navigate', (e, u) => { if (!ok(u)) e.preventDefault(); }); c.setWindowOpenHandler(({ url: u }) => ({ action: ok(u) ? 'allow' : 'deny' }));
    // Only the path is logged: queries may carry session data.
    const path = (u: string): string => { try { return new URL(u).pathname; } catch { return '?'; } };
    c.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) this.log(`tiktok: tải trang ${path(e.url)}`); });
    c.on('did-fail-load', (_e, code, desc, u, main) => { if (main) this.log(`tiktok: tải lỗi ${code} ${desc} ${path(u)}`); });
    c.on('render-process-gone', (_e, d) => { this.log(`tiktok: trang dừng đột ngột (${d.reason})`); });
    c.ipc.on('scanned', (_e, id: number, r: ScanResult | null) => { this.waiting.get(id)?.(r); });
    w.on('closed', () => { if (this.win === w) { this.win = null; this.onClosed(); } });
    return w;
  }
  /** Resolves once the page is there to read; images and video may go on loading. A page that redirects itself is not an error. */
  async open(url: string): Promise<void> {
    const w = this.win && !this.win.isDestroyed() ? this.win : (this.win = this.make()), c = w.webContents;
    await new Promise<void>((res, rej) => {
      const end = (e?: Error): void => { clearTimeout(t); c.off('dom-ready', ready); e ? rej(e) : res(); }, ready = (): void => end();
      const t = setTimeout(() => end(new Error('trang không trả lời sau 30 giây')), 30e3);
      c.once('dom-ready', ready); w.once('closed', () => end(new Error('cửa sổ đã đóng')));
      w.loadURL(url).then(() => end(), (e: { code?: string; message: string }) => { if (e.code !== 'ERR_ABORTED') end(new Error(e.code ?? e.message)); });
    });
  }
  async scan(script: string): Promise<ScanResult> {
    if (!this.win) throw new Error('closed');
    const id = ++this.seq, r = await new Promise<ScanResult | null>((res) => { const t = setTimeout(() => res(null), 4000); this.waiting.set(id, (x) => { clearTimeout(t); res(x); }); this.win!.webContents.send('scan', id, script); });
    this.waiting.delete(id); if (!r) throw new Error('no answer'); return r;
  }
  async close(): Promise<void> { const w = this.win; this.win = null; w?.destroy(); }
}

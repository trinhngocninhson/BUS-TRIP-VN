import { BrowserWindow, session } from 'electron';
import type { BrowserPort, ScanResult } from '../TikTokConnector/src/adapters/visibleUi.ts';
/** Visible TikTok window with its own profile. The host signs in by hand; cookies stay in that profile and are never read or logged. */
export class TikTokWindow implements BrowserPort {
  private win: BrowserWindow | null = null; onClosed: () => void = () => {};
  async open(url: string): Promise<void> {
    if (!this.win || this.win.isDestroyed()) {
      const ses = session.fromPartition('persist:tiktok'); ses.setPermissionRequestHandler((_w, _p, cb) => cb(false));
      this.win = new BrowserWindow({ width: 1100, height: 760, title: 'TikTok LIVE – đăng nhập thủ công tại đây', autoHideMenuBar: true, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } }); this.win.webContents.setAudioMuted(true);
      const ok = (u: string): boolean => { try { return new URL(u).protocol === 'https:'; } catch { return false; } }; this.win.webContents.on('will-navigate', (e, u) => { if (!ok(u)) e.preventDefault(); }); this.win.webContents.setWindowOpenHandler(({ url: u }) => ({ action: ok(u) ? 'allow' : 'deny' }));
      this.win.on('closed', () => { this.win = null; this.onClosed(); });
    }
    await this.win.loadURL(url);
  }
  async scan(script: string): Promise<ScanResult> { if (!this.win) throw new Error('closed'); return (await this.win.webContents.executeJavaScriptInIsolatedWorld(991, [{ code: script }])) as ScanResult; }
  async close(): Promise<void> { const w = this.win; this.win = null; w?.removeAllListeners('closed'); w?.destroy(); }
}

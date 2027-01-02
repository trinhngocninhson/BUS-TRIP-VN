import { app } from 'electron';
import electronUpdater from 'electron-updater';
import type { UpdateState } from '../Shared/desktop.d.ts';
/** Self-update from GitHub Releases. Downloads are checked against the SHA-512 in latest.yml by electron-updater. */
export class Updater {
  state: UpdateState = { state: app.isPackaged && process.platform === 'win32' ? 'idle' : 'unsupported' }; onState: (s: UpdateState) => void = () => {};
  constructor(private beforeInstall: () => Promise<void>, private log: (m: string) => void) {
    if (this.state.state === 'unsupported') return; const u = electronUpdater.autoUpdater; u.autoDownload = false; u.autoInstallOnAppQuit = true; u.logger = null;
    u.on('checking-for-update', () => this.set({ state: 'checking' })); u.on('update-not-available', () => this.set({ state: 'none' })); u.on('update-available', (i) => this.set({ state: 'available', version: i.version })); u.on('download-progress', (p) => this.set({ ...this.state, state: 'downloading', percent: p.percent })); u.on('update-downloaded', (i) => this.set({ state: 'ready', version: i.version }));
    u.on('error', (e) => { this.log(`update: ${e.message}`); this.set({ state: 'error', message: /net::|ENOTFOUND|ETIMEDOUT|ECONN/.test(e.message) ? 'Không kết nối được GitHub' : /404|latest\.yml/.test(e.message) ? 'Chưa có bản phát hành trên GitHub' : 'Không cập nhật được, hãy thử lại' }); });
  }
  private set(s: UpdateState): void { this.state = s; this.onState(s); }
  /** CI update test: install silently without relaunching the app. */
  async installForTest(): Promise<void> { await this.beforeInstall(); electronUpdater.autoUpdater.quitAndInstall(true, false); }
  async run(a: 'check' | 'download' | 'install'): Promise<void> {
    if (this.state.state === 'unsupported') throw new Error('Tự cập nhật chỉ có ở bản cài đặt Windows'); const u = electronUpdater.autoUpdater;
    if (a === 'install') { if (this.state.state !== 'ready') throw new Error('Chưa tải xong bản cập nhật'); await this.beforeInstall(); u.quitAndInstall(true, true); return; }
    try { if (a === 'check') await u.checkForUpdates(); else await u.downloadUpdate(); } catch { /* reported through the error event */ }
  }
}

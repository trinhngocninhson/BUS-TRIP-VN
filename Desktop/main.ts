import { app, BrowserWindow, dialog, ipcMain, screen, shell } from 'electron';
import { appendFileSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startServer, type RunningServer } from '../Backend/src/server.ts';
import { checkChatReader } from '../TikTokConnector/src/chatCases.ts';
import { DEFAULT_SETTINGS } from '../Backend/src/services/content.ts';
import { VisibleUiAdapter } from '../TikTokConnector/src/adapters/visibleUi.ts';
import { TikTokWindow } from './tiktokWindow.ts';
import { Updater } from './updater.ts';

/** Self-test: the chat reader against saved page layouts, in the real TikTok window without network. */
async function chatReaderCheck(): Promise<string[]> {
  const w = new TikTokWindow(log);
  try { await w.open('data:text/html,<body></body>'); return await checkChatReader(DEFAULT_SETTINGS.selectors, (js) => w.scan(js)); } catch (e) { return [String(e)]; } finally { await w.close(); }
}
const arg = (n: string): string | undefined => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3), SMOKE = arg('smoke-test'), UPDATE_TEST = arg('update-test'), CHAT_TEST = arg('chat-test');
if (arg('user-data')) app.setPath('userData', arg('user-data')!);
if (SMOKE) { app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.commandLine.appendSwitch('disable-background-timer-throttling'); app.commandLine.appendSwitch('disable-renderer-backgrounding'); app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); }
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
let server: RunningServer | null = null, gameWin: BrowserWindow | null = null, adminWin: BrowserWindow | null = null, closing = false;
const logFile = (): string => join(app.getPath('userData'), 'app.log');
const log = (m: string): void => { try { mkdirSync(app.getPath('userData'), { recursive: true }); if ((statSync(logFile(), { throwIfNoEntry: false })?.size ?? 0) > 2e6) writeFileSync(logFile(), ''); appendFileSync(logFile(), `${new Date().toISOString()} ${m.replace(/token=[a-f0-9]+/g, 'token=***')}\n`); } catch { /* logging must never crash the app */ } };

function make(kind: 'Game' | 'Admin'): BrowserWindow {
  const area = screen.getPrimaryDisplay().workAreaSize, game = kind === 'Game';
  const w = new BrowserWindow({ width: SMOKE ? 960 : Math.min(game ? 1600 : 1280, area.width), height: SMOKE ? 540 : Math.min(game ? 940 : 860, area.height), minWidth: 900, minHeight: 560, backgroundColor: game ? '#000000' : '#f3efe4', title: game ? 'BUS TRIP VIETNAM 3D' : 'BUS TRIP – Bảng điều khiển', autoHideMenuBar: true, webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  w.removeMenu(); const origin = `http://127.0.0.1:${server!.port}`; w.webContents.on('will-navigate', (e, u) => { if (!u.startsWith(origin)) e.preventDefault(); }); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('console-message', (e) => { if (e.level === 'error' || e.message.startsWith('[boot]') || (SMOKE && e.message.startsWith('smoke'))) log(`${kind}: ${e.message}`); }); w.webContents.on('render-process-gone', (_e, d) => { log(`${kind} gone: ${d.reason}`); if (!closing && d.reason !== 'clean-exit') setTimeout(() => { if (!w.isDestroyed()) w.reload(); }, 1000); });
  void w.loadURL(`${origin}/${kind}/index.html?token=${server!.token}${game && SMOKE ? '&smoke=1' : ''}`); return w;
}
const openAdmin = (): void => { if (adminWin && !adminWin.isDestroyed()) { adminWin.show(); adminWin.focus(); return; } adminWin = make('Admin'); adminWin.on('closed', () => { adminWin = null; }); };
async function shutdown(): Promise<void> { if (closing) return; closing = true; log('shutdown: sao lưu'); try { server?.engine.db.backup('auto'); log('shutdown: đóng máy chủ'); await Promise.race([server?.close(), new Promise((r) => setTimeout(r, 10e3))]); } catch (e) { log(String(e)); } log('shutdown: xong'); }

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { gameWin?.show(); gameWin?.focus(); });
  void app.whenReady().then(async () => {
    const dataDir = join(app.getPath('userData'), 'data'), tiktok = new TikTokWindow(log), updater = new Updater(shutdown, log), adapter = new VisibleUiAdapter(tiktok, () => server!.engine.settings.selectors);
    server = await startServer({ dataDir, webDir: join(__dirname, '../web'), port: 0, version: app.getVersion(), ports: { devMode: !app.isPackaged, connect: () => adapter.connect(server!.engine.settings.liveUrl), disconnect: () => adapter.disconnect(), update: (a) => updater.run(a), openFolder: async (k) => { const e = await shell.openPath(k === 'data' ? dataDir : join(dataDir, k)); if (e) throw new Error(e); } } });
    adapter.onEvent = (e) => { const c = server!.engine.connector; c.lastEventAt = Date.now(); c.received++; server!.ingest(e); };
    adapter.onStatus = (state, detail) => { if (closing || !server) return; log(`connector: ${state} ${detail}`); const g = server.engine; try { g.connector = { ...g.connector, adapter: state === 'DISCONNECTED' ? 'manual' : adapter.id, state, detail }; g.db.run('INSERT INTO connector_health(adapter,state,detail,created_at) VALUES(?,?,?,?)', adapter.id, state, detail, Date.now()); g.onChange(); } catch (e) { log(`connector status not saved: ${String(e)}`); } };
    updater.onState = (s) => { for (const w of [gameWin, adminWin]) if (w && !w.isDestroyed()) w.webContents.send('update-state', s); };
    ipcMain.on('open-admin', openAdmin); ipcMain.on('quit', () => app.quit()); ipcMain.on('fullscreen', () => gameWin?.setFullScreen(!gameWin.isFullScreen())); ipcMain.on('open-external', (_e, u: string) => { try { if (new URL(u).protocol === 'https:') void shell.openExternal(u); } catch { /* ignore */ } });
    ipcMain.handle('update', (_e, a: 'check' | 'download' | 'install') => updater.run(a)); ipcMain.handle('update-state', () => updater.state);
    log(`start ${app.getVersion()} ${process.platform}`);
    if (UPDATE_TEST) { // CI only: exercise check → download → install without any UI
      const note = (m: string): void => appendFileSync(UPDATE_TEST, `${app.getVersion()} ${m}\n`); const st = (): string => updater.state.state; note('running'); await updater.run('check'); note(JSON.stringify(updater.state)); if (st() === 'available') { await updater.run('download'); note(st()); if (st() === 'ready') { note('installing'); await updater.installForTest(); return; } } app.quit(); return;
    }
    gameWin = make('Game'); gameWin.on('closed', () => { gameWin = null; app.quit(); });
    if (CHAT_TEST) { const bad = await chatReaderCheck(); log(`chat-test: ${bad.length ? bad.join('; ') : 'đạt'}`); writeFileSync(CHAT_TEST, JSON.stringify(bad)); await shutdown(); app.exit(bad.length ? 1 : 0); return; }
    if (SMOKE) { const r = await Promise.race([server.smoke, new Promise((res) => setTimeout(() => res({ checks: { timeout: false } }), 20 * 60e3))]) as { checks: Record<string, boolean>; notes?: string[] }; const chat = await chatReaderCheck(); r.checks.chatReader = !chat.length; (r.notes ??= []).push(...chat.map((x) => `chat: ${x}`)); writeFileSync(SMOKE, JSON.stringify({ version: app.getVersion(), platform: process.platform, ...r }, null, 2)); await shutdown(); app.exit(Object.values(r.checks).every(Boolean) ? 0 : 1); return; }
    setTimeout(() => { void updater.run('check').catch(() => {}); }, 6000);
  }).catch((e: unknown) => { log(String(e)); if (!SMOKE) dialog.showErrorBox('Không khởi động được BUS TRIP VIETNAM 3D', e instanceof Error ? e.message : String(e)); app.exit(1); });
  app.on('before-quit', (e) => { if (!closing) { e.preventDefault(); void shutdown().then(() => app.quit()); } });
}

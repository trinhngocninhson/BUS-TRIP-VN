import { ipcRenderer, webFrame } from 'electron';
/** TikTok window only: runs the reader in an isolated world as soon as the app asks. webContents.executeJavaScript would wait until the page has finished loading, which a LIVE page may never do. */
ipcRenderer.on('scan', (_e, id: number, code: string) => { webFrame.executeJavaScriptInIsolatedWorld(991, [{ code }]).then((r) => ipcRenderer.send('scanned', id, r), () => ipcRenderer.send('scanned', id, null)); });

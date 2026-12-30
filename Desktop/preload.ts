import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopBridge, UpdateState } from '../Shared/desktop.d.ts';
const bridge: DesktopBridge = {
  openAdmin: () => ipcRenderer.send('open-admin'), quit: () => ipcRenderer.send('quit'), fullscreen: () => ipcRenderer.send('fullscreen'), openExternal: (u) => ipcRenderer.send('open-external', u),
  update: (a) => ipcRenderer.invoke('update', a) as Promise<void>, updateState: () => ipcRenderer.invoke('update-state') as Promise<UpdateState>, onUpdate: (cb) => { ipcRenderer.on('update-state', (_e, s: UpdateState) => cb(s)); },
};
contextBridge.exposeInMainWorld('desktop', bridge);

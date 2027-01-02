export interface UpdateState { state: 'idle' | 'checking' | 'available' | 'none' | 'downloading' | 'ready' | 'error' | 'unsupported'; version?: string; percent?: number; message?: string; notes?: string }
export interface DesktopBridge { openAdmin(): void; quit(): void; fullscreen(): void; openExternal(url: string): void; update(a: 'check' | 'download' | 'install'): Promise<void>; updateState(): Promise<UpdateState>; onUpdate(cb: (s: UpdateState) => void): void }
declare global { interface Window { desktop?: DesktopBridge } }

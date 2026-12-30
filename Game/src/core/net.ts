import type { ClientMessage, ServerMessage, Snapshot } from '../../../Shared/contracts/index.ts';
const q = new URLSearchParams(location.search);
export const params = q; const token = q.get('token') ?? '';
/** Game-side backend link with automatic reconnect; the game keeps running while disconnected. */
export class Net {
  snap: Snapshot | null = null; onMessage: (m: ServerMessage) => void = () => {}; private ws: WebSocket | null = null; private outbox: string[] = []; private delay = 500;
  constructor() { this.open(); }
  private open(): void {
    const ws = new WebSocket(`ws://${location.host}/ws?role=game&token=${token}`); this.ws = ws;
    ws.onopen = () => { this.delay = 500; for (const m of this.outbox.splice(0)) ws.send(m); };
    ws.onmessage = (e) => { const m = JSON.parse(String(e.data)) as ServerMessage; if (m.type === 'snapshot') this.snap = m.data; this.onMessage(m); };
    ws.onclose = () => { setTimeout(() => this.open(), this.delay); this.delay = Math.min(8000, this.delay * 2); };
  }
  send(m: ClientMessage): void { const s = JSON.stringify(m); if (this.ws?.readyState === 1) this.ws.send(s); else if (m.type !== 'telemetry' && this.outbox.length < 200) this.outbox.push(s); }
  async cmd(cmd: string, args: unknown = {}): Promise<{ ok?: boolean; error?: string; result?: unknown }> { const r = await fetch('/api/cmd', { method: 'POST', headers: { 'x-session-token': token }, body: JSON.stringify({ cmd, args }) }); return (await r.json()) as { ok?: boolean; error?: string }; }
  async photo(b: Blob, meta: Record<string, string>): Promise<{ id?: number; file?: string; error?: string }> { const r = await fetch(`/api/photo?${new URLSearchParams(meta)}`, { method: 'POST', headers: { 'x-session-token': token }, body: b }); return (await r.json()) as { id?: number; file?: string }; }
  async post(path: string, v: unknown): Promise<void> { const r = await fetch(`/api/${path}`, { method: 'POST', headers: { 'x-session-token': token }, body: JSON.stringify(v) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); }
  avatar(id: number): string { return `/api/avatar/${id}?token=${token}`; }
}

import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { z } from 'zod';
import type { ClientMessage, LiveEvent, ServerMessage } from '../../Shared/contracts/index.ts';
import { EventQueue } from '../../TikTokConnector/src/queue.ts';
import { Db } from './database/db.ts';
import { AvatarCache } from './services/avatars.ts';
import { Engine } from './services/engine.ts';
import { LISTS, runCommand, type Ctx, type Ports } from './api/commands.ts';

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
export interface ServerOptions { dataDir: string; webDir: string; port: number; version: string; token?: string; ports: Ports }
export interface RunningServer { port: number; token: string; engine: Engine; ingest: (e: LiveEvent) => void; broadcast: (m: ServerMessage) => void; smoke: Promise<unknown>; photoDir: string; close(): Promise<void> }

const num = z.number().finite();
const clientSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('action'), action: z.enum(['talk_driver', 'inspect_row', 'greet_passenger', 'announce', 'door_open_at_stop', 'place_sign', 'pickup_item', 'photo_taken', 'board_on_time', 'read_info', 'turn_wheel']), key: z.string().max(60).optional() }),
  z.object({ type: z.literal('scene'), state: z.string().max(60), log: z.string().max(500).optional() }),
  z.object({ type: z.literal('telemetry'), s: num, speed: num, fps: num, quality: z.string().max(10) }),
  z.object({ type: z.literal('status'), status: z.enum(['boarding', 'driving', 'exploring', 'gathering', 'finished']) }),
  z.object({ type: z.literal('checkpoint'), data: z.object({ tripId: num, routeId: z.string(), roadS: num, stopIndex: num, elapsed: num, vehicleId: z.string(), seats: z.record(z.string(), num), player: z.object({ x: num, y: num, z: num, yaw: num }), savedAt: num }) }),
]);

export async function startServer(o: ServerOptions): Promise<RunningServer> {
  const token = o.token ?? randomBytes(24).toString('hex');
  const db = new Db(join(o.dataDir, 'bustrip.sqlite'), join(o.dataDir, 'backups'));
  const engine = new Engine(db, o.version);
  const avatars = new AvatarCache(db, join(o.dataDir, 'avatars'));
  const photoDir = join(o.dataDir, 'photos');
  mkdirSync(photoDir, { recursive: true });
  const clients = new Map<WebSocket, string>();
  const broadcast = (m: ServerMessage): void => { const s = JSON.stringify(m); for (const c of clients.keys()) if (c.readyState === 1 && c.bufferedAmount < 4e6) c.send(s); };
  let pending: ReturnType<typeof setTimeout> | null = null;
  engine.onChange = () => { pending ??= setTimeout(() => { pending = null; broadcast({ type: 'snapshot', data: engine.snapshot() }); }, 80); };
  engine.onMessage = broadcast;

  const process1 = (e: LiveEvent): unknown => {
    const r = engine.ingest(e);
    if (e.actor.avatarUrl && r.status === 'ok') { const u = engine.user(e); void avatars.request(u.id, e.actor.avatarUrl).then((ok) => { if (ok) engine.onChange(); }); }
    return r;
  };
  const queue = new EventQueue(process1);
  queue.start();
  const ctx: Ctx = { engine, avatars, ports: o.ports, ingest: process1 };
  let smokeDone!: (v: unknown) => void;
  const smoke = new Promise<unknown>((r) => { smokeDone = r; });

  const authed = (t: string | null): boolean => { const a = Buffer.from(t ?? ''), b = Buffer.from(token); return a.length === b.length && timingSafeEqual(a, b); };
  const body = (req: IncomingMessage, max: number): Promise<Buffer> => new Promise((res, rej) => {
    const parts: Buffer[] = []; let n = 0;
    req.on('data', (d: Buffer) => { n += d.length; if (n > max) { rej(new Error('Dữ liệu quá lớn')); req.destroy(); } else parts.push(d); }).on('end', () => res(Buffer.concat(parts))).on('error', rej);
  });
  const json = (res: ServerResponse, code: number, v: unknown): void => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(v ?? null)); };
  const sendFile = (res: ServerResponse, file: string, type?: string): void => {
    if (!existsSync(file) || !statSync(file).isFile()) { json(res, 404, { error: 'Không tìm thấy' }); return; }
    res.writeHead(200, { 'content-type': type ?? MIME[extname(file)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff' });
    createReadStream(file).pipe(res);
  };

  const http = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      // Reject DNS-rebinding: only loopback Host headers are served.
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return json(res, 403, { error: 'Host không hợp lệ' });
      if (!url.pathname.startsWith('/api/')) {
        const p = normalize(join(o.webDir, decodeURIComponent(url.pathname)));
        if (!p.startsWith(normalize(o.webDir) + sep)) return json(res, 403, { error: 'Không hợp lệ' });
        return sendFile(res, p.endsWith(sep) ? join(p, 'index.html') : p);
      }
      if (!authed((req.headers['x-session-token'] as string) ?? url.searchParams.get('token'))) return json(res, 401, { error: 'Sai token phiên' });
      const parts = url.pathname.split('/').slice(2);
      if (req.method === 'GET') {
        if (parts[0] === 'state') return json(res, 200, engine.snapshot());
        if (parts[0] === 'list' && parts[1] && Object.hasOwn(LISTS, parts[1])) return json(res, 200, LISTS[parts[1]]!(engine));
        if (parts[0] === 'avatar') { const r = db.get<{ path: string }>("SELECT path FROM passenger_avatars WHERE user_id=? AND status='ok'", Number(parts[1])); return r ? sendFile(res, r.path, 'image/jpeg') : json(res, 404, {}); }
        if (parts[0] === 'photo') { const r = db.get<{ path: string }>('SELECT path FROM photos WHERE id=?', Number(parts[1])); return r ? sendFile(res, r.path) : json(res, 404, {}); }
        if (parts[0] === 'dev') return json(res, 200, { devMode: o.ports.devMode });
      }
      if (req.method === 'POST') {
        if (parts[0] === 'cmd') { const b = JSON.parse((await body(req, 1e5)).toString() || '{}') as { cmd: string; args?: unknown }; return json(res, 200, { ok: true, result: await runCommand(ctx, b.cmd, b.args) }); }
        if (parts[0] === 'photo') {
          const q = z.object({ template: z.enum(['postcard', 'group', 'passport', 'memories']), ratio: z.enum(['9x16', '1x1', '16x9']), location: z.string().max(80) }).parse(Object.fromEntries([...url.searchParams].filter(([k]) => k !== 'token')));
          const buf = await body(req, 3e7);
          if (buf.length < 100 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('Ảnh không phải PNG');
          const trip = engine.trip().id, dir = join(photoDir, `chuyen-${trip}`);
          mkdirSync(dir, { recursive: true });
          const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${q.template}-${q.ratio}.png`);
          writeFileSync(file, buf);
          const id = db.run('INSERT INTO photos(trip_id,path,template,ratio,location,created_at) VALUES(?,?,?,?,?,?)', trip, file, q.template, q.ratio, q.location, Date.now()).id;
          return json(res, 200, { id, file });
        }
        if (parts[0] === 'smoke') { smokeDone(JSON.parse((await body(req, 3e7)).toString())); return json(res, 200, {}); }
      }
      json(res, 404, { error: 'Không tìm thấy' });
    })().catch((e: unknown) => { if (!res.headersSent) json(res, 400, { error: e instanceof Error ? e.message : String(e) }); });
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  http.on('upgrade', (req, sock, head) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const origin = req.headers.origin;
    if (url.pathname !== '/ws' || !authed(url.searchParams.get('token')) || (origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin))) { sock.end('HTTP/1.1 401 Unauthorized\r\n\r\n'); return; }
    wss.handleUpgrade(req, sock, head, (ws) => {
      const role = url.searchParams.get('role') === 'game' ? 'game' : 'admin';
      clients.set(ws, role);
      const sync = (): void => { engine.gameConnected = [...clients.values()].includes('game'); engine.onChange(); };
      sync();
      ws.send(JSON.stringify({ type: 'snapshot', data: engine.snapshot() } satisfies ServerMessage));
      ws.on('error', () => ws.terminate());
      ws.on('close', () => { clients.delete(ws); sync(); });
      ws.on('message', (raw) => {
        if (role !== 'game') return;
        try {
          const m = clientSchema.parse(JSON.parse(String(raw))) as ClientMessage;
          if (m.type === 'action') engine.gameAction(m.action, m.key);
          else if (m.type === 'status') engine.gameStatus(m.status);
          else if (m.type === 'checkpoint') engine.saveCheckpoint(m.data);
          else if (m.type === 'telemetry') engine.telemetry = m;
          else { engine.scene = m.state; if (m.log) engine.log('info', 'scene', m.log); engine.onChange(); }
        } catch (e) { engine.log('warn', 'ws', e instanceof Error ? e.message : String(e)); }
      });
    });
  });
  const second = setInterval(() => { try { engine.tick(); } catch (e) { engine.log('error', 'tick', String(e)); } }, 1000);
  const maint = (): void => { engine.purge(); avatars.purge(engine.settings.retention.avatarDays); db.backup('auto'); };
  maint();
  const hourly = setInterval(maint, 3600e3);
  await new Promise<void>((res, rej) => { http.once('error', rej); http.listen(o.port, '127.0.0.1', res); });
  const port = (http.address() as { port: number }).port;
  return {
    port, token, engine, broadcast, smoke, photoDir, ingest: (e) => { queue.push(e); },
    close: async () => { clearInterval(second); clearInterval(hourly); if (pending) clearTimeout(pending); queue.stop(); for (const c of clients.keys()) c.terminate(); await new Promise((r) => http.close(r)); db.close(); },
  };
}

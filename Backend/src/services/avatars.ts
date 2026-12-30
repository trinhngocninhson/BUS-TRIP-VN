import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from '../database/db.ts';
const MAX = 512 * 1024;
const okHost = (h: string): boolean => /(^|\.)(tiktokcdn(-[a-z]+)?|ttwstatic|tiktokv)\.com$/.test(h);

/** Downloads avatars off the game thread; only TikTok CDN hosts, size- and time-limited. */
export class AvatarCache {
  private busy = new Set<number>();
  constructor(private db: Db, private dir: string, private fetcher: typeof fetch = fetch) { mkdirSync(dir, { recursive: true }); }
  async request(userId: number, url: string): Promise<boolean> {
    let u: URL;
    try { u = new URL(url); } catch { return false; }
    if (u.protocol !== 'https:' || !okHost(u.hostname) || this.busy.has(userId) || this.busy.size > 6) return false;
    const cur = this.db.get<{ status: string; fetched_at: number }>('SELECT * FROM passenger_avatars WHERE user_id=?', userId);
    if (cur && Date.now() - cur.fetched_at < (cur.status === 'ok' ? 7 * 86400e3 : 600e3)) return false;
    this.busy.add(userId);
    let path: string | null = null;
    try {
      const r = await this.fetcher(u, { signal: AbortSignal.timeout(6000), redirect: 'error' });
      const type = r.headers.get('content-type') ?? '';
      if (!r.ok || !/^image\/(jpeg|png|webp)/.test(type) || Number(r.headers.get('content-length') ?? 0) > MAX) throw new Error('avatar không hợp lệ');
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX) throw new Error('avatar quá lớn');
      path = join(this.dir, `${userId}.img`);
      writeFileSync(path, buf);
    } catch { path = null; }
    finally { this.busy.delete(userId); }
    this.db.run('INSERT INTO passenger_avatars VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET url=excluded.url,path=excluded.path,status=excluded.status,fetched_at=excluded.fetched_at',
      userId, u.origin + u.pathname, path, path ? 'ok' : 'failed', Date.now());
    return path !== null;
  }
  remove(userId: number): void { rmSync(join(this.dir, `${userId}.img`), { force: true }); this.db.run('DELETE FROM passenger_avatars WHERE user_id=?', userId); }
  purge(days: number): void { for (const r of this.db.all<{ user_id: number }>('SELECT user_id FROM passenger_avatars WHERE fetched_at<?', Date.now() - days * 86400e3)) this.remove(r.user_id); }
}

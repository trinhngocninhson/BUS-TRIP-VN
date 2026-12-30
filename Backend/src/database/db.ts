import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { MIGRATIONS } from './migrations.ts';

type Val = string | number | null;
export class Db {
  private raw!: DatabaseSync;
  private depth = 0;
  constructor(readonly file: string, readonly backupDir: string) {
    mkdirSync(dirname(file), { recursive: true });
    mkdirSync(backupDir, { recursive: true });
    this.open();
  }
  private open(): void {
    this.raw = new DatabaseSync(this.file);
    this.raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
    const from = this.version();
    if (from > MIGRATIONS.length) { this.raw.close(); throw new Error('Dữ liệu được tạo bởi phiên bản mới hơn. Hãy cập nhật phần mềm.'); }
    if (from > 0 && from < MIGRATIONS.length) this.backup('pre-migration');
    for (let v = from; v < MIGRATIONS.length; v++) this.tx(() => { this.raw.exec(MIGRATIONS[v]!); this.raw.exec(`PRAGMA user_version=${v + 1}`); });
  }
  version(): number { return Number((this.raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version); }
  run(sql: string, ...a: Val[]): { changes: number; id: number } { const r = this.raw.prepare(sql).run(...a); return { changes: Number(r.changes), id: Number(r.lastInsertRowid) }; }
  get<T>(sql: string, ...a: Val[]): T | undefined { return this.raw.prepare(sql).get(...a) as T | undefined; }
  all<T>(sql: string, ...a: Val[]): T[] { return this.raw.prepare(sql).all(...a) as T[]; }
  tx<T>(fn: () => T): T {
    const sp = `sp${this.depth++}`;
    this.raw.exec(`SAVEPOINT ${sp}`);
    try { const r = fn(); this.raw.exec(`RELEASE ${sp}`); return r; }
    catch (e) { this.raw.exec(`ROLLBACK TO ${sp}; RELEASE ${sp}`); throw e; }
    finally { this.depth--; }
  }
  backup(reason: string): string {
    const name = `bustrip-${new Date().toISOString().replace(/[:.]/g, '-')}-${reason}.sqlite`;
    this.raw.prepare('VACUUM INTO ?').run(join(this.backupDir, name));
    const autos = this.listBackups().filter((b) => b.name.endsWith('-auto.sqlite'));
    for (const old of autos.slice(10)) rmSync(join(this.backupDir, old.name));
    return name;
  }
  listBackups(): { name: string; size: number; time: number }[] {
    return readdirSync(this.backupDir).filter((f) => f.endsWith('.sqlite'))
      .map((name) => { const s = statSync(join(this.backupDir, name)); return { name, size: s.size, time: s.mtimeMs }; }).sort((a, b) => b.time - a.time);
  }
  /** Validates the backup fully before touching live data, and keeps a pre-restore copy. */
  restore(name: string): void {
    const src = join(this.backupDir, basename(name));
    if (!existsSync(src)) throw new Error('Không tìm thấy bản sao lưu');
    let ok = false;
    try {
      const t = new DatabaseSync(src, { readOnly: true });
      try {
        const integrity = (t.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check;
        const v = Number((t.prepare('PRAGMA user_version').get() as { user_version: number }).user_version);
        ok = integrity === 'ok' && v > 0 && v <= MIGRATIONS.length;
      } finally { t.close(); }
    } catch { ok = false; }
    if (!ok) throw new Error('Bản sao lưu bị hỏng hoặc không tương thích');
    this.backup('pre-restore');
    this.raw.close();
    rmSync(this.file + '-wal', { force: true }); rmSync(this.file + '-shm', { force: true });
    copyFileSync(src, this.file);
    this.open();
  }
  close(): void { this.raw.close(); }
}

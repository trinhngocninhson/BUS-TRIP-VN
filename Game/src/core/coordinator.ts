export type SceneState =
  | 'BOOT' | 'ROAD_DRIVING' | 'APPROACHING_STOP' | 'VEHICLE_PARKED' | 'PREPARE_DESTINATION' | 'FADE_OUT' | 'SAVE_TRIP_CHECKPOINT' | 'UNLOAD_ROAD_WORLD' | 'LOAD_DESTINATION_WORLD'
  | 'VALIDATE_DESTINATION' | 'PLACE_PLAYER_AND_PASSENGERS' | 'FADE_IN' | 'DESTINATION_ACTIVE' | 'GATHER_PASSENGERS' | 'SAVE_VISIT_RESULT' | 'UNLOAD_DESTINATION_WORLD' | 'LOAD_ROAD_WORLD'
  | 'RESTORE_BUS_AND_DRIVER' | 'VALIDATE_ROAD_WORLD' | 'RECOVERY';
export type Progress = (done: number, total: number) => void;
export interface SceneHooks {
  fade(to: 0 | 1): Promise<void>;
  loading(text: string, progress: { done: number; total: number } | null, error?: string): void;
  prepareDestination(): Promise<void>;
  saveCheckpoint(): void;
  saveVisit(): void;
  unloadRoad(): void;
  unloadDestination(): void;
  loadDestination(p: Progress, signal: AbortSignal): Promise<void>;
  loadRoad(p: Progress, signal: AbortSignal): Promise<void>;
  /** Return an error text when the world is not usable. */
  validateDestination(): string | null;
  validateRoad(): string | null;
  placeAtDestination(): void;
  restoreBus(): void;
  onDestinationActive(): void;
  onRoadActive(visited: boolean): void;
  state(s: SceneState, log: string): void;
}
export interface SceneOptions { timeoutMs: number; retries: number; backoffMs?: number }
/** Owns every world switch. Exactly one world exists at a time; the screen is fully black whenever none is ready. */
export class SceneCoordinator {
  state: SceneState = 'BOOT'; world: 'none' | 'road' | 'destination' = 'none'; readonly log: string[] = [];
  private busy = false; private abort: AbortController | null = null; private cancelled = false;
  constructor(private h: SceneHooks, private o: SceneOptions) {}
  get transitioning(): boolean { return this.busy; }
  private set(s: SceneState, note = ''): void { this.state = s; const l = `${new Date().toISOString().slice(11, 23)} ${s}${note ? ' – ' + note : ''}`; this.log.push(l); if (this.log.length > 200) this.log.shift(); this.h.state(s, l); }
  driving(s: 'ROAD_DRIVING' | 'APPROACHING_STOP' | 'VEHICLE_PARKED'): void { if (!this.busy && this.world === 'road' && this.state !== s) this.set(s); }
  gathering(): void { if (!this.busy && this.state === 'DESTINATION_ACTIVE') this.set('GATHER_PASSENGERS'); }
  cancel(): void { this.cancelled = true; this.abort?.abort(); }
  private async attempt(what: 'destination' | 'road', text: string): Promise<string | null> {
    let err = '';
    for (let i = 0; i <= this.o.retries; i++) {
      if (this.cancelled && what === 'destination') return 'Đã huỷ theo yêu cầu';
      this.set(what === 'road' ? 'LOAD_ROAD_WORLD' : 'LOAD_DESTINATION_WORLD', i ? `thử lại lần ${i}` : '');
      const ac = new AbortController(); this.abort = ac; let timer: ReturnType<typeof setTimeout> | undefined; const t0 = performance.now();
      try {
        this.h.loading(text, null);
        const p: Progress = (done, total) => { if (!ac.signal.aborted) this.h.loading(text, { done, total }); };
        const run = what === 'road' ? this.h.loadRoad(p, ac.signal) : this.h.loadDestination(p, ac.signal); run.catch(() => {});
        await Promise.race([run, new Promise<never>((_, rej) => { timer = setTimeout(() => { ac.abort(); rej(new Error('Quá thời gian tải')); }, this.o.timeoutMs); ac.signal.addEventListener('abort', () => rej(new Error('Đã dừng tải')), { once: true }); })]);
        this.set(what === 'road' ? 'VALIDATE_ROAD_WORLD' : 'VALIDATE_DESTINATION', `tải ${Math.round(performance.now() - t0)} ms`);
        const bad = what === 'road' ? this.h.validateRoad() : this.h.validateDestination(); if (bad) throw new Error(bad);
        this.world = what; return null;
      } catch (e) {
        err = e instanceof Error ? e.message : String(e); this.log.push(`! ${err}`); this.h.loading(text, null, err);
        if (what === 'road') this.h.unloadRoad(); else this.h.unloadDestination();
        await new Promise((r) => setTimeout(r, (this.o.backoffMs ?? 600) * (i + 1)));
      } finally { clearTimeout(timer); this.abort = null; }
    }
    return err || 'Lỗi không xác định';
  }
  private async exclusive(f: () => Promise<boolean>): Promise<boolean> { if (this.busy) return false; this.busy = true; this.cancelled = false; try { return await f(); } finally { this.busy = false; } }
  boot(): Promise<boolean> { return this.exclusive(async () => { const e = await this.attempt('road', 'Đang chuẩn bị đường đi…'); if (e) { this.set('RECOVERY', e); return false; } this.h.restoreBus(); this.set('FADE_IN'); await this.h.fade(0); this.set('ROAD_DRIVING'); this.h.onRoadActive(false); return true; }); }
  /** Road -> destination. On failure the trip falls back to the road world without losing state. */
  toDestination(name: string): Promise<boolean> {
    return this.exclusive(async () => {
      if (this.world !== 'road') return false;
      this.set('PREPARE_DESTINATION'); await this.h.prepareDestination(); this.set('FADE_OUT'); await this.h.fade(1);
      this.set('SAVE_TRIP_CHECKPOINT'); this.h.saveCheckpoint(); this.set('UNLOAD_ROAD_WORLD'); this.world = 'none'; this.h.unloadRoad();
      const e = await this.attempt('destination', `Đang tải ${name}…`); if (e) return this.recoverRoad(e);
      this.set('PLACE_PLAYER_AND_PASSENGERS'); this.h.placeAtDestination(); this.set('FADE_IN'); await this.h.fade(0); this.set('DESTINATION_ACTIVE'); this.h.onDestinationActive(); return true;
    });
  }
  private async recoverRoad(why: string): Promise<boolean> {
    this.set('RECOVERY', `${why} → quay về xe`); const e = await this.attempt('road', 'Đang quay lại xe an toàn…'); if (e) { this.set('RECOVERY', e); this.h.loading('Không khôi phục được tuyến đường. Dữ liệu chuyến đi vẫn an toàn – dùng nút "Quay lại xe an toàn" trong Admin.', null, e); return false; }
    this.set('RESTORE_BUS_AND_DRIVER'); this.h.restoreBus(); this.set('FADE_IN'); await this.h.fade(0); this.set('ROAD_DRIVING'); this.h.onRoadActive(false); return false;
  }
  toRoad(): Promise<boolean> {
    return this.exclusive(async () => {
      if (this.world === 'road') return false;
      const visited = this.world === 'destination';
      if (visited) { if (this.state !== 'GATHER_PASSENGERS') this.set('GATHER_PASSENGERS'); this.set('SAVE_VISIT_RESULT'); this.h.saveVisit(); }
      this.set('FADE_OUT'); await this.h.fade(1); this.set('UNLOAD_DESTINATION_WORLD'); this.world = 'none'; this.h.unloadDestination();
      const e = await this.attempt('road', 'Đang chuẩn bị xe…');
      if (e) { this.set('RECOVERY', e); this.h.loading('Không tải được tuyến đường. Trạng thái chuyến đi đã được lưu – bấm "Quay lại xe an toàn" để thử lại.', null, e); return false; }
      this.h.loading('Đang khôi phục hành trình…', null); this.set('RESTORE_BUS_AND_DRIVER'); this.h.restoreBus(); this.set('FADE_IN'); await this.h.fade(0); this.set('ROAD_DRIVING'); this.h.onRoadActive(visited); return true;
    });
  }
  reloadDestination(name: string): Promise<boolean> {
    return this.exclusive(async () => { if (this.world !== 'destination') return false; this.set('FADE_OUT'); await this.h.fade(1); this.world = 'none'; this.h.unloadDestination(); const e = await this.attempt('destination', `Đang tải ${name}…`); if (e) return this.recoverRoad(e); this.set('PLACE_PLAYER_AND_PASSENGERS'); this.h.placeAtDestination(); this.set('FADE_IN'); await this.h.fade(0); this.set('DESTINATION_ACTIVE'); return true; });
  }
}

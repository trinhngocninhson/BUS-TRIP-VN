import type { LiveEvent } from '../../Shared/contracts/index.ts';
/** Bounded queue with a fixed drain rate so comment bursts can never stall the backend or the game. Gifts survive overflow first. */
export class EventQueue {
  private q: LiveEvent[] = [];
  private seen = new Set<string>();
  dropped = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private sink: (e: LiveEvent) => void, private max = 1000, private perTick = 4) {}
  push(e: LiveEvent): boolean {
    if (this.seen.has(e.id)) return false;
    this.seen.add(e.id);
    if (this.seen.size > 5000) this.seen.delete(this.seen.values().next().value!);
    if (this.q.length >= this.max) {
      const i = this.q.findIndex((x) => x.kind !== 'gift');
      this.dropped++;
      if (i < 0 || e.kind !== 'gift') return false;
      this.q.splice(i, 1);
    }
    this.q.push(e);
    return true;
  }
  /** Hand every pending event to the sink now (used before the sink's target changes). */
  flush(): void { for (const e of this.q.splice(0)) this.sink(e); }
  drain(): void { for (const e of this.q.splice(0, this.perTick)) this.sink(e); }
  get size(): number { return this.q.length; }
  start(): void { this.timer ??= setInterval(() => this.drain(), 100); }
  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null; }
}

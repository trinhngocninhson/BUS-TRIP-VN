import { describe, expect, it } from 'vitest';
import type { LiveEvent } from '../../Shared/contracts/index.ts';
import { EventQueue } from '../src/queue.ts';
import { isLiveUrl, VisibleUiAdapter, type BrowserPort, type ScanResult } from '../src/adapters/visibleUi.ts';

const ev = (id: string, kind: LiveEvent['kind'] = 'comment'): LiveEvent => ({ v: 1, id, kind, source: 'MANUAL', reliability: 'HIGH', timestamp: 0, actor: { name: 'a' } });
const sel = { row: 'r', name: 'n', text: 't' };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
function port(scans: ScanResult[]): BrowserPort { let i = 0; return { open: async () => {}, close: async () => {}, onClosed: () => {}, scan: async () => scans[Math.min(i++, scans.length - 1)]! }; }

describe('queue', () => {
  it('dedupes, bounds, keeps gifts', () => {
    const got: string[] = []; const q = new EventQueue((e) => got.push(e.id), 3, 10);
    ['a', 'a', 'b', 'c', 'd'].forEach((x) => q.push(ev(x))); q.push(ev('g', 'gift'));
    expect(q.size).toBe(3); q.drain(); expect(got).toEqual(['b', 'c', 'g']); expect(q.dropped).toBe(2);
  });
});
describe('visible UI adapter', () => {
  it('accepts only TikTok live URLs', () => { expect(isLiveUrl('https://www.tiktok.com/@a.b/live')).toBe(true); expect(isLiveUrl('https://tiktok.com.evil.io/@a/live')).toBe(false); expect(isLiveUrl('http://www.tiktok.com/@a/live')).toBe(false); });
  it('TEST-018 reports state truthfully and emits labelled comments', async () => {
    const a = new VisibleUiAdapter(port([{ rows: [], matched: 0, broken: 0, verify: false }, { rows: [{ name: 'An', text: 'LÊN XE', avatar: null, handle: null }], matched: 1, broken: 0, verify: false }, { rows: [], matched: 1, broken: 0, verify: false }]), () => sel, 5);
    const st: string[] = [], es: LiveEvent[] = []; a.onStatus = (s) => st.push(s); a.onEvent = (e) => es.push(e);
    await a.connect('https://www.tiktok.com/@a/live'); await wait(80); await a.disconnect();
    expect(st).toEqual(['CONNECTING', 'WAITING_FOR_CHAT', 'RECEIVING', 'DISCONNECTED']); expect(es).toHaveLength(1); expect(es[0]!.source).toBe('VISIBLE_UI_AUTOMATION');
  });
  it('stops instead of guessing when layout changes', async () => {
    const a = new VisibleUiAdapter(port([{ rows: [], matched: 0, broken: 9, verify: false }]), () => sel, 2);
    const st: string[] = []; a.onStatus = (s) => st.push(s); await a.connect('https://www.tiktok.com/@a/live'); await wait(80); expect(st.at(-1)).toBe('PARSER_ERROR');
  });
});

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
  const row = (text: string, old = false) => ({ name: 'An', text, avatar: null, handle: null, ...(old ? { old } : {}) });
  const scan = (ready: boolean, ...rows: ReturnType<typeof row>[]): ScanResult => ({ rows, matched: rows.length, broken: 0, verify: false, ready });
  const go = async (scans: ScanResult[], ms: number, blank = 1e6) => {
    const p = port(scans); let opens = 0; p.open = async () => { opens++; };
    const a = new VisibleUiAdapter(p, () => sel, 5, blank), got: string[] = [], st: string[] = []; a.onEvent = (e) => got.push(e.text!); a.onStatus = (s, d) => st.push(`${s} ${d}`);
    await a.connect('https://www.tiktok.com/@a/live'); await wait(ms); return { a, got, st, opens: () => opens };
  };
  it('after a reload keeps comments that arrived meanwhile, without repeating the others', async () => {
    const r = await go([scan(true, row('cũ', true)), scan(true, row('LÊN XE')), scan(false), scan(true, row('cũ', true), row('LÊN XE', true), row('CHECK IN', true)), scan(true)], 120); await r.a.disconnect();
    expect(r.got).toEqual(['LÊN XE', 'CHECK IN']);
  });
  it('a blank page is never reported as receiving and is reopened at most three times', async () => {
    const r = await go([scan(true, row('x')), scan(false)], 900, 40); await r.a.disconnect();
    expect(r.opens()).toBe(4); expect(r.st.at(-2)).toContain('sau 3 lần');
  });
  it('a quiet LIVE is not reopened, and connecting again while reading does not reload', async () => {
    const q = await go([scan(true)], 200, 20); await q.a.disconnect(); expect(q.opens()).toBe(1);
    const r = await go([scan(true, row('x')), scan(true)], 60); await r.a.connect('https://www.tiktok.com/@a/live'); expect(r.opens()).toBe(1); await r.a.disconnect();
  });
  it('stops instead of guessing when layout changes', async () => {
    const a = new VisibleUiAdapter(port([{ rows: [], matched: 0, broken: 9, verify: false }]), () => sel, 2);
    const st: string[] = []; a.onStatus = (s) => st.push(s); await a.connect('https://www.tiktok.com/@a/live'); await wait(80); expect(st.at(-1)).toBe('PARSER_ERROR');
  });
});

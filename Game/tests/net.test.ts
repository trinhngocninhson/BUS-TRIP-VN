import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
class FakeWs { static last: FakeWs; readyState = 1; onopen = (): void => {}; onmessage = (_: { data: string }): void => {}; onclose = (): void => {}; constructor() { FakeWs.last = this; } send(): void {} }
describe('start-up messages', () => {
  beforeEach(() => { vi.stubGlobal('location', { search: '', host: 'x' }); vi.stubGlobal('WebSocket', FakeWs); });
  afterEach(() => vi.unstubAllGlobals());
  it('keeps the snapshot that arrives before the game listens (black screen in 1.1.0)', async () => {
    const { Net } = await import('../src/core/net.ts'), net = new Net(), got: string[] = [], push = (m: object): void => FakeWs.last.onmessage({ data: JSON.stringify(m) });
    push({ type: 'snapshot', data: { n: 1 } }); push({ type: 'toast', text: 'a' }); push({ type: 'snapshot', data: { n: 2 } });
    net.listen((m) => got.push(m.type === 'snapshot' ? `s${(m.data as unknown as { n: number }).n}` : m.type)); await new Promise((r) => setTimeout(r, 5));
    expect(got).toEqual(['toast', 's2']);
    push({ type: 'snapshot', data: { n: 3 } }); expect(got).toEqual(['toast', 's2', 's3']);
  });
});

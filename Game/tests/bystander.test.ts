import { describe, expect, it } from 'vitest';
import { Bystander, type Act, type Body } from '../src/characters/bystander.ts';
import { rng } from '../src/world/noise.ts';
const body = (): Body => ({ root: { position: { x: 5, y: 0.15, z: -28 }, rotation: { y: Math.PI } }, pose: 'stand', gesture: 'none', walkSpeed: 0, holding: false, faceYaw: 0 });
describe('people waiting at the station', () => {
  it('check the phone out of the pocket, peer at traffic, wave and stroll a short way', () => {
    const h = body(), b = new Bystander(h, rng(3), { acts: ['phone', 'watch', 'wave', 'stroll'], free: (_x, z) => z > -30.5 && z < -27 }), seen = new Set<string>(); let far = 0, still = 0, longest = 0, prev = '', order = '';
    for (let i = 0; i < 60 * 180; i++) { b.update(1 / 60); const p = h.root.position; far = Math.max(far, Math.hypot(p.x - 5, p.z + 28)); expect(p.z).toBeGreaterThan(-30.5); expect(p.z).toBeLessThan(-27);
      const k = h.pose === 'walk' ? 'walk' : h.gesture; seen.add(k); if (k !== prev) { order += k + ' '; prev = k; } still = k === 'none' ? still + 1 / 60 : 0; longest = Math.max(longest, still); }
    for (const k of ['phone', 'pocket', 'watch', 'wave', 'walk']) expect(seen).toContain(k);
    expect(order).toContain('pocket phone pocket'); expect(far).toBeGreaterThan(1.5); expect(far).toBeLessThan(4.6); expect(longest).toBeLessThan(6);
  });
  it('people without room to walk stay put', () => { const h = body(), b = new Bystander(h, rng(1), { acts: ['stroll', 'wave'] as Act[] }); for (let i = 0; i < 3000; i++) b.update(1 / 30); expect(h.root.position).toEqual({ x: 5, y: 0.15, z: -28 }); });
});

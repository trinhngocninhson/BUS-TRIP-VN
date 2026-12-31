import type { Quality } from '../../../Shared/contracts/index.ts';
export type Level = Exclude<Quality, 'AUTO'>;
export interface QualityProfile { level: Level; pixelRatio: number; shadow: number; shadowRange: number; viewDistance: number; grassDistance: number; foliage: number; traffic: number; composer: boolean; msaa: number; bloom: boolean; ao: number; rays: boolean; blur: number; soft: number; spray: number }
export const PROFILES: Record<Level, QualityProfile> = {
  LOW: { level: 'LOW', pixelRatio: 0.75, shadow: 0, shadowRange: 40, viewDistance: 550, grassDistance: 40, foliage: 0.3, traffic: 5, composer: false, msaa: 0, bloom: false, ao: 0, rays: false, blur: 0, soft: 1.5, spray: 250 },
  MEDIUM: { level: 'MEDIUM', pixelRatio: 1, shadow: 1024, shadowRange: 55, viewDistance: 800, grassDistance: 70, foliage: 0.6, traffic: 9, composer: true, msaa: 4, bloom: false, ao: 0, rays: true, blur: 6, soft: 3, spray: 600 },
  HIGH: { level: 'HIGH', pixelRatio: 1, shadow: 2048, shadowRange: 70, viewDistance: 1100, grassDistance: 110, foliage: 1, traffic: 14, composer: true, msaa: 4, bloom: true, ao: 8, rays: true, blur: 8, soft: 4, spray: 1200 },
  ULTRA: { level: 'ULTRA', pixelRatio: 1.25, shadow: 4096, shadowRange: 85, viewDistance: 1400, grassDistance: 150, foliage: 1.35, traffic: 18, composer: true, msaa: 4, bloom: true, ao: 12, rays: true, blur: 12, soft: 5, spray: 1800 },
};
/** Picks a starting level from the GPU name, cores and memory; the frame-time governor corrects it at runtime. */
export function detect(gl: WebGL2RenderingContext): { level: Level; gpu: string } {
  const ext = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 8, cores = navigator.hardwareConcurrency || 4;
  let level: Level = 'MEDIUM';
  if (/swiftshader|llvmpipe|basic render|software/i.test(gpu)) level = 'LOW';
  else if (/RTX\s*(30[78]|4[0-9]{3}|5[0-9]{3})|RX\s*(6[89]|7[789]|9)\d\d/i.test(gpu)) level = 'ULTRA';
  else if (/RTX|GTX\s*1[06][6-8]0|RX\s*(5[6-9]|[67])\d\d|Arc|Apple M/i.test(gpu)) level = 'HIGH';
  else if (/Intel.*(HD|UHD)/i.test(gpu)) level = 'LOW';
  if (mem < 4 || cores < 4) level = 'LOW';
  return { level, gpu };
}
/** Adjusts render scale toward the FPS target; reports when even the lowest scale is too slow so the level can drop. */
export class Governor {
  scale = 1; private acc = 0; private n = 0; private bad = 0; fps = 60;
  update(dt: number, target: number): 'drop' | null {
    this.acc += dt; this.n++;
    if (this.acc < 1.5) return null;
    this.fps = this.n / this.acc; this.acc = 0; this.n = 0;
    if (this.fps < target * 0.85) this.scale = Math.max(0.55, this.scale - 0.08); else if (this.fps > target * 0.97) this.scale = Math.min(1, this.scale + 0.03);
    this.bad = this.scale <= 0.56 && this.fps < target * 0.7 ? this.bad + 1 : 0;
    if (this.bad >= 4) { this.bad = 0; this.scale = 0.8; return 'drop'; }
    return null;
  }
}

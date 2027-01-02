import * as THREE from 'three';
import type { SeatDef, VehicleDefinition } from '../../../Shared/vehicles.ts';
import { canvasTex, std, TEX } from '../world/materials.ts';
import { at, Builder, instanced, mesh } from '../world/geo.ts';
import { smooth } from '../world/noise.ts';

export interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }
interface Floor { x0: number; x1: number; z0: number; z1: number; y: (x: number, z: number) => number }
const R = 0.32;
/** Fully modelled bus: windowed shell, matching interior, working door, wheels, lights, seats and walkable collision. */
export class Bus {
  readonly group = new THREE.Group(); // positioned on the road
  readonly body = new THREE.Group();  // suspension roll/pitch
  private wheels: { spin: THREE.Group; steer: THREE.Group; front: boolean }[] = [];
  private doors: THREE.Group[] = []; private steering = new THREE.Group(); private brakeMat: THREE.MeshStandardMaterial; private headMat: THREE.MeshStandardMaterial; private blinkMat: THREE.MeshStandardMaterial; private cabin: THREE.PointLight[] = []; private beams: THREE.SpotLight[] = [];
  doorOpen = 0; doorTarget = 0; blink = false;
  readonly obstacles: Box[] = []; private floors: Floor[] = []; readonly halfW: number; readonly stairZ: [number, number] = [2.75, 5.35];
  constructor(readonly def: VehicleDefinition, headlights: boolean) {
    const { length: L, width: W, height: H, floorY: F } = def, hw = W / 2, hl = L / 2;
    this.halfW = hw; this.group.add(this.body);
    this.brakeMat = new THREE.MeshStandardMaterial({ color: '#8c0f0f', emissive: '#ff1a10', emissiveIntensity: 0.15, roughness: 0.25 });
    this.headMat = new THREE.MeshStandardMaterial({ color: '#f5f7fa', emissive: '#fff3d6', emissiveIntensity: 0.3, roughness: 0.08, metalness: 0.3 });
    this.blinkMat = new THREE.MeshStandardMaterial({ color: '#b36a12', emissive: '#ff8c1a', emissiveIntensity: 0, roughness: 0.3 });
    // ---- Shell: a rounded-rectangle footprint lofted upwards with real openings ----
    const zs: number[] = [], add = (...v: number[]): void => { zs.push(...v); };
    const winZ: [number, number][] = [], wz0 = def.door[1] + 0.12, wz1 = hl - 0.75, nW = Math.max(3, Math.round((wz1 - wz0) / 1.55));
    for (let i = 0; i < nW; i++) { const a = wz0 + ((wz1 - wz0) * i) / nW + 0.05, b = wz0 + ((wz1 - wz0) * (i + 1)) / nW - 0.05; winZ.push([a, b]); add(a, b); }
    add(-hl + R, hl - R, def.door[0], def.door[1]);
    for (const w of def.wheelZ) add(w - 0.62, w + 0.62);
    const cols = [...new Set(zs.map((z) => +z.toFixed(3)))].filter((z) => z >= -hl + R - 1e-6 && z <= hl - R + 1e-6).sort((a, b) => a - b);
    type Node = { x: number; z: number; nx: number; nz: number; side: 'L' | 'R' | 'F' | 'B' | 'C' };
    const ring: Node[] = [], corner = (cx: number, cz: number, a0: number): void => { for (let k = 1; k < 6; k++) { const a = a0 + (k / 6) * (Math.PI / 2); ring.push({ x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R, nx: Math.cos(a), nz: Math.sin(a), side: 'C' }); } };
    for (const z of cols) ring.push({ x: hw, z, nx: 1, nz: 0, side: 'R' });                       // right side, front -> back
    corner(hw - R, hl - R, 0);
    for (let k = 0; k <= 6; k++) ring.push({ x: (hw - R) * (1 - k / 3), z: hl, nx: 0, nz: 1, side: 'B' });
    corner(-hw + R, hl - R, Math.PI / 2);
    for (const z of [...cols].reverse()) ring.push({ x: -hw, z, nx: -1, nz: 0, side: 'L' });
    corner(-hw + R, -hl + R, Math.PI);
    for (let k = 0; k <= 8; k++) ring.push({ x: -(hw - R) * (1 - k / 4), z: -hl, nx: 0, nz: -1, side: 'F' });
    corner(hw - R, -hl + R, Math.PI * 1.5);
    const wins = def.windows, wsTop = Math.min(H - 0.32, wins.at(-1)!.y1 + 0.1), wsLow = wins[0]!.y0 - 0.35;
    const ys = [...new Set([0.32, 0.62, 1.12, wsLow, ...wins.flatMap((w) => [w.y0, w.y1]), wsTop, H - 0.42, H - 0.24, H - 0.12, H - 0.04].map((y) => +y.toFixed(3)))].sort((a, b) => a - b);
    const inset = (y: number): number => 0.05 * smooth(1.3, H - 0.4, y) + (y > H - 0.42 ? 0.42 * (1 - Math.sqrt(Math.max(0, 1 - Math.pow((y - H + 0.42) / 0.42, 2)))) : 0);
    const shape = (n: Node, y: number, off: number): THREE.Vector3 => { const i = inset(y) + off, bow = n.nz < -0.01 ? 0.13 * (1 - Math.pow(n.x / hw, 2)) + 0.13 * smooth(1.2, H, y) * n.nz : 0; return new THREE.Vector3(n.x - n.nx * i, y, n.z - n.nz * i - (n.nz < -0.01 ? bow : 0)); };
    const classify = (a: Node, b: Node, y0: number, y1: number): 'solid' | 'glass' | 'gap' => {
      const ym = (y0 + y1) / 2, zm = (a.z + b.z) / 2, side = a.side === b.side ? a.side : 'C';
      if (side === 'R' && zm > def.door[0] && zm < def.door[1] && ym < Math.min(wins[0]!.y1 + 0.05, F + 1.95)) return 'gap';
      if ((side === 'R' || side === 'L') && ym < 1.12 && def.wheelZ.some((w) => Math.abs(zm - w) < 0.62)) return 'gap';
      const inWin = wins.some((w) => ym > w.y0 && ym < w.y1);
      if ((side === 'R' || side === 'L') && inWin && winZ.some(([p, q]) => zm > p && zm < q)) return 'glass';
      if (side === 'L' && inWin && zm > -hl + R && zm < def.door[1]) return 'glass';
      if ((side === 'F' || (side === 'C' && zm < 0)) && ym > wsLow && ym < wsTop) { const solid = def.windows.length > 1 && ym > wins[0]!.y1 && ym < wins[1]!.y0; return solid ? 'solid' : 'glass'; }
      if (side === 'B' && ym > wins.at(-1)!.y0 && ym < wins.at(-1)!.y1) return 'glass';
      return 'solid';
    };
    const shell = (off: number, flip: boolean, want: 'solid' | 'glass'): THREE.BufferGeometry => {
      const P: number[] = [], U: number[] = [];
      const quad = (p: THREE.Vector3[], uv: [number, number][]): void => { for (const k of flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { P.push(p[k]!.x, p[k]!.y, p[k]!.z); U.push(...uv[k]!); } };
      const uvOf = (n: Node, y: number): [number, number] => [n.nx > 0.5 ? 0.5 - (n.z / L) * 0.98 : n.nx < -0.5 ? 0.5 + (n.z / L) * 0.98 : 0.004, y / H];
      for (let i = 0; i < ring.length; i++) { const a = ring[i]!, b = ring[(i + 1) % ring.length]!; for (let j = 0; j < ys.length - 1; j++) if (classify(a, b, ys[j]!, ys[j + 1]!) === want) quad([shape(b, ys[j]!, off), shape(a, ys[j]!, off), shape(a, ys[j + 1]!, off), shape(b, ys[j + 1]!, off)], [uvOf(b, ys[j]!), uvOf(a, ys[j]!), uvOf(a, ys[j + 1]!), uvOf(b, ys[j + 1]!)]); }
      if (want === 'solid') { const top = ys.at(-1)!, c = new THREE.Vector3(0, top + 0.02 - off, 0); for (let i = 0; i < ring.length; i++) { const p = [shape(ring[(i + 1) % ring.length]!, top, off), shape(ring[i]!, top, off), c]; for (const k of flip ? [0, 2, 1] : [0, 1, 2]) { P.push(p[k]!.x, p[k]!.y, p[k]!.z); U.push(0.004, 0.985); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
    };
    const livery = canvasTex(2048, 512, (g) => {
      const Y = (y: number): number => 512 - (y / H) * 512; g.fillStyle = def.paint; g.fillRect(0, 0, 2048, 512);
      g.fillStyle = def.accent; g.beginPath(); g.moveTo(0, Y(1.05)); g.bezierCurveTo(500, Y(1.2), 800, Y(0.55), 1250, Y(0.95)); g.bezierCurveTo(1600, Y(1.35), 1750, Y(H - 0.5), 2048, Y(H - 0.35)); g.lineTo(2048, Y(H - 1.15)); g.bezierCurveTo(1800, Y(1.5), 1600, Y(0.7), 1250, Y(0.62)); g.bezierCurveTo(800, Y(0.3), 500, Y(0.8), 0, Y(0.72)); g.fill();
      g.fillStyle = '#26282b'; g.fillRect(0, Y(0.44), 2048, 60);
      const lum = new THREE.Color(def.paint).getHSL({ h: 0, s: 0, l: 0 }).l; g.fillStyle = lum > 0.5 ? '#7c1712' : '#f4e3b8'; g.textBaseline = 'middle'; g.font = `italic bold ${def.windows.length > 1 ? 50 : 62}px "Segoe UI", Arial, sans-serif`; g.fillText('BUS TRIP VIỆT NAM 3D', 700, Y(def.windows.length > 1 && def.upperFloorY ? 2.55 : (1.12 + wins[0]!.y0) / 2 + 0.14));
    });
    const paint = new THREE.MeshPhysicalMaterial({ map: livery, roughness: 0.32, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06 });
    this.body.add(mesh(shell(0, false, 'solid'), paint));
    const inner = mesh(shell(0.06, true, 'solid'), new THREE.MeshStandardMaterial({ color: def.interior, roughness: 0.75 }), false); this.body.add(inner);
    const glass = new THREE.MeshPhysicalMaterial({ color: '#2b3a3c', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, side: THREE.DoubleSide, envMapIntensity: 1.6, depthWrite: false, specularIntensity: 1 });
    const gm = mesh(shell(0.02, false, 'glass'), glass, false, false); gm.renderOrder = 5; this.body.add(gm);
    // ---- Trim, undercarriage, lights ----
    const t = new Builder(), chrome = new Builder(), dark = '#1a1c1e';
    for (const sx of [-1, 1]) {
      for (const w of def.wheelZ) { const sh = new THREE.Shape(); sh.moveTo(-0.63, 0.32); sh.lineTo(-0.63, 1.13); sh.lineTo(0.63, 1.13); sh.lineTo(0.63, 0.32); sh.lineTo(0.55, 0.32); sh.absarc(0, 0.5, 0.57, -0.32, Math.PI + 0.32, false); sh.lineTo(-0.63, 0.32); const g = new THREE.ShapeGeometry(sh, 20); const u = g.attributes.uv!; for (let i = 0; i < u.count; i++) u.setXY(i, 0.004, (g.attributes.position!.getY(i)) / H); const arch = mesh(g, paint); arch.material = paint; arch.position.set(sx * (hw - 0.002), 0, w); arch.rotation.y = (sx * Math.PI) / 2; this.body.add(arch); t.add(new THREE.CylinderGeometry(0.6, 0.6, 0.5, 20, 1, true, -Math.PI / 2 - 0.3, Math.PI + 0.6), dark, at(sx * (hw - 0.26), 0.5, w, 0, 0, Math.PI / 2)); }
      // Mirrors
      t.box(0.05, 0.05, 0.5, sx * (hw - 0.04), H - 0.62, -hl - 0.28, dark, -0.25); t.box(0.2, 0.42, 0.12, sx * (hw - 0.02), H - 0.95, -hl - 0.52, dark); chrome.box(0.17, 0.36, 0.01, sx * (hw - 0.02), H - 0.95, -hl - 0.455, '#c9d4dc');
      t.box(0.03, 0.05, L - 1.2, sx * (hw + 0.004), wins[0]!.y0 - 0.05, 0.2, dark);
    }
    t.box(W - 0.5, 0.25, L - 1, 0, 0.42, 0, '#17181a'); t.box(W - 0.3, 0.24, 0.12, 0, 0.42, -hl - 0.14, dark); t.box(W - 0.2, 0.24, 0.1, 0, 0.42, hl + 0.02, dark);
    chrome.box(1.15, 0.1, 0.03, 0, 0.98, -hl - 0.155, '#d5dade'); chrome.box(0.85, 0.05, 0.03, 0, 0.82, -hl - 0.155, '#d5dade');
    for (const z of [-1.6, 1.7]) t.box(1.5, 0.2, 1.7, 0, H + 0.05, z, new THREE.Color(def.paint).multiplyScalar(0.9)); // roof A/C
    const plate = (z: number, ry: number): void => { const m = mesh(new THREE.PlaneGeometry(0.5, 0.13), new THREE.MeshStandardMaterial({ map: canvasTex(256, 64, (g) => { g.fillStyle = '#f2c94c'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#111'; g.font = 'bold 44px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(def.plate, 128, 34); }) }), false); m.position.set(0, 0.62, z); m.rotation.y = ry; this.body.add(m); };
    plate(-hl - 0.165, Math.PI); plate(hl + 0.012, 0);
    const led = mesh(new THREE.PlaneGeometry(1.5, 0.2), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveIntensity: 1.1, emissiveMap: canvasTex(512, 64, (g) => { g.fillStyle = '#080808'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#ffb02e'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('CHÙA THẠCH LONG', 256, 34); }) }), false); led.position.set(0, wsTop - 0.02, -hl - 0.19); led.rotation.y = Math.PI; this.body.add(led);
    const lamps = (mat: THREE.Material, fn: (b: Builder, sx: number) => void): void => { const b = new Builder(); fn(b, -1); fn(b, 1); const m = mesh(b.geometry(), mat, false); this.body.add(m); };
    lamps(this.headMat, (b, s) => b.sph(0.15, s * (hw - 0.4), 0.82, -hl - 0.06, '#fff', 1.5, 0.75, 0.5));
    lamps(this.brakeMat, (b, s) => b.box(0.16, 0.5, 0.05, s * (hw - 0.36), 1.12, hl + 0.005, '#fff'));
    lamps(this.blinkMat, (b, s) => { b.box(0.16, 0.14, 0.05, s * (hw - 0.36), 1.48, hl + 0.005, '#fff'); b.sph(0.07, s * (hw - 0.16), 0.82, -hl + 0.1, '#fff', 0.7, 1, 1.4); });
    if (headlights) for (const s of [-1, 1]) { const l = new THREE.SpotLight('#fff0d0', 0, 70, 0.5, 0.6, 1.4); l.position.set(s * 0.8, 0.85, -hl - 0.2); l.target.position.set(s * 1, -0.6, -hl - 18); this.body.add(l, l.target); this.beams.push(l); }
    // ---- Wheels ----
    for (const [i, z] of def.wheelZ.entries()) for (const sx of [-1, 1]) {
      const steer = new THREE.Group(), spin = new THREE.Group(), w = new Builder();
      w.add(new THREE.TorusGeometry(0.36, 0.14, 12, 28), '#17181a', at(0, 0, 0, 0, Math.PI / 2)); w.cyl(0.46, 0.46, 0.2, 0, 0, 0, '#1b1c1e', 28, 0, 0, Math.PI / 2); w.cyl(0.27, 0.27, 0.25, 0, 0, 0, '#9ba1a5', 20, 0, 0, Math.PI / 2); w.cyl(0.1, 0.12, 0.33, 0, 0, 0, '#c2c7ca', 12, 0, 0, Math.PI / 2);
      for (let k = 0; k < 8; k++) w.cyl(0.018, 0.018, 0.28, 0, Math.cos(k * 0.785) * 0.18, Math.sin(k * 0.785) * 0.18, '#55595c', 6, 0, 0, Math.PI / 2);
      spin.add(mesh(w.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.15 }))); steer.add(spin); steer.position.set(sx * (hw - 0.2), 0.5, z); this.group.add(steer); this.wheels.push({ spin, steer, front: i === 0 });
    }
    // ---- Door: two folding leaves ----
    const dz = def.door[1] - def.door[0], dh = Math.min(wins[0]!.y1 + 0.05, F + 1.95) - 0.36;
    for (const k of [0, 1]) { const leaf = new THREE.Group(), b = new Builder(), w = dz / 2 - 0.01, dir = k ? -1 : 1, c = def.paint; b.box(0.04, dh, 0.06, 0, dh / 2, dir * 0.03, c); b.box(0.04, dh, 0.06, 0, dh / 2, dir * (w - 0.03), c); b.box(0.04, 0.5, w, 0, 0.25, (dir * w) / 2, c); b.box(0.04, 0.08, w, 0, dh - 0.04, (dir * w) / 2, c); leaf.add(mesh(b.geometry(), new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 1 }))); const g2 = mesh(new THREE.BoxGeometry(0.012, dh - 0.6, w - 0.1), glass, false, false); g2.position.set(0, dh / 2 + 0.22, (dir * w) / 2); leaf.add(g2); leaf.position.set(hw - 0.03, 0.36, k ? def.door[1] : def.door[0]); this.body.add(leaf); this.doors.push(leaf); }
    this.interior(t, wsLow); this.body.add(mesh(t.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))); this.body.add(mesh(chrome.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, metalness: 0.95 })));
  }
  private interior(t: Builder, wsLow: number): void {
    const d = this.def, { floorY: F, length: L, height: H } = d, hw = this.halfW - 0.07, hl = L / 2, grey = '#8d8f90', dx = 0.52;
    const floorM = std(TEX.fabric(), { color: '#6a6d70', repeat: [4, 14], normal: 0.3 });
    const slab = (x0: number, x1: number, z0: number, z1: number, y: number, m: THREE.Material): void => { const s = mesh(new THREE.BoxGeometry(x1 - x0, 0.05, z1 - z0), m, false); s.position.set((x0 + x1) / 2, y - 0.025, (z0 + z1) / 2); this.body.add(s); };
    // Main floor with a stepwell cut at the door
    slab(-hw, dx, -hl + 0.15, hl - 0.1, F, floorM); slab(dx, hw, d.door[1], hl - 0.1, F, floorM); slab(dx, hw, -hl + 0.15, d.door[0], F, floorM);
    const steps = Math.max(1, Math.round(F / 0.3) - 1), run = (hw - dx) / steps;
    for (let i = 0; i < steps; i++) { const y = 0.36 + ((F - 0.36) * i) / steps; t.box(run, 0.05, d.door[1] - d.door[0], hw - run * (i + 0.5), y, (d.door[0] + d.door[1]) / 2, '#4d5053'); t.box(0.03, (F - 0.36) / steps, d.door[1] - d.door[0], hw - run * (i + 1), y + (F - 0.36) / steps / 2, (d.door[0] + d.door[1]) / 2, '#d8b23a'); }
    const stepY = (x: number): number => (x > this.halfW + 0.25 ? 0 : x > dx ? THREE.MathUtils.lerp(F, 0.1, (x - dx) / (this.halfW + 0.25 - dx)) : F);
    this.floors.push({ x0: -hw + 0.12, x1: hw - 0.12, z0: -hl + 0.75, z1: hl - 0.3, y: () => F }, { x0: dx - 0.1, x1: this.halfW + 0.9, z0: d.door[0] + 0.12, z1: d.door[1] - 0.12, y: stepY });
    if (d.upperFloorY) {
      const U = d.upperFloorY, [s0, s1] = this.stairZ, upM = floorM;
      slab(-hw, hw, -hl + 0.5, s0, U, upM); slab(-hw, 0.35, s0, hl - 0.1, U, upM);
      const n = 8; for (let i = 0; i < n; i++) t.box(0.72, 0.05, (s1 - s0) / n + 0.04, 0.78, F + ((U - F) * (i + 1)) / n - 0.03, s1 - ((s1 - s0) * (i + 0.5)) / n, '#50545a');
      t.box(0.04, 0.9, s1 - s0, 0.38, U + 0.45, (s0 + s1) / 2, '#c9a13b');
      this.floors.push({ x0: 0.5, x1: hw - 0.15, z0: s0, z1: s1, y: (_x, z) => THREE.MathUtils.lerp(U, F, (z - s0) / (s1 - s0)) }, { x0: -hw + 0.12, x1: hw - 0.12, z0: -hl + 0.9, z1: s0 + 0.12, y: () => U }, { x0: -hw + 0.12, x1: 0.22, z0: s0, z1: hl - 0.4, y: () => U });
      this.obstacles.push({ x0: 0.32, x1: 0.44, z0: s0 + 0.25, z1: s1, y0: F, y1: U + 1 });
    }
    // Driver cockpit
    const dr = d.driver, dash = new Builder();
    dash.box(this.halfW * 2 - 0.35, 0.34, 0.5, 0, wsLow - 0.16, -hl + 0.27, '#24272a', 0.18); dash.box(0.95, 0.22, 0.3, dr.x, Math.max(F + 0.85, wsLow), -hl + 0.5, '#1c1f22', 0.45);
    dash.box(0.5, 0.95, 0.05, dr.x + 0.62, F + 0.48, dr.z + 0.5, grey); dash.box(0.95, 1.0, 0.05, -hw + 0.5, F + 0.5, dr.z + 0.62, grey);
    this.body.add(mesh(dash.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), false));
    const gauge = mesh(new THREE.PlaneGeometry(0.6, 0.18), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveIntensity: 0.8, emissiveMap: canvasTex(512, 160, (g) => { g.fillStyle = '#050608'; g.fillRect(0, 0, 512, 160); for (const [x, n] of [[130, 12], [380, 8]] as const) { g.strokeStyle = '#7fd0ff'; g.lineWidth = 4; g.beginPath(); g.arc(x, 90, 62, Math.PI * 0.85, Math.PI * 2.15); g.stroke(); for (let i = 0; i <= n; i++) { const a = Math.PI * (0.85 + (1.3 * i) / n); g.beginPath(); g.moveTo(x + Math.cos(a) * 60, 90 + Math.sin(a) * 60); g.lineTo(x + Math.cos(a) * 48, 90 + Math.sin(a) * 48); g.stroke(); } g.strokeStyle = '#ff5a3c'; g.beginPath(); g.moveTo(x, 90); g.lineTo(x - 30, 60); g.stroke(); } }) }), false);
    gauge.position.set(dr.x, Math.max(F + 0.85, wsLow) + 0.12, -hl + 0.62); gauge.rotation.x = -0.9; this.body.add(gauge);
    const sw = new Builder(); sw.add(new THREE.TorusGeometry(0.22, 0.017, 8, 30), '#151618'); sw.box(0.42, 0.03, 0.02, 0, 0, 0, '#2a2c2f'); sw.box(0.03, 0.22, 0.02, 0, -0.1, 0, '#2a2c2f'); sw.cyl(0.05, 0.05, 0.03, 0, 0, 0, '#33363a', 14, Math.PI / 2);
    this.steering.add(mesh(sw.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }))); const col = new THREE.Group(); col.position.set(dr.x, F + 0.86, dr.z - 0.46); col.rotation.x = -1.0; col.add(this.steering); this.body.add(col);
    t.box(0.5, 0.42, 0.5, dr.x, F + 0.2, dr.z + 0.02, '#2b2e31'); t.box(0.5, 0.14, 0.5, dr.x, F + 0.42, dr.z + 0.0, '#3a4048'); t.box(0.48, 0.72, 0.13, dr.x, F + 0.82, dr.z + 0.29, '#3a4048', 0.1); t.box(0.28, 0.2, 0.1, dr.x, F + 1.28, dr.z + 0.34, '#3a4048', 0.1);
    t.cyl(0.012, 0.012, 0.4, dr.x + 0.36, F + 0.45, dr.z - 0.2, '#222', 6, -0.2); t.sph(0.035, dr.x + 0.36, F + 0.66, dr.z - 0.24, '#111');
    this.obstacles.push({ x0: -hw, x1: dr.x + 0.36, z0: -hl, z1: dr.z + 0.62, y0: F, y1: F + 1.7 });
    // Ceiling: racks, light strips, handrails, TV, curtains
    const decks: { f: number; top: number }[] = d.upperFloorY ? [{ f: F, top: d.upperFloorY - 0.06 }, { f: d.upperFloorY, top: H - 0.15 }] : [{ f: F, top: H - 0.15 }];
    const strip = new Builder();
    for (const k of decks) {
      const z0 = d.door[1] + 0.3, len = hl - 0.5 - z0, zc = z0 + len / 2;
      for (const s of [-1, 1]) { if (d.seatKind !== 'bed' && k.top - k.f > 1.9) { t.box(0.42, 0.03, len, s * (hw - 0.24), k.top - 0.34, zc, '#b9bcc0', 0, 0, s * 0.12); t.box(0.03, 0.1, len, s * (hw - 0.45), k.top - 0.31, zc, '#9ea3a7'); } strip.box(0.07, 0.015, len, s * 0.32, k.top - 0.09 - (k.top > H - 0.3 ? 0.03 : 0), zc, '#fff'); if (d.seatKind !== 'bed') t.cyl(0.014, 0.014, len, s * 0.3, k.top - 0.2, zc, '#d9b64a', 8, Math.PI / 2); }
      const l = new THREE.PointLight('#ffe6bd', 0, 9, 1.6); l.position.set(0, k.top - 0.35, zc); this.body.add(l); this.cabin.push(l);
      const w = d.windows[Math.min(decks.indexOf(k), d.windows.length - 1)]!, folds = new Builder();
      for (let z = z0; z < hl - 0.6; z += 1.55) for (const s of [-1, 1]) for (let q = 0; q < 4; q++) folds.box(0.03, w.y1 - w.y0 + 0.1, 0.045, s * (hw - 0.035 - (q % 2) * 0.02), (w.y0 + w.y1) / 2, z + q * 0.04, d.accent);
      this.body.add(mesh(folds.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), false));
    }
    const sm = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe9c4', emissiveIntensity: 0.6 }); this.body.add(mesh(strip.geometry(), sm, false)); this.stripMat = sm;
    this.seats();
  }
  private stripMat!: THREE.MeshStandardMaterial;
  private seats(): void {
    const d = this.def, b = new Builder(), hard = new Builder(), k = d.seatKind, w = k === 'lounge' ? 0.56 : k === 'bed' ? 0.54 : 0.43;
    if (k === 'bed') { b.box(w, 0.13, 1.15, 0, 0.02, -0.22, '#fff'); b.box(w, 0.13, 0.62, 0, 0.17, 0.5, '#fff', -0.62); b.box(w * 0.7, 0.09, 0.22, 0, 0.36, 0.62, '#e8e2d5', -0.6); hard.box(w + 0.05, 0.05, 1.8, 0, -0.07, 0, '#6b6f73'); for (const x of [-w / 2 - 0.01, w / 2 + 0.01]) { hard.box(0.025, 0.16, 1.0, x, 0.08, -0.2, '#c7a24c'); hard.box(0.035, 0.9, 0.035, x, -0.4, -0.85, '#aeb3b6'); hard.box(0.035, 0.9, 0.035, x, -0.4, 0.85, '#aeb3b6'); } hard.box(w, 0.26, 0.42, 0, 0.12, -0.72, '#85898c'); }
    else { const g = (ww: number, h: number, dd: number): THREE.BufferGeometry => { const x = new THREE.BoxGeometry(ww, h, dd, 4, 4, 2), p = x.attributes.position!; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (ww / 2), v = p.getY(i) / (h / 2), s = 1 - 0.18 * u * u * v * v; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * (1 + 0.25 * (1 - u * u))); } x.computeVertexNormals(); return x; };
      b.add(g(w, 0.13, 0.46), '#fff', at(0, 0.43, -0.02)); b.add(g(w, 0.68, 0.11), '#fff', at(0, 0.8, 0.24, 0.17)); b.add(g(w * 0.62, 0.2, 0.09), '#f3e8d2', at(0, 1.17, 0.31, 0.17)); hard.box(w * 0.8, 0.05, 0.4, 0, 0.34, 0, '#2c2f33'); for (const x of [-w * 0.32, w * 0.32]) hard.box(0.04, 0.34, 0.3, x, 0.17, 0, '#5d6266'); for (const x of [-w / 2, w / 2]) hard.box(0.04, 0.045, 0.32, x, 0.63, 0.02, '#24272a'); hard.box(w * 0.7, 0.22, 0.02, 0, 0.62, 0.315, '#33383d', 0.17); if (k === 'lounge') b.box(w * 0.85, 0.08, 0.3, 0, 0.3, -0.4, '#fff', 0.5); }
    const ms = d.seats.map((s) => at(s.x, s.y, s.z)), fab = std(TEX.fabric(), { color: d.fabric, vertexColors: true, repeat: [3, 3], normal: 0.5 });
    this.body.add(instanced(b.geometry(), fab, ms), instanced(hard.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }), ms, false));
    for (const s of d.seats) this.obstacles.push(k === 'bed' ? { x0: s.x - w / 2, x1: s.x + w / 2, z0: s.z - 0.9, z1: s.z + 0.9, y0: 0, y1: 9 } : { x0: s.x - w / 2, x1: s.x + w / 2, z0: s.z - 0.24, z1: s.z + 0.33, y0: s.y, y1: s.y + 1.3 });
  }
  seat(id: string): SeatDef | undefined { return this.def.seats.find((s) => s.id === id); }
  /** Floor height in bus space, or null when blocked or outside. `r` is the walker radius. */
  walk(x: number, z: number, y: number, r = 0.17): number | null {
    let best: number | null = null;
    for (const f of this.floors) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) { const h = f.y(x, z); if (h <= y + 0.45 && (best === null || h > best)) best = h; }
    if (best === null) return null;
    if (x > this.halfW - 0.25 && this.doorOpen < 0.8) return null;
    for (const o of this.obstacles) if (best < o.y1 && best + 1.6 > o.y0 && x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return null;
    return best;
  }
  /** Solid exterior for people on the ground. */
  blocks(x: number, z: number, r: number): boolean { return Math.abs(x) < this.halfW + r && Math.abs(z) < this.def.length / 2 + 0.2 + r && !(this.doorOpen > 0.8 && x > 0 && z > this.def.door[0] + 0.1 && z < this.def.door[1] - 0.1); }
  get doorOutside(): THREE.Vector3 { return new THREE.Vector3(this.halfW + 1.1, 0, (this.def.door[0] + this.def.door[1]) / 2); }
  animate(dt: number, speed: number, steer: number, braking: boolean, night: number, time: number): void {
    this.doorOpen = THREE.MathUtils.clamp(this.doorOpen + Math.sign(this.doorTarget - this.doorOpen) * Math.min(Math.abs(this.doorTarget - this.doorOpen), dt / 1.4), 0, 1);
    this.doors.forEach((l, i) => { l.rotation.y = (i ? -1 : 1) * this.doorOpen * 1.45; });
    for (const w of this.wheels) { w.spin.rotation.x -= (speed * dt) / 0.5; if (w.front) w.steer.rotation.y = steer; }
    this.steering.rotation.z = steer * 9;
    this.brakeMat.emissiveIntensity = braking ? 3 : 0.15 + night * 0.8; this.headMat.emissiveIntensity = 0.3 + night * 5; this.blinkMat.emissiveIntensity = this.blink && time % 0.8 < 0.4 ? 4 : 0;
    for (const b of this.beams) b.intensity = night > 0.3 ? night * 260 : 0; for (const c of this.cabin) c.intensity = 1.2 + night * 5; this.stripMat.emissiveIntensity = 0.5 + night * 1.3;
  }
}

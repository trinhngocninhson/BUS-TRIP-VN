import * as THREE from 'three';
import type { QualityProfile } from '../core/quality.ts';
import type { Waypoint } from '../characters/passengers.ts';
import { Human } from '../characters/human.ts';
import { Bystander, type Act } from '../characters/bystander.ts';
import { CarMeet } from './carMeet.ts';
import { TeaStall } from './teaStall.ts';
import { Bus } from '../vehicle/bus.ts';
import { VEHICLES } from '../../../Shared/vehicles.ts';
import { canvasTex, disposeTree, std, TEX } from './materials.ts';
import { at, Builder, instanced, mesh } from './geo.ts';
import { rng } from './noise.ts';
import { plant, type Species } from './vegetation.ts';
import type { InfoPoint } from './thachLong.ts';

/** Bus station where every trip starts and ends. A designed game space (not a survey of a real station): a big plaza with a terminal hall,
 *  two rows of bays full of buses, a platform canopy, ticket kiosks and a street gate. Flat ground at y = 0, platforms at y = 0.15. */
const ROW_A = -19, ROW_B = 19, PLAT_Z: [number, number] = [-31, -26.5], ISLAND: [number, number] = [5.5, 10], BAY = 6.2, HALL_Z = -38;
const TEA = { x: -57, z: -27.2 }, MEET = { x: -64.5, z: -15 };
const BAYS = Array.from({ length: 17 }, (_, i) => (i - 8) * BAY);
export class BusStationWorld {
  readonly id = 'bus_station'; readonly root = new THREE.Group(); readonly infos: InfoPoint[] = []; readonly waypoints: Waypoint[] = [];
  /** Bay of the trip's own bus (front toward the hall) and where the conductor steps out. */
  readonly bay = { x: BAYS[9]!, z: ROW_A, yaw: 0 }; readonly spawn = new THREE.Vector3();
  private solids: { x0: number; x1: number; z0: number; z1: number }[] = []; private people: Human[] = []; private buses: Bus[] = []; private tea: TeaStall | null = null; private meet: CarMeet | null = null; private life: Bystander[] = [];
  constructor(private q: QualityProfile, private station: { name: string; city: string; color: string }) { this.root.name = 'BusStationWorld'; }
  async load(progress: (n: number, total: number) => void, signal: AbortSignal): Promise<void> {
    const steps = [() => this.ground(), () => this.hall(), () => this.platforms(), () => this.parkedBuses(), () => this.street(), () => this.greenery(), () => this.crowd(), () => (this.saigon ? this.carMeet() : this.teaStall())];
    for (let i = 0; i < steps.length; i++) { if (signal.aborted) throw new Error('Đã huỷ tải'); steps[i]!(); progress(i + 1, steps.length); await new Promise((r) => setTimeout(r, 0)); }
  }
  validate(): string | null { return this.groundAt(this.spawn.x, this.spawn.z, 1) === null ? 'Điểm xuống xe không đi được' : this.buses.length < 8 ? 'Thiếu xe trong bến' : null; }
  private block(x: number, z: number, w: number, d: number): void { this.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); }
  private ground(): void {
    const lot = mesh(new THREE.PlaneGeometry(170, 140).rotateX(-Math.PI / 2), std(TEX.asphalt(), { repeat: [34, 28] }), false); lot.position.set(0, 0, 5); this.root.add(lot);
    // Bay markings: white bay lines, yellow lane edges, bay numbers
    const paint = new Builder(); for (const zr of [ROW_A, ROW_B]) { for (let i = 0; i <= BAYS.length; i++) { const x = (i - 8.5) * BAY; paint.box(0.15, 0.02, 12.5, x, 0.012, zr, '#ecebe4'); } paint.box(BAY * BAYS.length, 0.02, 0.15, 0, 0.012, zr + (zr < 0 ? 6.3 : -6.3), '#e3b432'); }
    for (let x = -60; x <= 60; x += 6) paint.box(3, 0.02, 0.15, x, 0.012, 0, '#ecebe4');
    for (const x of [-12, 12]) for (let k = 0; k < 7; k++) paint.box(0.6, 0.02, 3.2, x - 4 + k * 1.3, 0.012, 40, '#ecebe4');
    this.root.add(mesh(paint.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), false));
    const num = canvasTex(1024, 64, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 64); g.fillStyle = '#fff'; g.font = 'bold 40px Arial'; g.textAlign = 'center'; for (let i = 0; i < 16; i++) g.fillText(String(i + 1).padStart(2, '0'), 32 + i * 64, 48); });
    const numMat = new THREE.MeshStandardMaterial({ map: num, transparent: true, alphaMap: num, roughness: 0.7, depthWrite: false });
    for (const [zr, off] of [[ROW_A, 0], [ROW_B, BAYS.length]] as [number, number][]) BAYS.forEach((x, i) => { const n = off + i, g = new THREE.PlaneGeometry(1.4, 0.9).rotateX(-Math.PI / 2), u = g.attributes.uv!; for (let k = 0; k < u.count; k++) u.setXY(k, ((n % 16) + u.getX(k)) / 16, u.getY(k)); const m = mesh(g, numMat, false); m.position.set(x, 0.02, zr + (zr < 0 ? -5.2 : 5.2)); if (zr > 0) m.rotation.y = Math.PI; this.root.add(m); });
  }
  private hall(): void {
    const { name, city, color } = this.station, b = new Builder(), W = 84, D = 14, H = 11;
    b.box(W, 0.6, D + 2, 0, 0.3, HALL_Z, '#bdb8ae').box(W, H - 0.6, D, 0, H / 2 + 0.3, HALL_Z, '#e9e6df').box(W + 2, 0.7, D + 4, 0, H + 0.35, HALL_Z, '#d4d0c8');
    for (let x = -W / 2 + 3; x <= W / 2 - 3; x += 6) b.box(0.7, H - 1, 0.5, x, H / 2, HALL_Z + D / 2 + 0.25, '#f3f1ec');
    b.box(W + 4, 0.45, 7.5, 0, 5.2, PLAT_Z[0] + 1.2, '#cfd3d6'); for (let x = -W / 2; x <= W / 2; x += 8) b.cyl(0.18, 0.18, 5, x, 2.6, PLAT_Z[1] + 0.5, '#9aa3aa', 10);
    b.box(W + 6, 0.15, PLAT_Z[1] - PLAT_Z[0], 0, 0.075, (PLAT_Z[0] + PLAT_Z[1]) / 2, '#c6c0b4');
    for (let x = -36; x <= 36; x += 9) { b.box(2.4, 0.08, 0.5, x, 0.55, PLAT_Z[0] + 1, '#6b4a2f').box(2.4, 0.5, 0.08, x, 0.85, PLAT_Z[0] + 0.75, '#6b4a2f'); for (const e of [-1, 1]) b.box(0.08, 0.45, 0.5, x + e * 1.1, 0.37, PLAT_Z[0] + 1, '#4a4f55'); }
    this.root.add(mesh(b.geometry(), std(TEX.plaster(), { vertexColors: true, normal: 0.3 })));
    const glass = canvasTex(512, 256, (g) => { const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#5f7f99'); gr.addColorStop(1, '#2c3d4d'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256); g.fillStyle = 'rgba(255,236,190,0.55)'; for (let i = 0; i < 18; i++) g.fillRect(Math.random() * 500, 140 + Math.random() * 90, 6 + Math.random() * 20, 22); g.strokeStyle = '#1d2329'; g.lineWidth = 5; for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } g.beginPath(); g.moveTo(0, 128); g.lineTo(512, 128); g.stroke(); });
    glass.wrapS = THREE.RepeatWrapping; glass.repeat.set(10, 1);
    const gl = mesh(new THREE.PlaneGeometry(W - 1, H - 2.2), new THREE.MeshStandardMaterial({ map: glass, roughness: 0.12, metalness: 0.6, emissive: '#ffe7b8', emissiveMap: glass, emissiveIntensity: 0.12 }), false); gl.position.set(0, H / 2 + 0.6, HALL_Z + D / 2 + 0.02); this.root.add(gl);
    // Roof sign in the station colour, plus a clock
    const sign = canvasTex(2048, 256, (g) => { g.fillStyle = color; g.fillRect(0, 0, 2048, 256); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 150px "Segoe UI", Arial'; g.fillText(name.toUpperCase(), 1024, 120); g.font = '44px "Segoe UI", Arial'; g.fillText(city, 1024, 222); });
    const sg = new THREE.Mesh(new THREE.BoxGeometry(46, 5.8, 0.4), [0, 0, 0, 0, 1, 0].map((k) => (k ? new THREE.MeshStandardMaterial({ map: sign, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.35, roughness: 0.4 }) : new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: 0.5 })))); sg.position.set(0, H + 3.6, HALL_Z + D / 2 - 0.5); this.root.add(sg);
    const clock = canvasTex(256, 256, (g) => { g.fillStyle = '#f6f3ea'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 10; g.stroke(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillStyle = '#222'; g.fillRect(126 + Math.cos(a) * 98, 120 + Math.sin(a) * 98, 6, 16); } g.lineWidth = 9; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 60); g.moveTo(128, 128); g.lineTo(178, 140); g.stroke(); });
    const ck = mesh(new THREE.CircleGeometry(1.6, 32), new THREE.MeshStandardMaterial({ map: clock, roughness: 0.5 }), false); ck.position.set(30, H + 3.4, HALL_Z + D / 2 - 0.25); this.root.add(ck);
    const board = canvasTex(1024, 512, (g) => { g.fillStyle = '#10161d'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#ffb92e'; g.font = 'bold 44px monospace'; g.fillText('GIỜ   TUYẾN                 BẾN', 30, 60); const rows = [['06:30', 'Chùa Thạch Long', '09'], ['07:15', 'Hà Nội', '03'], ['08:00', 'Tràng An', '05'], ['08:40', 'Hạ Long', '11'], ['09:20', 'Sa Pa', '14'], ['10:05', 'Hà Giang', '02']]; g.font = '40px monospace'; rows.forEach((r, i) => { g.fillStyle = i ? '#d8e2ea' : '#7cf08a'; g.fillText(`${r[0]}  ${r[1]!.padEnd(20)} ${r[2]}`, 30, 130 + i * 62); }); });
    const bd = mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshStandardMaterial({ map: board, emissive: '#ffffff', emissiveMap: board, emissiveIntensity: 0.6 }), false); bd.position.set(-14, 3.1, PLAT_Z[0] - 0.4 + 0.1); this.root.add(bd);
    this.infos.push({ id: 'timetable', pos: new THREE.Vector3(-14, 0.15, PLAT_Z[0] + 1.5), label: 'Bảng giờ xe chạy', text: `${name} (${city}). Chuyến tham quan Chùa Thạch Long đã về bến. Các tuyến khác trên bảng là tuyến game dự kiến, chưa mở.` });
    this.block(0, HALL_Z, W, D + 1);
    for (let x = -W / 2; x <= W / 2; x += 8) this.block(x, PLAT_Z[1] + 0.5, 0.5, 0.5);
    // Kiosks on the platform
    const k = new Builder(); for (const x of [-26, 22]) { k.box(3.4, 2.6, 2.2, x, 1.45, PLAT_Z[0] + 1.6, '#f2efe7').box(3.6, 0.2, 2.6, x, 2.85, PLAT_Z[0] + 1.6, color).box(2.6, 0.9, 0.05, x, 1.6, PLAT_Z[0] + 2.72, '#2e3a45'); this.block(x, PLAT_Z[0] + 1.6, 3.4, 2.2); }
    this.root.add(mesh(k.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
    const vé = canvasTex(256, 64, (g) => { g.fillStyle = color; g.fillRect(0, 0, 256, 64); g.fillStyle = '#fff'; g.font = 'bold 38px Arial'; g.textAlign = 'center'; g.fillText('BÁN VÉ', 128, 46); });
    for (const x of [-26, 22]) { const t = mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: vé, roughness: 0.5 }), false); t.position.set(x, 2.45, PLAT_Z[0] + 2.75); this.root.add(t); }
  }
  private platforms(): void {
    const b = new Builder(), [z0, z1] = ISLAND, zc = (z0 + z1) / 2, L = BAY * BAYS.length;
    b.box(L, 0.15, z1 - z0, 0, 0.075, zc, '#c6c0b4').box(L, 0.18, 0.3, 0, 0.09, z0, '#e3b432').box(L, 0.18, 0.3, 0, 0.09, z1, '#e3b432');
    for (let x = -L / 2 + 3; x <= L / 2 - 3; x += 9) { b.cyl(0.14, 0.14, 4.2, x, 2.25, zc, '#7f8a93', 10); b.box(2.2, 0.08, 0.45, x + 3, 0.55, zc, '#6b4a2f'); this.block(x, zc, 0.35, 0.35); }
    this.root.add(mesh(b.geometry(), std(TEX.plaster(), { vertexColors: true, normal: 0.2 })));
    const roof = mesh(new THREE.BoxGeometry(L, 0.25, z1 - z0 + 3), new THREE.MeshStandardMaterial({ color: this.station.color, roughness: 0.5, metalness: 0.3 })); roof.position.set(0, 4.45, zc); roof.rotation.x = 0.04; this.root.add(roof);
    // Street lights in the plaza
    const lamp = new Builder(); for (let x = -54; x <= 54; x += 18) for (const z of [0, 34]) { lamp.cyl(0.09, 0.12, 8, x, 4, z, '#8e969c', 8).box(1.4, 0.1, 0.12, x + 0.6, 7.95, z, '#8e969c').box(0.5, 0.12, 0.3, x + 1.2, 7.85, z, '#f6f1e2'); this.block(x, z, 0.3, 0.3); }
    this.root.add(mesh(lamp.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.5 })));
  }
  private parkedBuses(): void {
    const r = rng(5), paints = ['#f3f1ea', '#1f5fa8', '#d9d4c3', '#2e7d4f', '#c0392b', '#f0b429', '#6d4fa3', '#e8e6df', '#0f7f8c'];
    const put = (x: number, z: number, yaw: number, i: number): void => { const d = VEHICLES[i % VEHICLES.length]!, bus = new Bus({ ...d, paint: paints[Math.floor(r() * paints.length)]! }, false); bus.group.position.set(x, 0.02, z); bus.group.rotation.y = yaw; bus.doorOpen = bus.doorTarget = r() < 0.3 ? 1 : 0; this.root.add(bus.group); bus.group.updateMatrixWorld(true); this.buses.push(bus); const len = d.length + 0.4, w = d.width + 0.4; this.block(x, z, Math.abs(Math.sin(yaw)) > 0.5 ? len : w, Math.abs(Math.sin(yaw)) > 0.5 ? w : len); };
    let n = 0; const per = this.q.level === 'LOW' ? 7 : this.q.level === 'MEDIUM' ? 10 : 13;
    for (const [row, yaw, skip] of [[ROW_A, 0, 9], [ROW_B, Math.PI, 8]] as [number, number, number][]) { let k = 0; const order = BAYS.map((_, i) => i).sort(() => r() - 0.5); for (const i of order) { if (i === skip || i === skip + 1 || k >= per) continue; put(BAYS[i]!, row, yaw, n++); k++; } }
    // A bus pulling out along the lane, for life
    put(-30, 0, -Math.PI / 2, n++);
    const bx = this.bay.x; this.spawn.set(bx + 1.25 + 1.1, 0, ROW_A - 4.95);
    this.waypoints.push({ x: this.spawn.x + 2, z: ROW_A - 8, next: [1] }, { x: 0, z: PLAT_Z[1] + 2, next: [0, 2] }, { x: -20, z: PLAT_Z[1] + 2, next: [1] });
  }
  private street(): void {
    const { name, color } = this.station, b = new Builder(), r = rng(13);
    // Perimeter wall with the entrance gate on the south side
    for (const [x0, x1] of [[-82, -9], [9, 82]]) b.box(x1 - x0, 1.6, 0.4, (x0 + x1) / 2, 0.8, 62, '#d8d2c6');
    for (const s of [-1, 1]) { b.box(0.4, 1.6, 120, s * 82, 0.8, 2, '#d8d2c6'); b.box(1.4, 7.5, 1.4, s * 9, 3.75, 62, '#e9e5dc'); }
    b.box(19.4, 1.8, 1.2, 0, 7.6, 62, color);
    this.root.add(mesh(b.geometry(), std(TEX.plaster(), { vertexColors: true, normal: 0.3 })));
    const gs = canvasTex(1024, 96, (g) => { g.fillStyle = color; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 62px "Segoe UI", Arial'; g.fillText(name.toUpperCase(), 512, 50); });
    for (const z of [62.62, 61.38]) { const p = mesh(new THREE.PlaneGeometry(18, 1.6), new THREE.MeshStandardMaterial({ map: gs, roughness: 0.5 }), false); p.position.set(0, 7.6, z); if (z < 62) p.rotation.y = Math.PI; this.root.add(p); }
    // City blocks around the station
    const win = canvasTex(256, 256, (g) => { g.fillStyle = '#cfc6b6'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = Math.random() < 0.3 ? '#f3d99a' : '#43505c'; g.fillRect(x * 64 + 14, y * 64 + 12, 36, 40); } });
    win.wrapS = win.wrapT = THREE.RepeatWrapping; const bm = new THREE.MeshStandardMaterial({ map: win, roughness: 0.8 }), box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ms: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
    const tint = ['#ffffff', '#f2e3c9', '#e3ecf0', '#f3d6cf', '#e6f0dc'];
    const add = (x: number, z: number): void => { const w = 8 + r() * 10, d = 8 + r() * 8, h = 9 + r() * (Math.abs(x) > 100 ? 40 : 22); ms.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(w, h, d))); cols.push(new THREE.Color(tint[Math.floor(r() * tint.length)]!)); };
    for (let x = -150; x <= 150; x += 14) { add(x, 82 + r() * 8); add(x, -72 - r() * 10); } for (let z = -60; z <= 70; z += 14) { add(-100 - r() * 10, z); add(100 + r() * 10, z); }
    const city = instanced(box, bm, ms, true, cols); this.root.add(city);
    const street = mesh(new THREE.PlaneGeometry(320, 14).rotateX(-Math.PI / 2), std(TEX.asphalt(), { repeat: [64, 3] }), false); street.position.set(0, 0.01, 70); this.root.add(street);
    const far = mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6f7a62', roughness: 1 }), false); far.position.y = -0.05; this.root.add(far);
  }
  private greenery(): void {
    const v: Record<Species, THREE.Matrix4[]> = { broad: [], tall: [], areca: [], banana: [], bamboo: [], bush: [], cypress: [], far: [], grass: [] }, r = rng(31);
    for (let x = -78; x <= 78; x += 7) { v[r() < 0.5 ? 'broad' : 'tall'].push(at(x, 0, 58 + r(), 0, r() * 6.28, 0, 0.7 + r() * 0.3)); }
    for (let z = -44; z <= 54; z += 8) for (const s of [-1, 1]) v.broad.push(at(s * (78 - r()), 0, z, 0, r() * 6.28, 0, 0.7 + r() * 0.3));
    for (let x = -40; x <= 40; x += 10) v.areca.push(at(x + 4.5, 0.15, PLAT_Z[1] - 0.6, 0, r() * 6.28, 0, 0.6));
    for (const s of Object.keys(v) as Species[]) if (v[s].length) plant(s, v[s], this.root);
  }
  private crowd(): void {
    const r = rng(47), n = this.q.level === 'LOW' ? 8 : 18, acts: Act[] = ['phone', 'watch', 'wave', 'stroll', 'phone', 'watch', 'stroll', 'talk'];
    for (let i = 0; i < n; i++) { const h = new Human(900 + i * 37); const onIsland = i % 3 === 0, place = (): [number, number] => [(r() - 0.5) * 90, onIsland ? ISLAND[0] + 1 + r() * 2.5 : PLAT_Z[0] + 2 + r() * 2]; let [x, z] = place();
      for (let k = 0; k < 20 && (this.groundAt(x, z, 0.15) !== 0.15 || this.people.some((o) => Math.hypot(o.root.position.x - x, o.root.position.z - z) < 1.3)); k++) [x, z] = place(); // room around everybody
      h.root.position.set(x, 0.15, z); h.root.rotation.y = onIsland ? (r() < 0.5 ? 0 : Math.PI) : Math.PI + (r() - 0.5); this.root.add(h.root); this.people.push(h);
      const free = (px: number, pz: number): boolean => this.groundAt(px, pz, 0.15) === 0.15 && this.people.every((o) => o === h || Math.hypot(o.root.position.x - px, o.root.position.z - pz) > 0.75); this.life.push(new Bystander(h, r, { acts, free })); }
    // Luggage near some of them
    const lb = new Builder(); for (let i = 0; i < this.people.length; i += 2) { const p = this.people[i]!.root.position; lb.box(0.42, 0.6, 0.26, p.x + 0.45, 0.45, p.z + 0.1, ['#2c3e50', '#8e2c2c', '#3d6b4a', '#8a6d3b'][i % 4]!).box(0.04, 0.3, 0.04, p.x + 0.45, 0.9, p.z + 0.1, '#222'); }
    this.root.add(mesh(lb.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
  }
  /** Tea stall at the west end of the platform: a low table, six regulars on plastic stools taking turns to talk. */
  private teaStall(): void { const t = new TeaStall(); t.root.position.set(TEA.x, 0, TEA.z); this.root.add(t.root); this.tea = t; this.block(TEA.x, TEA.z, 2.4, 2.4); this.block(TEA.x - 2.6, TEA.z - 0.4, 1.2, 0.7);
    this.infos.push({ id: 'tea', pos: new THREE.Vector3(TEA.x + 2.6, 0, TEA.z + 1.6), label: 'Quán trà đá', text: 'Quán trà đá đầu bến: trà đá 3 nghìn một cốc, hướng dương, thuốc lào. Mấy anh ngồi đây từ sáng, chuyện gì cũng biết.' }); }
  /** In Ho Chi Minh City the six regulars stand side by side among their cars instead of sitting at the tea table. */
  private carMeet(): void { const t = new CarMeet(); t.root.position.set(MEET.x, 0, MEET.z); t.root.rotation.y = -Math.PI / 2; this.root.add(t.root); this.meet = t; t.root.updateMatrixWorld(true);
    for (const f of t.footprints()) this.solids.push(f);
    this.infos.push({ id: 'meet', pos: new THREE.Vector3(MEET.x + 3.6, 0, MEET.z), label: 'Hội xe đầu bến', text: 'Sáu anh em hẹn nhau ở bến: năm chiếc ô tô và một chiếc mô tô thể thao, đứng nói chuyện từ sáng.' }); }
  get saigon(): boolean { return this.station.city === 'TP. Hồ Chí Minh'; }
  /** Where the six regulars are: the tea stall, or the car meet in Ho Chi Minh City. */
  get teaPos(): THREE.Vector3 { return this.saigon ? new THREE.Vector3(MEET.x, 0, MEET.z) : new THREE.Vector3(TEA.x, 0, TEA.z); }
  update(dt: number, cam?: THREE.Vector3): void { const d = cam ? cam.distanceTo(this.teaPos) : 99; this.tea?.update(dt, d); this.meet?.update(dt, d); for (const b of this.life) b.update(dt); for (const h of this.people) h.update(dt); for (const b of this.buses) b.animate(dt, 0, 0, false, 0, 0); }
  indoor(_p: THREE.Vector3): number { return 0; }
  groundAt(x: number, z: number, _y: number): number | null {
    if (Math.abs(x) > 81 || z > 61.5 || z < HALL_Z + 8) return null;
    for (const s of this.solids) if (x > s.x0 - 0.25 && x < s.x1 + 0.25 && z > s.z0 - 0.25 && z < s.z1 + 0.25) return null;
    if (z > PLAT_Z[0] && z < PLAT_Z[1] && Math.abs(x) < 45) return 0.15;
    if (z > ISLAND[0] && z < ISLAND[1] && Math.abs(x) < BAY * BAYS.length / 2) return 0.15;
    return 0;
  }
  dispose(): void { this.tea?.dispose(); this.tea = null; this.meet?.dispose(); this.meet = null; this.life = []; for (const h of this.people) h.dispose(); this.people = []; this.buses = []; disposeTree(this.root); }
}

import { bootFail, bootHandover, bootReady, bootStep } from './core/bootlog.ts'; // first: it must see errors of every other module
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { GameCommand, TripCheckpoint } from '../../Shared/contracts/index.ts';
import type { UpdateState } from '../../Shared/desktop.d.ts';
import { destinationById, ROUTE, stationById } from '../../Shared/route.ts';
import { vehicleById } from '../../Shared/vehicles.ts';
import { Net, params } from './core/net.ts';
import { detect, Governor, PROFILES, type Level } from './core/quality.ts';
import { SceneCoordinator } from './core/coordinator.ts';
import { GameAudio } from './core/audio.ts';
import { Sky } from './world/sky.ts';
import { laneMode, RoadWorld, roadText } from './world/roadWorld.ts';
import { BusStationWorld } from './world/busStation.ts';
import { createSite } from './world/sites.ts';
import type { VisitWorld } from './world/siteWorld.ts';
import { disposeTree, setAnisotropy } from './world/materials.ts';
import { clamp, smooth } from './world/noise.ts';
import { curvature, heading, laneOffset, pitch, pointAt, STOP } from './world/routePath.ts';
import { at, Builder, mesh } from './world/geo.ts';
import { Bus } from './vehicle/bus.ts';
import { Driver } from './vehicle/driver.ts';
import { Traffic } from './world/traffic.ts';
import { Dogs } from './world/dogs.ts';
import { Spray } from './world/spray.ts';
import { FilmPass, FxPass, installFilmGrade } from './core/fx.ts';
import { Human } from './characters/human.ts';
import { loadWardrobe, OUTFITS, pickLook } from './characters/wardrobe.ts';
import peopleUrl from '../assets/people.glb?url';
import sheetUrl from '../assets/people.webp?url';
import { faceYaw, PassengerManager } from './characters/passengers.ts';
import { EYE, Player, type CamMode } from './player/player.ts';
import { Hud } from './ui/hud.ts';
import { takePhoto, TEMPLATES } from './ui/photo.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const SMOKE = params.get('smoke') === '1', PREFLIGHT = params.get('preflight') === '1', FAST = SMOKE || PREFLIGHT, DEV = params.get('dev') === '1';
bootStep('kết nối máy chủ trong máy'); const net = new Net(), hud = new Hud(), audio = new GameAudio(), player = new Player();
const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: SMOKE || DEV });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.08, 3000);
installFilmGrade(); renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 0.92; renderer.shadowMap.type = THREE.PCFShadowMap; setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const hw = detect(renderer.getContext() as WebGL2RenderingContext); let level: Level = SMOKE ? 'LOW' : ((params.get('q') as Level | null) ?? hw.level), quality = { ...PROFILES[level] }, forced = '';
const gov = new Governor(), sky = new Sky(renderer, scene, quality.shadow); let composer: EffectComposer | null = null, fx: FxPass | null = null, spray = new Spray(quality.spray), hourNow = -1; scene.add(spray.points);

let dogs: Dogs | null = null; const dogCount = (): number => (level === 'LOW' ? 5 : level === 'MEDIUM' ? 8 : 12);
let road: RoadWorld | null = null, temple: VisitWorld | null = null, station: BusStationWorld | null = null, bus: Bus | null = null, parked: Bus | null = null, driver = new Driver(), driverMan: Human | null = null, traffic: Traffic | null = null;
bootStep(`đồ họa sẵn sàng (${hw.gpu}, ${level}), nạp nhân vật`);
try { await loadWardrobe(peopleUrl, sheetUrl); } catch (e) { bootFail(`không nạp được nhân vật: ${e instanceof Error ? e.message : String(e)}`); throw e; }
if (SMOKE) await new Promise((r) => setTimeout(r, 1500)); // self-test: the first snapshot must arrive before the game listens, as on a fast PC
bootStep('nạp xong nhân vật');
const conductor = new Human(7, 'conductor'), pax = new PassengerManager((id) => net.avatar(id)); const torch = new THREE.SpotLight('#fff4dc', 0, 45, 0.5, 0.6, 1.3); scene.add(torch, torch.target);
let started = false, menuOpen = true, clock = 0, elapsed = 0, frame = 0, tele = 0, saveT = 0, parkT = 0, departT = -1, simSpeed = 1, micT = 0, template = 0, photoReq = false, busy = false, lastTrip = 0, signObj: THREE.Object3D | null = null, bag: THREE.Object3D | null = null, gatherEnd = 0, testVisit = false, roll = 0, nod = 0, autoDoor = false; let checkpoint: TripCheckpoint | null = null;
/** Which world the next destination load builds, and whether the road is being entered from the bus station (a new trip, not a visit). */
let destKind: 'temple' | 'station' = 'temple', leftStation = false, stationT = 0;
const site = (): VisitWorld | BusStationWorld | null => temple ?? station;
/** Name of this trip's visit site. */
const destName = (): string => destinationById(net.snap?.trip.destinationId ?? '').name;
const stationName = (): string => stationById(net.snap?.settings.stationId ?? '').name;
const errors: string[] = []; addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

// ---------- rendering ----------
function applyQuality(): void {
  quality = { ...PROFILES[level] }; renderer.shadowMap.enabled = quality.shadow > 0; sky.sun.castShadow = quality.shadow > 0; sky.sun.shadow.mapSize.setScalar(quality.shadow || 512); sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null; sky.setShadowRange(quality.shadowRange); sky.sun.shadow.radius = quality.soft; composer?.dispose(); composer = null; fx?.dispose(); fx = null;
  spray.dispose(); spray = new Spray(quality.spray); scene.add(spray.points);
  if (quality.composer) {
    // Linear HDR scene with depth → bloom → AO / light shafts / motion blur → tone map + grade → vignette and grain.
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality.msaa }); rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera)); if (quality.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.5, 1.0));
    fx = new FxPass({ ao: quality.ao, rays: quality.rays, blur: quality.blur }); composer.addPass(fx); composer.addPass(new OutputPass()); composer.addPass(new FilmPass());
  }
  resize();
}
function resize(): void { const r = Math.min(devicePixelRatio, 1.5) * quality.pixelRatio * gov.scale; renderer.setPixelRatio(r); renderer.setSize(innerWidth, innerHeight, false); composer?.setPixelRatio(r); composer?.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);

// ---------- worlds ----------
const place = (b: Bus, s: number): void => { const p = pointAt(s, laneOffset(s)); b.group.position.set(p.x, p.y + 0.02, p.z); b.group.rotation.set(pitch(s), heading(s) - Math.atan((laneOffset(s + 1) - laneOffset(s - 1)) / 2), 0, 'YXZ'); b.group.updateMatrixWorld(true); };
function makeBus(): void { pax.alighted = false; if (bus) { conductor.root.removeFromParent(); pax.sync([]); disposeTree(bus.group); } driverMan?.dispose(); const def = vehicleById(net.snap!.trip.vehicleId); bus = new Bus(def, level !== 'LOW'); driverMan = new Human(3, 'driver'); driverMan.pose = 'drive'; driverMan.root.position.set(def.driver.x, def.driver.y - 0.02, def.driver.z + 0.08); bus.body.add(driverMan.root); scene.add(bus.group); bus.doorTarget = bus.doorOpen = driver.moving ? 0 : 1; place(bus, driver.s); pax.toBus(bus); pax.sync(net.snap!.passengers); player.aboard = true; player.pos.set(0.1, def.floorY, def.door[0] + 1.15); player.yaw = Math.PI; player.pitch = 0; }
function bindDriver(d: Driver): void { d.onArrive = (final) => { parkT = 0; autoDoor = false; if (final) { net.send({ type: 'status', status: 'finished' }); bus!.doorTarget = 1; audio.door(); audio.chime(); stationT = 0; hud.big(`Đã về ${stationName()}. Mời quý khách xuống xe – cảm ơn cả đoàn!`, 7); } else { audio.chime(); coord.driving('VEHICLE_PARKED'); hud.big('Xe đã dừng. Hãy mở cửa cho khách xuống!', 6); } }; }
const coord = new SceneCoordinator({
  fade: async (to) => { audio.fade(to); await hud.fade(to, FAST ? 0.1 : net.snap?.settings.fadeSeconds ?? 1.2); },
  loading: (t, p, e) => hud.loading(t, p, e, net.snap?.settings.showLoadingText ?? true),
  prepareDestination: async () => { hud.prompt(null); setPhoto(false); },
  saveCheckpoint: () => { checkpoint = snapshotState(); net.send({ type: 'checkpoint', data: checkpoint }); },
  saveVisit: () => { if (checkpoint) checkpoint.elapsed = elapsed; },
  unloadRoad: () => { traffic?.dispose(); traffic = null; dogs?.dispose(); dogs = null; conductor.root.removeFromParent(); pax.sync([]); driverMan?.dispose(); driverMan = null; bag = null; if (bus) disposeTree(bus.group); bus = null; road?.dispose(); road = null; renderer.renderLists.dispose(); },
  unloadDestination: () => { conductor.root.removeFromParent(); signObj = null; pax.alighted = false; pax.sync([]); if (parked) disposeTree(parked.group); parked = null; temple?.dispose(); temple = null; if (station) leftStation = true; station?.dispose(); station = null; renderer.renderLists.dispose(); },
  loadRoad: async (p, sig) => { road?.dispose(); roadText.station = stationName(); roadText.dest = destName(); const s = checkpoint?.roadS ?? ROUTE.startS; const w = new RoadWorld(quality); road = w; scene.add(w.root); await w.load(s, p, sig); await warm(s); },
  loadDestination: async (p, sig) => { if (DEV && params.get('failDest')) throw new Error('Lỗi thử nghiệm'); if (destKind === 'station') { const w = new BusStationWorld(quality, stationById(net.snap!.settings.stationId)); station = w; scene.add(w.root); await w.load(p, sig); await renderer.compileAsync(scene, camera); return; } const w = createSite(net.snap!.trip.destinationId, quality); temple = w; scene.add(w.root); await w.load(p, sig); await renderer.compileAsync(scene, camera); },
  validateRoad: () => (road?.isReady(checkpoint?.roadS ?? ROUTE.startS) ? null : 'Đoạn đường chưa sẵn sàng'),
  validateDestination: () => { const w = site(); return w ? w.validate() : 'Chưa có địa danh'; },
  placeAtDestination: () => { if (station) { const st = station, b = st.bay; parked = new Bus(vehicleById(net.snap!.trip.vehicleId), false); parked.group.position.set(b.x, 0.02, b.z); parked.group.rotation.y = b.yaw; parked.doorOpen = parked.doorTarget = 1; scene.add(parked.group); parked.group.updateMatrixWorld(true); st.spawn.copy(parked.group.localToWorld(parked.doorOutside.clone())).setY(0); pax.alighted = true; pax.toField(st.root, st.waypoints, (x, z, y) => st.groundAt(x, z, y)); player.aboard = false; player.pos.copy(st.spawn); player.yaw = -0.5; player.pitch = 0.05; player.mode = 'first'; gatherEnd = 0; return; } const t = temple!; parked = new Bus(vehicleById(net.snap!.trip.vehicleId), false); parked.group.position.set(-11, 0.02, 58); parked.group.rotation.y = -Math.PI / 2; parked.doorOpen = parked.doorTarget = 1; scene.add(parked.group); parked.group.updateMatrixWorld(true); pax.toField(t.root, t.waypoints, (x, z, y) => t.groundAt(x, z, y), t.area); pax.sync(net.snap!.passengers); player.aboard = false; player.pos.copy(t.spawn); player.yaw = 0; player.pitch = 0; player.mode = 'first'; gatherEnd = 0; },
  restoreBus: () => { driver = new Driver(checkpoint?.stopIndex ?? 0, checkpoint?.roadS ?? ROUTE.startS); bindDriver(driver); makeBus(); traffic = new Traffic(quality.traffic); scene.add(traffic.root); dogs?.dispose(); dogs = new Dogs(dogCount()); scene.add(dogs.root); player.mode = 'first'; if (net.snap!.trip.status !== 'boarding') bus!.doorOpen = bus!.doorTarget = 0; },
  onDestinationActive: () => { if (station) { hud.big(`Chào mừng về ${stationName()}! Chuyến đi đã kết thúc. Cảm ơn cả đoàn!`, 7); audio.chime(); return; } net.send({ type: 'status', status: 'exploring' }); hud.big(`Chào mừng tới ${destName()}`, 5); audio.bell(); },
  onRoadActive: (visited) => { if (leftStation) { leftStation = false; visited = false; } if (visited) { net.send({ type: 'status', status: 'driving' }); hud.big('Cả đoàn đã lên xe, tiếp tục hành trình!', 4); } testVisit = false; if (driver.stopIndex > 0 && net.snap!.trip.status !== 'boarding' && net.snap!.trip.status !== 'finished') departT = 4; },
  state: (s, log) => net.send({ type: 'scene', state: s, log }),
}, { timeoutMs: SMOKE ? 240000 : 60000, retries: 2 });
async function warm(s: number): Promise<void> { const p = pointAt(s, 0); camera.position.set(p.x, p.y + 3, p.z); sky.update(0.01, camera.position, net.snap!.settings.weather, net.snap!.settings.timeOfDay, 0.5, false); await renderer.compileAsync(scene, camera); }
const snapshotState = (): TripCheckpoint => ({ tripId: net.snap!.trip.id, routeId: ROUTE.id, roadS: driver.s, stopIndex: driver.stopIndex, elapsed, vehicleId: net.snap!.trip.vehicleId, seats: Object.fromEntries(net.snap!.passengers.map((p) => [p.seatId, p.userId])), player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw }, savedAt: Date.now() });

// ---------- conductor actions ----------
function toggleDoor(): void { if (!bus || !road) return; if (driver.moving) { hud.toast('Không được mở cửa khi xe đang chạy', 'warn'); return; } bus.doorTarget = bus.doorTarget ? 0 : 1; audio.door(); if (bus.doorTarget && coord.state === 'VEHICLE_PARKED') net.send({ type: 'action', action: 'door_open_at_stop' }); }
function depart(): void { const s = net.snap; if (!s || !bus || !road || coord.transitioning) return; if (s.trip.status !== 'boarding' || driver.stopIndex > 0) return; if (!player.aboard) { hud.toast('Lơ xe cần lên xe trước khi khởi hành', 'warn'); return; } bus.doorTarget = 0; driver.state = 'Ready'; departT = 2.2; audio.door(); hud.big('Xe chuẩn bị khởi hành', 3); }
/** Check-in muster (G): the conductor raises a hand where he stands; visitors come over and line up facing him until G is pressed again.
 *  Ending it checks in everyone standing in line. Only at the visit site while visiting. */
function muster(): void {
  if (pax.muster) { const ids = pax.lined; pax.setMuster(null); conductor.gesture = 'none'; $('h-muster').hidden = true; if (ids.length) net.send({ type: 'checkin_group', userIds: ids }); else hud.toast('Đã huỷ tập hợp'); return; }
  const st = net.snap?.trip.status; if (!temple || coord.state !== 'DESTINATION_ACTIVE' || gatherEnd || (st !== 'exploring' && st !== 'gathering')) { hud.toast('Chỉ tập hợp check-in được khi cả đoàn đang tham quan', 'warn'); return; }
  if (!pax.count) { hud.toast('Chưa có khách nào để tập hợp', 'warn'); return; }
  const p = player.pos; pax.setMuster({ x: p.x, z: p.z, yaw: bodyYaw }); audio.chime(); hud.big('Tập hợp check-in! Mời cả đoàn lại chỗ lơ xe và xếp hàng.', 4); $('h-muster').hidden = false;
}
function announce(): void { micT = 4; audio.chime(); const st = net.snap?.trip.status; hud.big(st === 'exploring' ? (temple?.id === 'thach_long' ? 'Mời cả đoàn chú ý: tham quan giữ trật tự, trang nghiêm trong khu thờ tự.' : 'Mời cả đoàn chú ý: đi theo lối đi, giữ vệ sinh chung và không tách đoàn.') : st === 'boarding' ? 'Kính chào quý khách! Bình luận LÊN XE để nhận ghế miễn phí.' : `Xe đang tới ${destName()}. Quý khách vui lòng ngồi tại chỗ.`, 5); net.send({ type: 'action', action: 'announce' }); }
function gather(): void { if (!temple || gatherEnd || coord.transitioning) return; const sec = FAST ? 2 : net.snap!.settings.gatherSeconds; gatherEnd = Date.now() + sec * 1000; coord.gathering(); net.send({ type: 'status', status: 'gathering' }); audio.chime(); hud.big(`Hết giờ tham quan. Mời cả đoàn ra xe trong ${sec} giây!`, 6); }
interface Act { label: string; d: number; run: () => void }
function findAction(): Act | null {
  const out: Act[] = [], eye = player.worldPos(bus).add(new THREE.Vector3(0, EYE, 0)), dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), add = (p: THREE.Vector3, r: number, label: string, run: () => void, face = 0.35): void => { const v = p.clone().sub(eye), d = v.length(); if (d < r && (d < 0.7 || v.normalize().dot(dir) > face)) out.push({ label, d, run }); };
  if (bus && road) { const b = bus, L = (x: number, y: number, z: number): THREE.Vector3 => b.body.localToWorld(new THREE.Vector3(x, y, z)), def = b.def, st = net.snap!.trip.status, zd = (def.door[0] + def.door[1]) / 2;
    add(L(def.driver.x, def.driver.y + 1.2, def.driver.z), 1.75, st === 'boarding' ? 'Trao đổi với tài xế và khởi hành' : st === 'finished' ? 'Bắt đầu chuyến mới' : 'Trao đổi với tài xế', () => { net.send({ type: 'action', action: 'talk_driver' }); if (st === 'boarding') depart(); else if (st === 'finished') void newTrip(); else hud.toast(`Tài xế: còn khoảng ${Math.round(driver.distanceToStop / 100) / 10} km tới điểm dừng.`); }, 0.6);
    add(L(def.width / 2 - 0.15, def.floorY + 0.75, zd), player.aboard ? 1.5 : 2.6, b.doorTarget ? 'Đóng cửa' : 'Mở cửa', toggleDoor, 0.3);
    if (bag) add(bag.getWorldPosition(new THREE.Vector3()), 2, 'Nhặt túi thất lạc', () => { bag?.removeFromParent(); bag = null; net.send({ type: 'action', action: 'pickup_item' }); });
    if (st === 'finished' || (st === 'boarding' && driver.stopIndex > 0)) { /* waiting for a new trip */ } }
  if (temple) { const t = temple; for (const i of t.infos) add(i.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 3, `Đọc: ${i.label}`, () => { hud.big(i.text, 10); net.send({ type: 'action', action: 'read_info', key: i.id }); }); if (t.wheelPos) { const w = t.wheelPos.clone().add(new THREE.Vector3(0, 1.6, 0)), dw = Math.hypot(w.x - eye.x, w.z - eye.z); if (dw < 6 && w.clone().sub(eye).setY(0).normalize().dot(dir) > 0.4) out.push({ label: 'Xoay kinh luân', d: dw - 3, run: () => { t.turnWheel?.(); audio.bell(); net.send({ type: 'action', action: 'turn_wheel' }); } }); }
    if (!signObj) add(t.signSpot.clone().add(new THREE.Vector3(0, 1, 0)), 3.5, 'Đặt biển tập trung', () => { const b = new Builder().box(0.6, 0.8, 0.03, 0, 0.62, 0.12, '#e6ab35', -0.2).box(0.6, 0.8, 0.03, 0, 0.62, -0.12, '#e6ab35', 0.2).box(0.44, 0.1, 0.035, 0, 0.75, 0.15, '#7c1712', -0.2); signObj = mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); signObj.position.copy(t.signSpot); t.root.add(signObj); net.send({ type: 'action', action: 'place_sign' }); });
    if (parked) add(parked.group.localToWorld(parked.doorOutside.setY(1.4)), 3.4, gatherEnd ? 'Lên xe đi ngay' : 'Kết thúc tham quan, gọi khách lên xe', () => { if (gatherEnd) gatherEnd = Date.now(); else gather(); }); }
  if (station) { const st = station; for (const i of st.infos) add(i.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 3, `Đọc: ${i.label}`, () => hud.big(i.text, 10)); if (parked) add(parked.group.localToWorld(parked.doorOutside.setY(1.4)), 3.4, 'Bắt đầu chuyến mới từ bến', () => void newTrip()); }
  const near = new THREE.Vector3(); for (const e of pax.entries) { e.h.root.getWorldPosition(near); near.y += e.h.pose === 'sit' ? 1.1 : 1.4; if (near.distanceTo(eye) < 1.9) add(near.clone(), 1.9, `Chào ${e.p.name}`, () => { e.h.gesture = 'wave'; e.gestT = 3; conductor.gesture = 'wave'; setTimeout(() => { conductor.gesture = 'none'; }, 2000); net.send({ type: 'action', action: 'greet_passenger', key: `u${e.p.userId}` }); }, 0.86); }
  return out.sort((a, b) => a.d - b.d)[0] ?? null;
}
/** Admin "Về bến": the old trip is dropped (the backend already made a new empty one). Go to the bus station from wherever we are. */
async function toStation(): Promise<void> {
  for (let i = 0; i < 40 && coord.transitioning; i++) await new Promise((r) => setTimeout(r, 250));
  checkpoint = null; departT = -1; gatherEnd = 0; testVisit = false; if (pax.muster) { pax.setMuster(null); $('h-muster').hidden = true; } menu(false);
  if (station) { hud.big(`Đã về ${stationName()}. Xe trống, chờ khách mới.`, 5); return; }
  destKind = 'station';
  if (coord.world === 'road') { if (bus) { bus.doorTarget = 1; } player.aboard = false; await coord.toDestination(stationName()); }
  else if (coord.world === 'destination') await coord.reloadDestination(stationName());
  hud.big(`Đã về ${stationName()}. Chuyến cũ đã huỷ, xe trống chờ khách mới. Đến cửa xe nhấn E để bắt đầu chuyến mới.`, 7);
}
async function newTrip(): Promise<void> { const r = await net.cmd('trip.create', { vehicleId: net.snap!.trip.vehicleId, vipSeats: net.snap!.trip.vipSeats }); if (r.error) hud.toast(r.error, 'warn'); }
async function resetRoad(): Promise<void> { if (coord.world === 'none' || coord.transitioning) return; checkpoint = null; departT = -1; if (coord.world === 'road') { audio.fade(1); await hud.fade(1, 0.5); traffic?.dispose(); traffic = null; dogs?.dispose(); dogs = null; if (bus) { conductor.root.removeFromParent(); pax.sync([]); driverMan?.dispose(); driverMan = null; disposeTree(bus.group); bus = null; } road!.dispose(); roadText.station = stationName(); roadText.dest = destName(); road = new RoadWorld(quality); scene.add(road.root); hud.loading('Đang chuẩn bị đường đi…', null); await road.load(ROUTE.startS, (d, t) => hud.loading('Đang chuẩn bị đường đi…', { done: d, total: t }), new AbortController().signal); driver = new Driver(); bindDriver(driver); makeBus(); traffic = new Traffic(quality.traffic); scene.add(traffic.root); dogs = new Dogs(dogCount()); scene.add(dogs.root); audio.fade(0); await hud.fade(0, 0.5); } else await coord.toRoad(); }
const CAMS: [CamMode, string][] = [['first', 'Góc nhìn thứ nhất'], ['third', 'Góc nhìn thứ ba'], ['exterior', 'Camera ngoài xe'], ['free', 'Camera tự do'], ['photo', 'Chế độ chụp ảnh']];
function setPhoto(on: boolean): void { $('photo').hidden = !on; pax.posing = on; $('ph-t').textContent = `Mẫu: ${TEMPLATES[template]![1]}`; }
let bodyYaw = 0; const tmpV = new THREE.Vector3();
function nextCam(): void { let i = CAMS.findIndex((c) => c[0] === player.mode) + 1; if (CAMS[i % CAMS.length]![0] === 'exterior' && !bus) i++; const [m, n] = CAMS[i % CAMS.length]!; player.setMode(m, camera); setPhoto(m === 'photo'); hud.toast(n); }
async function shoot(): Promise<{ files: number; previews: string[] }> { if (busy) return { files: 0, previews: [] }; busy = true; try { audio.shutter(); const r = await takePhoto(renderer, scene, camera, net, net.snap!, TEMPLATES[template]![0], temple ? destName() : `Trên đường tới ${destName()}`); resize(); if (r.error) hud.toast(`Không lưu được ảnh: ${r.error}`, 'warn'); else { hud.toast(`Đã lưu ${r.files} ảnh (9:16, 1:1, 16:9) vào album`, 'good'); net.send({ type: 'action', action: 'photo_taken' }); } return r; } finally { busy = false; } }
async function benchmark(): Promise<void> { hud.big('Đang đo hiệu năng 15 giây…', 15); let n = 0, worst = 0, last = performance.now(); const t0 = last; await new Promise<void>((res) => { const f = (): void => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++; if (t - t0 > 15000) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); const i = renderer.info, line = `Benchmark: ${(n / 15).toFixed(1)} FPS, khung chậm nhất ${worst.toFixed(0)} ms, ${pax.count} khách, ${level}, tỉ lệ ${(gov.scale * 100).toFixed(0)}%, geometry ${i.memory.geometries}, texture ${i.memory.textures}, GPU ${hw.gpu}`; hud.big(`${(n / 15).toFixed(1)} FPS · ${level}`, 6); net.send({ type: 'scene', state: coord.state, log: line }); }
const reloadPage = (pre: boolean): void => { const u = new URL(location.href); if (pre) u.searchParams.set('preflight', '1'); else u.searchParams.delete('preflight'); location.replace(u.toString()); };
const COMMANDS: Record<GameCommand, () => void> = { reload: () => reloadPage(false), preflight: () => {}, start: depart, photo: () => { photoReq = true; }, door: toggleDoor, gather, benchmark: () => void benchmark(), reset_road: () => void resetRoad(), to_station: () => void toStation(), test_destination: () => { testVisit = true; departT = -1; destKind = 'temple'; void coord.toDestination(destName()); }, test_return: () => void coord.toRoad(), emergency_return: () => { coord.cancel(); const go = (): void => { if (coord.transitioning) setTimeout(go, 300); else if (coord.world !== 'road') void coord.toRoad(); }; go(); }, reload_destination: () => void coord.reloadDestination(destName()) };

net.listen((m) => {
  hud.message(m); if (m.type === 'chat' && m.userId) pax.chat(m.userId, m.text); if (m.type === 'command') { if (m.name === 'reload') { reloadPage(!!m.args?.preflight); return; } COMMANDS[m.name](); }
  if (m.type !== 'snapshot') return; const s = m.data; hud.render(s); pax.maxBubbles = s.settings.maxBubbles; pax.bubbleSeconds = s.settings.bubbleSeconds; pax.showTags = s.settings.hudProfile !== 'CLEAN'; pax.avatarFaces = s.settings.avatarFaces; audio.volume = s.settings.volume;
  ($('testmode') as HTMLElement).hidden = s.mode !== 'test';
  if (!started) { started = true; void boot(); return; }
  if (s.settings.quality !== forced) { forced = s.settings.quality; const n = forced === 'AUTO' ? hw.level : (forced as Level); if (!SMOKE && !params.get('q') && n !== level) { level = n; gov.scale = 1; applyQuality(); hud.toast(`Đồ họa ${level}. Mật độ cảnh vật đổi ở lần tải cảnh tiếp theo.`); } }
  if (bus && !coord.transitioning && bus.def.id !== s.trip.vehicleId && !driver.moving) makeBus();
  if (bus || site()) pax.sync(s.passengers); lastTrip = s.trip.id;
  const lost = s.event?.template === 'lost_item' ? (s.event.data.seatId as string) : null; if (lost && !bag && bus) { const seat = bus.seat(lost); if (seat) { bag = mesh(new Builder().box(0.3, 0.24, 0.16, 0, 0.12, 0, '#a33a2a').box(0.2, 0.03, 0.03, 0, 0.3, 0, '#3a2018').geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); bag.position.set(seat.x * 0.35, seat.y, seat.z + 0.42); bus.body.add(bag); } } else if (!lost && bag) { bag.removeFromParent(); bag = null; }
  ($('m-q') as HTMLSelectElement).value = s.settings.quality; ($('m-vol') as HTMLInputElement).value = String(s.settings.volume); $('m-ver').textContent = `Phiên bản ${s.version} · ${hw.gpu.replace(/ANGLE \(|\)$/g, '').slice(0, 70)}`;
});
async function boot(): Promise<void> {
  bootHandover();
  if (net.snap!.trip.status === 'finished' && !FAST) { // the last trip ended: start the next one empty instead of replaying the old one
    const old = net.snap!.trip.id; await net.cmd('trip.create', { vehicleId: net.snap!.trip.vehicleId, vipSeats: net.snap!.trip.vipSeats });
    for (let i = 0; i < 40 && net.snap!.trip.id === old; i++) await new Promise((r) => setTimeout(r, 100)); }
  const s = net.snap!; forced = s.settings.quality; if (forced !== 'AUTO' && !SMOKE && !params.get('q')) level = forced as Level; applyQuality();
  const c = s.trip.checkpoint; if (c && c.tripId === s.trip.id && s.trip.status !== 'boarding') checkpoint = c; else if (s.trip.status !== 'boarding') checkpoint = { ...snapshotState(), roadS: s.trip.stopIndex > 0 || s.trip.status !== 'driving' ? STOP.s : ROUTE.startS, stopIndex: s.trip.stopIndex > 0 || s.trip.status !== 'driving' ? 1 : 0 };
  if (params.get('s')) checkpoint = { ...snapshotState(), roadS: Number(params.get('s')), stopIndex: 0 };
  const resume = s.trip.status, ok = await coord.boot(); bootReady(ok); if (ok) { if (resume === 'exploring' || resume === 'gathering') net.send({ type: 'status', status: 'driving' }); if (resume === 'driving' && driver.stopIndex === 0) departT = 4; if (FAST) void smoke(); else if (DEV) { menu(false); } else menu(true); }
}

// ---------- input ----------
function menu(open: boolean): void { menuOpen = open; $('menu').hidden = !open; if (open) document.exitPointerLock?.(); player.keys.clear(); $('m-play').textContent = net.snap?.trip.status === 'boarding' ? 'Vào xe' : 'Tiếp tục'; }
function play(): void { audio.start(); menu(false); if (!DEV) void $('view').requestPointerLock()?.catch?.(() => {}); }
$('m-play').onclick = play; $('m-new').onclick = () => { void newTrip(); play(); }; $('m-admin').onclick = () => { if (window.desktop) window.desktop.openAdmin(); else open(`/Admin/?token=${params.get('token')}`); }; $('m-quit').onclick = () => window.desktop?.quit(); $('m-quit').hidden = !window.desktop;
$<HTMLSelectElement>('m-q').onchange = (e) => void net.cmd('settings.update', { quality: (e.target as HTMLSelectElement).value }); $<HTMLInputElement>('m-vol').onchange = (e) => void net.cmd('settings.update', { volume: Number((e.target as HTMLInputElement).value) });
// Losing the mouse lock opens the menu only when the player pressed Esc. Alt+Tab or another window taking focus also drops the lock:
// then the game keeps running without the menu and a click on the view takes control again.
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement || menuOpen || DEV || FAST) return; setTimeout(() => { if (document.pointerLockElement || menuOpen) return; if (document.hasFocus() && document.visibilityState === 'visible') menu(true); else player.keys.clear(); }, 120); });
addEventListener('focus', () => { if (!document.pointerLockElement && !menuOpen && started && !DEV && !FAST) hud.toast('Bấm chuột vào màn hình để điều khiển tiếp'); });
$('view').addEventListener('mousedown', () => { if (!document.pointerLockElement && !DEV) play(); else if (player.mode === 'photo') photoReq = true; }); addEventListener('mousemove', (e) => { if (document.pointerLockElement) player.addLook(e.movementX, e.movementY); }); addEventListener('wheel', (e) => { player.orbit = clamp(player.orbit + e.deltaY * 0.01, 6, 24); });
addEventListener('keyup', (e) => player.keys.delete(e.code)); addEventListener('blur', () => player.keys.clear());
addEventListener('keydown', (e) => {
  if (e.code === 'F11') { window.desktop?.fullscreen(); return; } if (menuOpen) return; if (['Tab', 'Space', 'F1'].includes(e.code)) e.preventDefault(); if (e.repeat) return; player.keys.add(e.code);
  if (e.code === 'KeyE') findAction()?.run(); if (e.code === 'KeyT') announce(); if (e.code === 'KeyG') muster(); if (e.code === 'KeyF') { torch.userData.on = !torch.userData.on; } if (e.code === 'KeyC') nextCam(); if (e.code === 'KeyM') $('bigmap').hidden = !$('bigmap').hidden; if (e.code === 'Tab') { hud.missionsAll = !hud.missionsAll; if (net.snap) hud.render(net.snap); } if (e.code === 'KeyH' && bus) audio.horn(); if (player.mode === 'photo' && /^Digit[1-4]$/.test(e.code)) { template = Number(e.code[5]) - 1; setPhoto(true); }
});
player.onStep = () => audio.step(temple ? temple.indoor(player.pos) : 0);
// Auto-update from GitHub Releases, driven from inside the game menu
function showUpdate(u: UpdateState): void { const b = $<HTMLButtonElement>('u-btn'), bar = $<HTMLProgressElement>('u-bar'); const T: Record<UpdateState['state'], [string, string, boolean]> = { idle: ['Cập nhật qua GitHub', 'Kiểm tra cập nhật', true], checking: ['Đang kiểm tra…', 'Đang kiểm tra', false], none: ['Bạn đang dùng bản mới nhất', 'Kiểm tra lại', true], available: [`Có phiên bản ${u.version ?? ''}`, 'Tải về', true], downloading: [`Đang tải ${Math.round(u.percent ?? 0)}%`, 'Đang tải', false], ready: [`Đã tải xong bản ${u.version ?? ''}`, 'Cài và khởi động lại', true], error: [`Lỗi cập nhật: ${u.message ?? ''}`, 'Thử lại', true], unsupported: ['Tự cập nhật chỉ có ở bản cài đặt Windows', 'Kiểm tra cập nhật', false] }; const [t, l, on] = T[u.state]; $('u-text').textContent = t; b.textContent = l; b.disabled = !on; bar.hidden = u.state !== 'downloading'; bar.value = u.percent ?? 0; b.onclick = () => void window.desktop?.update(u.state === 'available' ? 'download' : u.state === 'ready' ? 'install' : 'check'); }
if (window.desktop) { window.desktop.onUpdate(showUpdate); void window.desktop.updateState().then(showUpdate); } else showUpdate({ state: 'unsupported' });

// ---------- simulation ----------
function step(dt: number): void {
  const s = net.snap!, cfg = s.settings, halted = s.trip.paused; clock += dt;
  if (road && bus) {
    const wet = sky.wetness; laneMode.value = cfg.laneMode === 'one_way' ? 1 : 0; road.setWet(wet);
    const sp = FAST ? 1 : cfg.tripSpeed || 1, n = Math.ceil(sp), sdt = (dt * sp) / n;
    const lead = halted || !traffic ? { gap: 999, speed: 0 } : traffic.update(dt * sp, { s: driver.s, v: driver.speed, len: bus.def.length, offset: laneOffset(driver.s) }, cfg.trafficDensity, cfg.laneMode === 'one_way');
    if (departT > 0 && !halted && (departT -= dt) <= 0) { if (bus.doorOpen > 0.02 || !player.aboard) { departT = 0.6; if (bus.doorTarget && player.aboard) { bus.doorTarget = 0; audio.door(); } } else { departT = -1; driver.depart(); if (driver.stopIndex === 0) net.send({ type: 'status', status: 'driving' }); audio.horn(); } }
    if (dogs && !halted) dogs.update(dt, { s: driver.s, v: driver.speed * sp, d: laneOffset(driver.s) }, camera.position, (d) => audio.bark(d));
    for (let k = 0; k < n; k++) driver.update(sdt, { go: road.isReady(driver.s + 30 + driver.speed * sp), doorsClosed: bus.doorOpen < 0.02, emergency: s.trip.emergency, paused: halted, maxSpeed: cfg.maxSpeedKmh / 3.6, wet, leadGap: lead.gap, leadSpeed: lead.speed });
    if (!coord.transitioning) { if (driver.state === 'ApproachingStop' || driver.state === 'Braking') coord.driving('APPROACHING_STOP'); else if (driver.moving) coord.driving('ROAD_DRIVING'); }
    if (coord.state === 'VEHICLE_PARKED' && driver.stopIndex === 1 && !halted && !s.trip.emergency) { parkT += dt; if (parkT > 20 && !bus.doorTarget && !autoDoor) { autoDoor = true; bus.doorTarget = 1; audio.door(); hud.toast('Tài xế đã mở cửa giúp'); } if (bus.doorOpen > 0.95) { parkT = Math.max(parkT, 20.01); if (parkT > 23) { parkT = -1e9; bus.doorTarget = 0; driver.state = 'WaitingForDeparture'; destKind = 'temple'; void coord.toDestination(destName()); } } }
    if (driver.moving && !halted) { elapsed += dt; if ((saveT += dt) > 10) { saveT = 0; checkpoint = snapshotState(); net.send({ type: 'checkpoint', data: checkpoint }); } }
    place(bus, driver.s); const lat = driver.speed ** 2 * curvature(driver.s); roll += (clamp(lat * 0.012, -0.045, 0.045) - roll) * Math.min(1, dt * 2.5); nod += (clamp(driver.accel * 0.008, -0.03, 0.02) - nod) * Math.min(1, dt * 3); const v = Math.min(1, driver.speed / 12); bus.body.rotation.set(nod + Math.sin(clock * 7.3) * 0.0011 * v, 0, roll + Math.sin(clock * 5.1) * 0.0016 * v); bus.body.position.y = Math.sin(clock * 9.1) * 0.006 * v + Math.sin(clock * 23) * 0.0012; bus.group.updateMatrixWorld(true);
    const near = driver.distanceToStop < 90 && driver.moving; bus.blink = near || (departT > 0 && departT < 3); bus.animate(halted ? 0 : dt, driver.speed * sp, driver.steer, driver.braking, sky.night, clock);
    if (driverMan) { driverMan.steer = driver.steer * 2.2; driverMan.gesture = 'none'; driverMan.update(dt); }
    if (player.aboard && player.moving) for (const q of bus.def.seats) if (Math.abs(q.z - player.pos.z) < 0.3 && Math.abs(q.y - player.pos.y) < 0.9) { net.send({ type: 'action', action: 'inspect_row', key: `d${q.deck}r${q.row}` }); break; }
    if (s.trip.status === 'finished' && driver.stopIndex > 1 && !coord.transitioning) {
      if (!pax.alighted && bus.doorOpen > 0.9) { pax.disembark(); hud.toast('Khách đang xuống xe và chào tạm biệt'); }
      stationT += dt; if (pax.alighted && pax.count === 0 && stationT > 0 && stationT < 1e8) { stationT = -1e9; hud.big('Mọi người đã xuống xe. Lơ xe xuống xe để vào bến.', 6); }
      if (!player.aboard && pax.alighted && (pax.count === 0 || stationT > 12)) { destKind = 'station'; void coord.toDestination(stationName()); }
    }
    if (!player.aboard && driver.moving) { player.aboard = true; player.pos.set(0, bus.def.floorY, bus.def.door[1] + 0.3); }
  }
  const w0 = site(), g = (x: number, z: number, y: number): number | null => (w0 ? w0.groundAt(x, z, y) : road ? road.groundAt(x, z) : 0);
  const g2 = (x: number, z: number): boolean => { if (road && bus) { const d = Math.hypot(x - bus.group.position.x, z - bus.group.position.z); return d > 45; } if (parked) { const p = parked.group.worldToLocal(new THREE.Vector3(x, 0, z)); return Math.abs(p.x) < parked.halfW + 0.3 && Math.abs(p.z) < parked.def.length / 2 + 0.4; } return false; };
  if (station) { station.update(dt, camera.position); parked?.animate(dt, 0, 0, false, sky.night, clock); }
  if (pax.muster) { if (!temple || gatherEnd || coord.transitioning) { pax.setMuster(null); $('h-muster').hidden = true; } else { const n = pax.lined.length, t = `Đang tập hợp check-in: ${n}/${pax.count} khách đã vào hàng · Nhấn G để xong`; if ($('h-muster').textContent !== t) $('h-muster').textContent = t; } }
  if (temple) { temple.night = sky.night; temple.update(dt); parked?.animate(dt, 0, 0, false, sky.night, clock); const end = s.trip.visitEndsAt; if (!gatherEnd && !testVisit && coord.state === 'DESTINATION_ACTIVE' && s.trip.status === 'exploring' && end && !halted && Date.now() > end) gather(); if (gatherEnd && !halted && Date.now() > gatherEnd && !coord.transitioning) { gatherEnd = 0; if (parked && player.pos.distanceTo(parked.group.position) < 11) net.send({ type: 'action', action: 'board_on_time' }); void coord.toRoad(); } }
  if (!menuOpen || FAST) player.update(dt, bus, g, g2);
}
let last = performance.now(), acc = 0;
function loop(now: number): void {
  requestAnimationFrame(loop); const lim = net.snap?.settings.fpsLimit ?? 60; acc += now - last; last = now; if (acc < 1000 / lim - 2) return; const real = acc / 1000; acc = 0; const dt = Math.min(0.1, real); frame++;
  if (!net.snap || (!road && !site()) || !(bus || site())) return; if (coord.transitioning && $('fade').style.opacity !== '0' && !DEV) { /* black: keep simulation frozen while worlds swap */ if (coord.state !== 'FADE_IN' && coord.state !== 'FADE_OUT') return; }
  for (let i = 0; i < simSpeed; i++) step(dt); const s = net.snap, t = dt * simSpeed;
  player.camera(camera, dt, bus, (x, z, y) => { const w = site(); return w ? w.groundAt(x, z, y) ?? null : road!.groundAt(x, z); }); camera.updateMatrixWorld();
  const indoor = site()?.indoor(camera.position) ?? 0; sky.indoor = indoor; renderer.toneMappingExposure = 0.92 + indoor * 0.75; const weather = s.event?.template === 'weather' ? 'rain' : s.settings.weather;
  // The sun glides to a new time of day (0.3 game-hours per second) instead of jumping, so a sunset can be watched arriving.
  { const target = s.settings.timeOfDay; if (hourNow < 0 || FAST) hourNow = target; else { const diff = ((target - hourNow + 36) % 24) - 12; hourNow = (hourNow + Math.sign(diff) * Math.min(Math.abs(diff), 0.3 * dt) + 24) % 24; } }
  sky.update(t, camera.position, weather, hourNow, s.settings.wind, player.aboard && player.mode !== 'exterior' && player.mode !== 'free', temple ? 3.6 : 1.7);
  road?.update(dt, bus ? bus.group.position : camera.position); pax.update(t, camera.position, quality.level === 'LOW' ? 3 : 2, frame, gatherEnd > 0);
  // third-person body
  const show = player.mode !== 'first'; conductor.root.visible = show; if (show) { const par: THREE.Object3D | null = player.aboard && bus ? bus.body : site()?.root ?? scene; if (conductor.root.parent !== par) par.add(conductor.root); conductor.root.position.copy(player.pos); const still = player.mode === 'free' || player.mode === 'photo'; if (!still) bodyYaw = player.yaw; conductor.root.rotation.y = bodyYaw; conductor.pose = player.moving && !still ? 'walk' : 'stand'; conductor.walkSpeed = player.running ? 2.2 : 1.35;
    if (player.mode === 'photo') { conductor.gesture = 'pose'; conductor.faceYaw = faceYaw(conductor.root, conductor.root.getWorldPosition(tmpV), camera.position); } else conductor.gesture = micT > 0 ? 'talk' : pax.muster ? 'wave' : conductor.gesture === 'talk' || conductor.gesture === 'pose' ? 'none' : conductor.gesture; conductor.update(dt); }
  micT -= dt; torch.intensity = torch.userData.on ? 90 : 0; torch.position.copy(camera.position); torch.target.position.copy(camera.position).add(new THREE.Vector3(0, 0, -5).applyQuaternion(camera.quaternion));
  if (!menuOpen && frame % 4 === 0 && player.mode !== 'free' && player.mode !== 'photo' && !coord.transitioning) hud.prompt(findAction()?.label ?? null); else if (menuOpen || player.mode === 'free' || player.mode === 'photo') hud.prompt(null); $('dot').style.display = player.mode === 'first' && !menuOpen ? '' : 'none';
  if (frame % 5 === 0) { const w = player.worldPos(bus), d = bus ? driver.distanceToStop : 0; hud.map({ s: driver.s, heading: heading(driver.s), kmh: driver.speed * 3.6, dist: d, eta: driver.speed > 2 ? d / driver.speed : null, px: w.x, pz: w.z, pyaw: player.worldYaw(bus), temple, station: stationName(), dest: destName() }); } if (frame % 20 === 0) hud.tick();
  audio.update(dt, { speed: driver.speed, accel: driver.accel, inside: player.aboard && player.mode !== 'exterior', road: !!road, wind: s.settings.wind, rain: sky.wetness, cave: indoor, night: sky.night, distBus: bus ? camera.position.distanceTo(bus.group.position) : 99 });
  if (bus && road) { const g = bus.group, d = bus.def, hw = bus.halfW - 0.2, f = new THREE.Vector3(0, 0, -1).applyQuaternion(g.quaternion); spray.update(t, d.wheelZ.flatMap((z) => [g.localToWorld(new THREE.Vector3(-hw, 0, z)), g.localToWorld(new THREE.Vector3(hw, 0, z))]), f, driver.speed, sky.wetness, g.position.y + 0.02, 1 - sky.night * 0.85); } else spray.clear();
  if (fx) fx.frame(camera, bus ? bus.group : null, bus ? new THREE.Vector3(bus.halfW, bus.def.height, bus.def.length / 2) : new THREE.Vector3(), sky.sunDir, sky.sunCol, sky.rays, dt);
  if (composer) composer.render(dt); else renderer.render(scene, camera);
  if (photoReq) { photoReq = false; void shoot(); }
  if (!FAST && !DEV && document.visibilityState === 'visible') { const was = gov.scale, r = gov.update(real, lim); if (r === 'drop' && s.settings.quality === 'AUTO') { const o: Level[] = ['LOW', 'MEDIUM', 'HIGH', 'ULTRA'], i = o.indexOf(level); if (i > 0) { level = o[i - 1]!; applyQuality(); hud.toast(`Đã tự giảm đồ họa xuống ${level} để giữ khung hình`); } } else if (Math.abs(was - gov.scale) > 0.01) resize(); }
  if ((tele += dt) > 1) { tele = 0; net.send({ type: 'telemetry', s: driver.s, speed: driver.speed, fps: gov.fps, quality: level }); }
}
requestAnimationFrame(loop); void smooth; void at; void lastTrip;

// ---------- packaged self-test: real worlds, real backend, real file output ----------
async function smoke(): Promise<void> {
  const T0 = performance.now(); let lf = frame, lt = T0; const say = (m: string): void => { const t = performance.now(), f = ((frame - lf) * 1000) / Math.max(1, t - lt); lf = frame; lt = t; console.info(`smoke ${((t - T0) / 1000).toFixed(0)}s ${m} fps=${f.toFixed(1)} s=${driver.s.toFixed(0)} state=${coord.state}`); };
  const out: { checks: Record<string, boolean>; notes: string[]; shots: Record<string, string>; errors: string[] } = { checks: {}, notes: [`GPU ${hw.gpu}`], shots: {}, errors }, sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms)), until = async (f: () => boolean, sec: number): Promise<boolean> => { const t = performance.now(); while (performance.now() - t < sec * 1000) { if (f()) return true; await sleep(100); } return false; }, shot = async (k: string): Promise<void> => { if (PREFLIGHT) return; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); renderer.render(scene, camera); out.shots[k] = renderer.domElement.toDataURL('image/jpeg', 0.8); };
  try {
    menu(false); if (PREFLIGHT) hud.big('Đang kiểm tra trước khi LIVE: xe chạy tới chùa rồi quay lại…', 12); const n0 = net.snap!.passengers.length + 6; for (let i = 1; i <= 6; i++) await net.cmd('passenger.add', { name: `Khách thử ${i}` }); out.checks.passengersSeated = await until(() => pax.count === n0 && net.snap!.passengers.length === n0, 20); say('passengersSeated=' + out.checks.passengersSeated); await shot('bus');
    checkpoint = { ...snapshotState(), roadS: STOP.s - 160, stopIndex: 0 }; driver = new Driver(0, STOP.s - 160); bindDriver(driver); place(bus!, driver.s); await road!.load(driver.s, () => {}, new AbortController().signal); simSpeed = 4;
    out.checks.startAccepted = !!(await net.cmd('trip.start')).ok; say('startAccepted=' + out.checks.startAccepted); const s0 = driver.s; out.checks.busDrives = await until(() => driver.s > s0 + 20, 90); say('busDrives=' + out.checks.busDrives); player.setMode('exterior', camera); await sleep(600); await shot('road'); player.setMode('first', camera);
    out.checks.busStopsAtStop = await until(() => driver.stopIndex === 1 && driver.speed === 0, 180); say('busStopsAtStop=' + out.checks.busStopsAtStop); toggleDoor(); out.checks.destinationLoaded = await until(() => coord.state === 'DESTINATION_ACTIVE', 240); say('destinationLoaded=' + out.checks.destinationLoaded); out.checks.onlyOneWorld = !road && !bus && !!temple; say('onlyOneWorld=' + out.checks.onlyOneWorld); out.checks.passengersAtTemple = pax.count === n0; say('passengersAtTemple=' + out.checks.passengersAtTemple); await sleep(800);
    player.setMode('free', camera); player.free.set(0, 2.4, 25); player.pitch = -0.16; player.yaw = 0; await sleep(1500); await shot('temple'); const r = await shoot(); out.checks.photosSaved = r.files === 3; say('photosSaved=' + out.checks.photosSaved); player.setMode('first', camera); await sleep(300); const z0 = player.pos.z; player.yaw = 0; player.keys.add('KeyW'); await sleep(2500); player.keys.clear(); out.checks.walkedAtTemple = player.pos.z < z0 - 0.5; say('walkedAtTemple=' + out.checks.walkedAtTemple);
    out.checks.exploringRecorded = net.snap!.trip.status === 'exploring'; say('exploringRecorded=' + out.checks.exploringRecorded); gather(); out.checks.returnedToRoad = await until(() => coord.state === 'ROAD_DRIVING' && !!bus, 240); say('returnedToRoad=' + out.checks.returnedToRoad); out.checks.worldSwappedBack = !!road && !temple; say('worldSwappedBack=' + out.checks.worldSwappedBack); out.checks.tripStateKept = net.snap!.passengers.length === n0 && pax.count === n0 && Math.abs(driver.s - STOP.s) < 40 && driver.stopIndex === 1; say('tripStateKept=' + out.checks.tripStateKept); const s1 = driver.s; out.checks.busResumes = await until(() => driver.s > s1 + 5, 90); say('busResumes=' + out.checks.busResumes); await shot('resume'); out.notes.push(...coord.log.slice(-60));
  } catch (e) { errors.push(e instanceof Error ? e.stack ?? e.message : String(e)); }
  out.checks.noErrors = errors.length === 0; say('noErrors=' + out.checks.noErrors);
  if (!PREFLIGHT) { // send the result; retry, and as a last resort without the screenshots
    for (let i = 0; i < 4; i++) { try { await net.post('smoke', i < 3 ? out : { ...out, shots: {}, notes: [...out.notes, 'shots dropped: upload failed'] }); say('result sent'); return; } catch (e) { say('result send failed: ' + String(e)); await sleep(2000); } }
    return; }
  simSpeed = 1; const ok = Object.values(out.checks).every(Boolean); await net.cmd('test.preflightResult', { checks: out.checks, errors: errors.map((e) => e.slice(0, 2000)).slice(0, 20) });
  const u = new URL(location.href); u.searchParams.delete('preflight'); history.replaceState(null, '', u.toString());
  hud.big(ok ? 'Kiểm tra trước khi LIVE: ĐẠT. Xem chi tiết trong Bảng điều khiển.' : 'Kiểm tra trước khi LIVE: CÓ LỖI. Xem chi tiết trong Bảng điều khiển.', 10); menu(true);
}
if (DEV) Object.assign(window, { G: { THREE, scene, Human, pickLook, OUTFITS, get driver() { return driver; }, setHour: (h: number) => { hourNow = h; }, get fx() { return fx; }, get dogs() { return dogs; }, get bus() { return bus; }, get temple() { return temple; }, destName, get station() { return station; }, muster, newTrip, goStation: () => { destKind = 'station'; void coord.toDestination(stationName()); }, get road() { return road; }, player, camera, coord, net, pax, renderer, sky, gather, setSim: (n: number) => { simSpeed = n; }, view: (x: number, y: number, z: number, yaw: number, p: number) => { player.setMode('free', camera); player.free.set(x, y, z); player.yaw = yaw; player.pitch = p; } } });

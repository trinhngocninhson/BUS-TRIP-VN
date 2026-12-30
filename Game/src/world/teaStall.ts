import * as THREE from 'three';
import { Human, type Bone } from '../characters/human.ts';
import { Builder } from './geo.ts';

/** A roadside tea stall (quán trà đá) at the bus station: a low table, six plastic stools and six regulars
 *  who take turns telling their own story in speech bubbles. All six are invented characters. */
interface Regular { name: string; seed: number; look: { hat?: string; glasses?: boolean; chain?: boolean; pendant?: boolean; bald?: boolean }; lines: string[] }
const REGULARS: Regular[] = [
  { name: 'Anh Tư Mũ Trắng', seed: 0, look: { hat: '#f1efe8', chain: true }, lines: ['Sáng nay tôi ra bến từ 5 giờ, xe đầu tiên đi Thạch Long chật kín.', 'Cốc trà đá 3 nghìn mà ngồi được cả buổi, sướng hơn quán cà phê.', 'Ai đi chùa nhớ mua chai nước, đường lên hang dốc lắm.', 'Mai có đoàn 40 khách nữa, bến lại vui.'] },
  { name: 'Chú Bảy Kính Đen', seed: 0, look: { glasses: true, bald: true, pendant: true }, lines: ['Đeo kính đen cho đỡ chói thôi, chứ tôi hiền lắm.', 'Ngày xưa đường này toàn đá, giờ trải nhựa đi êm ru.', 'Thằng cháu tôi làm lơ xe, hôm nào cũng kể khách vui.', 'Uống trà đi, chuyện gì rồi cũng qua.'] },
  { name: 'Anh Ba Dây Chuyền', seed: 0, look: { chain: true, pendant: true, glasses: true }, lines: ['Dây chuyền này mạ thôi, ai hỏi tôi cũng nói thật.', 'Hôm qua tắc đường ở cầu, xe nhích từng tí một.', 'Đi xe khách thì nhớ thắt dây an toàn nhé các bác.', 'Cho thêm đĩa hướng dương nữa chị ơi!'] },
  { name: 'Chú Sáu Xe Ôm', seed: 0, look: { hat: '#2f5d3a' }, lines: ['Ai xuống bến cần xe ôm thì gọi tôi, giá rẻ.', 'Chạy xe ôm hai mươi năm, đường nào tôi cũng thuộc.', 'Trời này mà mưa thì khách đông lắm.', 'Thôi tôi chạy một cuốc rồi quay lại uống tiếp.'] },
  { name: 'Anh Năm Trọc', seed: 0, look: { bald: true, chain: true }, lines: ['Cạo trọc cho mát, mùa hè ở bến nóng như rang.', 'Tôi bán vé ở quầy số 3, ai cần cứ hỏi.', 'Chuyến về muộn nhất là 8 giờ tối nhé.', 'Ngồi đây xem xe ra vào cũng vui phết.'] },
  { name: 'Anh Hai Áo Hoa', seed: 0, look: { hat: '#1d1d1f', glasses: true }, lines: ['Áo hoa này vợ mua cho, mặc đi đâu cũng có người hỏi.', 'Tối qua xem bóng đá, giờ vẫn còn buồn ngủ.', 'Lên chùa Thạch Long nhớ chụp ảnh tháp cờ, đẹp lắm.', 'Ai thua cờ tướng thì trả tiền trà nhé!'] },
];
/** Table top height, glass height, and the point of the 'drink' gesture where the hand is on the table. */
const TOP = 0.445, CUP_H = 0.11, REACH = 0.21, DRINK_SECONDS = 4.6;
const glassMat = new THREE.MeshStandardMaterial({ color: '#e8f2f5', transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
const teaMat = new THREE.MeshStandardMaterial({ color: '#b5742a', transparent: true, opacity: 0.85, roughness: 0.2 }), iceMat = new THREE.MeshStandardMaterial({ color: '#f4fbff', transparent: true, opacity: 0.8, roughness: 0.05 });
const FONT = '"Segoe UI", "Noto Sans", Arial, sans-serif';

function bubble(name: string, text: string): THREE.Sprite {
  const c = document.createElement('canvas'), g0 = c.getContext('2d')!; g0.font = `30px ${FONT}`;
  const lines: string[] = []; let cur = ''; for (const w of text.split(' ')) { const n = cur ? cur + ' ' + w : w; if (g0.measureText(n).width > 400 && cur) { lines.push(cur); cur = w; } else cur = n; } lines.push(cur);
  const W = Math.ceil(Math.min(460, Math.max(200, ...lines.map((l) => g0.measureText(l).width + 48)))), H = lines.length * 38 + 84; c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,253,246,.96)'; g.beginPath(); g.roundRect(2, 2, W - 4, H - 22, 18); g.fill(); g.beginPath(); g.moveTo(W / 2 - 14, H - 22); g.lineTo(W / 2, H - 2); g.lineTo(W / 2 + 14, H - 22); g.fill();
  g.fillStyle = '#b5371f'; g.font = `bold 26px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, 28, W - 24);
  g.fillStyle = '#1c2227'; g.font = `30px ${FONT}`; lines.forEach((l, i) => g.fillText(l, W / 2, 66 + i * 38, W - 24));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.center.set(0.5, 0); s.scale.set(W / 300, H / 300, 1); s.renderOrder = 22; return s;
}

export class TeaStall {
  readonly root = new THREE.Group(); private men: Human[] = []; private cups: { cup: THREE.Group; spot: THREE.Vector3; d: number; wait: number }[] = []; private tmp = new THREE.Vector3(); private talk = -1; private talkT = 2; private bub: THREE.Sprite | null = null; private next = 0; private paused = false; private lineIx = REGULARS.map(() => 0);
  constructor() {
    this.root.name = 'TeaStall';
    const b = new Builder(), R = 1.12;
    // Low wooden table, six blue plastic stools, a tray with a big ice-tea jug and glasses
    b.box(1.24, 0.05, 1.24, 0, 0.42, 0, '#7a5232'); for (const [x, z] of [[-0.54, -0.54], [0.54, -0.54], [-0.54, 0.54], [0.54, 0.54]]) b.box(0.06, 0.4, 0.06, x!, 0.2, z!, '#5e3e25');
    b.cyl(0.24, 0.24, 0.02, 0, 0.455, 0, '#c9cfd4', 20).cyl(0.08, 0.075, 0.24, 0, 0.58, 0, '#d8b46a', 14).cyl(0.04, 0.04, 0.04, 0, 0.72, 0, '#e9e2d0', 10);
    b.cyl(0.11, 0.11, 0.02, 0.35, 0.455, -0.3, '#d9d6cf', 16).sph(0.06, 0.35, 0.47, -0.3, '#3b3226', 1, 0.35, 1); // sunflower seeds
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6, x = Math.sin(a) * R, z = Math.cos(a) * R;
      b.cyl(0.17, 0.15, 0.04, x, 0.45, z, '#2b67c4', 16).cyl(0.15, 0.2, 0.43, x, 0.215, z, '#2b67c4', 16); }
    // Sun umbrella, a small cart with a sign, a crate of glasses
    b.cyl(0.03, 0.03, 2.4, 0, 1.2, 0, '#e0e0e0', 8).add(new THREE.ConeGeometry(2.1, 0.55, 12), '#c8352a', new THREE.Matrix4().makeTranslation(0, 2.5, 0));
    b.box(1.1, 0.75, 0.6, -2.6, 0.45, -0.4, '#9b6b3e').box(1.15, 0.05, 0.65, -2.6, 0.84, -0.4, '#cfcac0').cyl(0.16, 0.16, 0.45, -2.85, 1.08, -0.4, '#e2b04a', 14).cyl(0.12, 0.12, 0.3, -2.35, 1.0, -0.4, '#3d7bc1', 12);
    for (const x of [-3.05, -2.15]) b.cyl(0.18, 0.18, 0.05, x, 0.12, -0.12, '#222', 14, Math.PI / 2);
    const m = new THREE.Mesh(b.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); m.castShadow = true; m.receiveShadow = true; this.root.add(m);
    const sign = document.createElement('canvas'); sign.width = 256; sign.height = 96; const sg = sign.getContext('2d')!; sg.fillStyle = '#fff4d8'; sg.fillRect(0, 0, 256, 96); sg.fillStyle = '#b5281e'; sg.font = `bold 52px ${FONT}`; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillText('TRÀ ĐÁ', 128, 50);
    const st = new THREE.CanvasTexture(sign); st.colorSpace = THREE.SRGBColorSpace; for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.38), new THREE.MeshStandardMaterial({ map: st, roughness: 0.6 })); p.position.set(-2.6, 0.5, -0.4 + s * 0.31); p.rotation.y = s > 0 ? 0 : Math.PI; this.root.add(p); }
    // The six regulars: men only (seeds picked so the body is male), each with their own look
    const gold = new THREE.MeshStandardMaterial({ color: '#d4a63a', metalness: 0.9, roughness: 0.28 }), dark = new THREE.MeshStandardMaterial({ color: '#050506', metalness: 0, roughness: 0.55 });
    let seed = 5100;
    REGULARS.forEach((r, i) => {
      let h = new Human(seed++); while (h.fem) { h.dispose(); h = new Human(seed++); } r.seed = seed - 1;
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6; h.root.position.set(Math.sin(a) * (R + 0.08), 0, Math.cos(a) * (R + 0.08)); h.root.rotation.y = a; h.pose = 'sit'; h.gesture = 'none';
      const put = (bone: Bone, o: THREE.Object3D): void => h.attach(bone, o), L = r.look;
      if (L.bald) { const sk = new THREE.Mesh(new THREE.SphereGeometry(0.112, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), new THREE.MeshStandardMaterial({ color: h.skin, roughness: 0.55 })); sk.position.y = 0.105; put('head', sk); }
      if (L.hat) { const cap = new THREE.Group(), cm = new THREE.MeshStandardMaterial({ color: L.hat, roughness: 0.8 }); const dome = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), cm); const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 16, 1, false, -Math.PI / 2, Math.PI), cm); brim.scale.set(1, 1, 1.25); brim.position.set(0, 0, -0.1); cap.add(dome, brim); cap.position.y = 0.14; put('head', cap); }
      if (L.glasses) { const gl = new THREE.Group(); for (const x of [-0.04, 0.04]) { const lens = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.036, 0.008), dark); lens.position.set(x, 0, 0); gl.add(lens); } const br = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, 0.006), dark); br.position.set(0, 0.016, 0); gl.add(br); for (const x of [-0.1, 0.1]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.12), dark); arm.position.set(x, 0.012, 0.06); gl.add(arm); } gl.position.set(0, 0.115, -0.095); put('head', gl); }
      if (L.chain) { const ch = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.008, 6, 28), gold); ch.rotation.x = Math.PI / 2 - 0.55; ch.scale.set(1, 1.2, 1); ch.position.set(0, 0.19, -0.035); put('chest', ch); }
      if (L.pendant) { const pd = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 14), gold); pd.rotation.x = Math.PI / 2; pd.position.set(0, 0.12, -0.13); put('chest', pd); }
      this.men.push(h); this.root.add(h.root);
      // His glass of iced tea stands on the table where his right hand lands when he reaches for it
      h.gesture = 'drink'; h.drink = REACH; for (let k = 0; k < 12; k++) h.update(0.5);
      const spot = h.palm(new THREE.Vector3()); spot.x = Math.max(-0.58, Math.min(0.58, spot.x)); spot.z = Math.max(-0.58, Math.min(0.58, spot.z)); if (Math.hypot(spot.x, spot.z) < 0.34) spot.multiplyScalar(0.34 / Math.max(0.01, Math.hypot(spot.x, spot.z))); spot.y = TOP + CUP_H / 2;
      h.gesture = 'none'; h.drink = 0;
      const cup = new THREE.Group(), glass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, CUP_H, 14, 1, true), glassMat), tea = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, CUP_H * 0.78, 12), teaMat), base = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 12), glassMat);
      tea.position.y = -CUP_H * 0.1; base.position.y = -CUP_H / 2 + 0.003; for (let k = 0; k < 3; k++) { const ice = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), iceMat); ice.position.set(Math.cos(k * 2.1) * 0.012, CUP_H * 0.25, Math.sin(k * 2.1) * 0.012); ice.rotation.set(k, k * 0.7, 0); cup.add(ice); }
      cup.add(glass, tea, base); cup.position.copy(spot); cup.rotation.y = a; this.root.add(cup); this.cups.push({ cup, spot, d: -1, wait: 3 + i * 2.3 + Math.random() * 4 });
    });
  }
  /** Turn-taking: one speaker at a time with a bubble; the others listen, sip or laugh. Bubbles only when the camera is near. */
  update(dt: number, camDist: number): void {
    for (let i = 0; i < this.men.length; i++) { const h = this.men[i]!; this.sip(i, dt); h.update(dt); this.placeCup(i); }
    this.talkT -= dt; if (this.talkT > 0) return;
    if (this.talk >= 0 && !this.paused) { // end of a line: clear the bubble, let the others react once, then a short pause
      if (this.bub) { this.bub.removeFromParent(); this.bub.material.map?.dispose(); this.bub.material.dispose(); this.bub = null; }
      this.men.forEach((h, i) => { if (h.gesture === 'drink') return; if (i !== this.talk && Math.random() < 0.3) this.startSip(i); else h.gesture = i === this.talk ? 'none' : Math.random() < 0.2 ? 'clap' : 'look'; });
      this.paused = true; this.talkT = 1.2; return;
    }
    this.paused = false;
    this.talk = this.next; this.next = (this.next + 1 + Math.floor(Math.random() * 3)) % this.men.length;
    const r = REGULARS[this.talk]!, line = r.lines[this.lineIx[this.talk]!++ % r.lines.length]!, h = this.men[this.talk]!; this.cups[this.talk]!.d = -1; h.drink = 0; h.gesture = 'talk';
    this.talkT = 3.2 + line.length * 0.055;
    if (camDist < 30) { this.bub = bubble(r.name, line); this.bub.position.set(h.root.position.x, 1.5 * h.scale, h.root.position.z); this.root.add(this.bub); }
  }
  private startSip(i: number): void { const c = this.cups[i]!; if (c.d >= 0 || i === this.talk) return; c.d = 0; this.men[i]!.gesture = 'drink'; }
  /** Each man now and then reaches for his glass, drinks and puts it back (not while he is talking). */
  private sip(i: number, dt: number): void {
    const c = this.cups[i]!, h = this.men[i]!;
    if (c.d < 0) { if (i !== this.talk && (c.wait -= dt) < 0) { c.wait = 7 + Math.random() * 14; this.startSip(i); } return; }
    c.d += dt / DRINK_SECONDS; h.drink = Math.min(1, c.d); if (c.d >= 1) { c.d = -1; h.drink = 0; if (h.gesture === 'drink') h.gesture = 'none'; }
  }
  /** On the table, or in his hand between picking it up and putting it down (upright, tipped towards him while he sips). */
  private placeCup(i: number): void {
    const c = this.cups[i]!, h = this.men[i]!, d = c.d; if (d < 0) { c.cup.position.copy(c.spot); c.cup.rotation.set(0, h.root.rotation.y, 0); return; }
    const hold = Math.min(1, Math.max(0, (d - (REACH - 0.01)) / 0.03)) * Math.min(1, Math.max(0, (0.9 - d) / 0.03));
    const p = this.root.worldToLocal(h.palm(this.tmp)); c.cup.position.copy(c.spot).lerp(p, hold);
    const tip = Math.max(0, Math.min(1, (d - 0.47) / 0.06)) * Math.max(0, Math.min(1, (0.64 - d) / 0.05)); c.cup.rotation.set(0, 0, 0); c.cup.rotateY(h.root.rotation.y); c.cup.rotateX(tip * 0.9);
  }
  get speaking(): string | null { return this.talk >= 0 ? REGULARS[this.talk]!.name : null; }
  dispose(): void { for (const h of this.men) h.dispose(); this.men = []; if (this.bub) { this.bub.material.map?.dispose(); this.bub.material.dispose(); } this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const m = o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); } }); this.root.removeFromParent(); }
}

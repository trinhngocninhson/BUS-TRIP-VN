import * as THREE from 'three';
import type { AgeGroup, Gender } from '../../../Shared/persona.ts';
import { lib } from '../world/materials.ts';
import { clamp, rng } from '../world/noise.ts';
import { BONES, PARENT, type Bone, type Role } from './rig.ts';
import { bagGeometry, clothMat, dress, faceGeometry, handBag, pickLook, restOf, stance, type Look } from './wardrobe.ts';

export type { Bone, Role };
export type Pose = 'sit' | 'recline' | 'stand' | 'walk' | 'drive';
export type Gesture = 'none' | 'wave' | 'phone' | 'look' | 'talk' | 'clap' | 'photo' | 'pray' | 'pose' | 'drink' | 'watch' | 'pocket';
/** What decides a person's appearance; anything left out is picked from the seed. */
export interface HumanOpts { sex?: Gender; age?: AgeGroup; lookSeed?: number; look?: Partial<Look> }

/** A phone lying in the open right palm, screen up. Shared by everybody. */
let phoneParts: [THREE.BufferGeometry, THREE.Material, THREE.BufferGeometry, THREE.Material] | null = null;
function phoneProp(): THREE.Group {
  phoneParts ??= [new THREE.BoxGeometry(0.012, 0.155, 0.075), new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.35, metalness: 0.5 }), new THREE.PlaneGeometry(0.067, 0.142).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0d1a26', emissive: '#a9cdf0', emissiveIntensity: 0.75, roughness: 0.15 })];
  for (const p of phoneParts) if (p instanceof THREE.Material) lib.shared.add(p); else p.userData.shared = true;
  const g = new THREE.Group(), body = new THREE.Mesh(phoneParts[0], phoneParts[1]), screen = new THREE.Mesh(phoneParts[2], phoneParts[3]); body.castShadow = true; screen.position.x = -0.0065; g.add(body, screen); return g;
}
export class Human {
  readonly root = new THREE.Group(); private b = {} as Record<Bone, THREE.Bone>; private geo: THREE.BufferGeometry; private skel: THREE.Skeleton;
  pose: Pose = 'stand'; gesture: Gesture = 'none'; private phase: number; private t = 0; walkSpeed = 1.2; private stride = Math.random() * 6; steer = 0; readonly scale: number; readonly fem: boolean; /** Skin colour, for props that must match it (e.g. a shaved head). */ readonly skin: THREE.Color; /** 'drink' gesture progress 0..1: reach for the cup, lift it to the mouth, sip, put it back. */ drink = 0; /** The phone is in the hand even though the gesture is not 'phone' (on its way back to the pocket). */ holding = false; private phone: THREE.Group | null = null; /** Head turn toward the camera while posing (radians, body-relative). */ faceYaw = 0; private cur: Record<string, [number, number, number]> = {}; private hipY = 0.93; private kid = false; private old = false; private mesh: THREE.SkinnedMesh; private bag: THREE.Mesh | null = null; private hand: THREE.Mesh | null = null; private wide = false; private heel = 0; private shapes: [THREE.BufferAttribute, THREE.BufferAttribute] | null = null; private face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | null = null; private plain: number; /** Hip height when standing. */ private stand: number; /** The clothes this person wears. */ readonly look: Look;
  constructor(seed: number, role: Role = 'passenger', o: HumanOpts = {}) {
    const r = rng(seed), sex = o.sex ?? o.look?.sex ?? (role === 'passenger' && r() < 0.5 ? 'nu' : 'nam'), q = r(), age = o.age ?? o.look?.age ?? (role !== 'passenger' ? 'middle' : q < 0.55 ? 'young' : q < 0.85 ? 'middle' : 'old');
    const look = this.look = { ...pickLook(o.lookSeed ?? seed, sex, age, role), ...o.look }, R = restOf(look.sex), { geo, plain, lap } = dress(look), mat = clothMat(); lib.shared.add(mat);
    this.geo = geo; this.plain = plain; this.fem = look.sex === 'nu'; this.kid = look.age === 'child'; this.old = look.age === 'old'; this.scale = role !== 'passenger' ? 1.02 : (this.kid ? 0.66 : this.old ? 0.95 : 0.98) + r() * (this.kid ? 0.08 : 0.06); this.skin = new THREE.Color('#dcae8b').multiply(new THREE.Color(look.skin)); this.phase = (seed % 1000) / 100; const st = stance(look); this.wide = st.wide; this.heel = st.heel; if (lap) this.shapes = [geo.getAttribute('position') as THREE.BufferAttribute, lap]; this.stand = this.hipY = R.hips.y + st.lift;
    const list = BONES.map((n) => { const x = new THREE.Bone(), p = PARENT[n]; x.position.copy(R[n]); this.b[n] = x; if (p) { x.position.sub(R[p]); this.b[p].add(x); } return x; });
    const m = this.mesh = new THREE.SkinnedMesh(geo, mat); m.add(this.b.hips); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.skel = new THREE.Skeleton(list); m.updateMatrixWorld(true); m.bind(this.skel); this.root.add(m); this.root.scale.setScalar(this.scale);
    if (this.kid) this.b.head.scale.setScalar(1.24); // children have a larger head for their height
    if (look.bag) { this.bag = new THREE.Mesh(bagGeometry(look.sex, look.bag), mat); this.bag.castShadow = true; this.b.chest.add(this.bag); }
    const hb = look.hand ? handBag(look.sex, look.hand) : null; if (hb) { this.hand = new THREE.Mesh(hb.geo, mat); this.hand.position.copy(hb.grip); this.hand.castShadow = true; this.b.foreL.add(this.hand); }
  }
  /** Put a profile photo on the face (null = the mould's own face). The texture belongs to the caller. */
  setFace(tex: THREE.Texture | null): void {
    if (this.face) { this.face.material.dispose(); this.face.removeFromParent(); this.face = null; }
    this.geo.setDrawRange(0, tex ? this.plain : Infinity); if (!tex) return;
    this.face = new THREE.Mesh(faceGeometry(this.look.sex), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.62, depthWrite: false })); this.b.head.add(this.face);
  }
  /** Attach a rigid prop (hat, glasses, chain, cup) to a bone; positions are relative to that bone at rest. */
  attach(bone: Bone, obj: THREE.Object3D): void { this.b[bone].add(obj); }
  /** World position of the right palm (where a held cup sits). */
  palm(out: THREE.Vector3): THREE.Vector3 { this.root.updateMatrixWorld(true); return this.b.foreR.localToWorld(out.set(-0.012, this.fem ? -0.275 : -0.325, -0.03)); }
  /** Seat reference height so that thighs rest on the cushion. */
  update(dt: number): void {
    this.t += dt; const T = this.t + this.phase, s = Math.sin, o: Record<string, [number, number, number]> = {}, breathe = s(T * 1.5) * 0.012, sit = this.pose === 'sit' || this.pose === 'drive'; const H = this.stand, SIT = 0.44 / this.scale + 0.13; let hy = H;
    const set = (k: Bone, x: number, y = 0, z = 0): void => { o[k] = [x, y, z]; };
    set('spine', breathe); set('chest', breathe); set('neck', 0); set('head', s(T * 0.31) * 0.05, s(T * 0.23) * 0.22 + s(T * 0.071) * 0.2); set('armL', 0.05, 0, -0.08); set('armR', 0.05, 0, 0.08); set('foreL', 0.18); set('foreR', 0.18); if (this.wide && !sit) { set('armL', 0.05, 0, -0.3); set('armR', 0.05, 0, 0.3); } // hands clear of a full skirt
    for (const L of ['L', 'R'] as const) { set(`leg${L}`, 0); set(`shin${L}`, 0); set(`foot${L}`, 0); }
    if (this.shapes) { const p = this.shapes[sit || this.pose === 'recline' ? 1 : 0]; if (this.geo.getAttribute('position') !== p) this.geo.setAttribute('position', p); }
    if (this.bag) this.bag.visible = !sit && this.pose !== 'recline'; if (this.hand) { this.hand.visible = !sit && this.pose !== 'recline' && !['clap', 'photo', 'pray', 'pose'].includes(this.gesture ?? ''); }
    if (this.old) { set('chest', breathe - 0.1); set('neck', 0.12); }
    if (sit) { hy = SIT; set('hips', -0.14); set('spine', 0.06 + breathe); set('neck', 0.08); for (const L of ['L', 'R'] as const) { const q = L === 'L' ? -1 : 1; set(`leg${L}`, 1.62, 0, q * 0.07); set(`shin${L}`, -1.42); set(`foot${L}`, -0.08); set(`arm${L}`, 0.5, 0, q * 0.1); set(`fore${L}`, 1.0, q * -0.45); } }
    if (this.pose === 'recline') { hy = 0.17; set('hips', -0.72); set('spine', 0.05 + breathe); set('neck', 0.25); for (const L of ['L', 'R'] as const) { const q = L === 'L' ? -1 : 1; set(`leg${L}`, 0.72 + 1.45, 0, q * 0.05); set(`shin${L}`, -0.12 - 0.5); set(`arm${L}`, 0.2, 0, q * 0.12); set(`fore${L}`, 0.9, q * -0.7); } }
    if (this.pose === 'drive') { for (const L of ['L', 'R'] as const) { const q = L === 'L' ? -1 : 1; set(`arm${L}`, 0.88 + q * this.steer * 0.6, 0, q * 0.02); set(`fore${L}`, 0.62 - q * this.steer * 0.3, q * -0.22); } set('legR', 1.45, 0, 0.1); set('shinR', -1.1); set('head', s(T * 0.4) * 0.03, -this.steer * 0.8 + s(T * 0.17) * 0.16); }
    if (this.pose === 'walk') { const run = clamp((this.walkSpeed - 2.1) / 0.9, 0, 1), L0 = (a: number, b: number): number => a + (b - a) * run; this.stride += dt * L0(this.walkSpeed * 4.4, 8 + this.walkSpeed * 1.5); // running: longer strides, knees up, elbows bent, body forward
      const w = this.stride, k = clamp(this.walkSpeed / 1.4, 0.5, 1.4) * L0(1, 0.95); hy = H - 0.022 * k + Math.abs(s(w)) * L0(0.022, 0.05) * k; set('hips', -0.06 * run, s(w) * 0.07 * k); set('spine', 0.02 - 0.12 * run); set('chest', (this.old ? -0.12 : 0.03) - 0.05 * run, -s(w) * 0.1 * k); if (run) set('neck', 0.14 * run);
      for (const L of ['L', 'R'] as const) { const q = L === 'L' ? 1 : -1, a = s(w) * q, lift = Math.max(0, Math.cos(w) * q); set(`leg${L}`, a * L0(0.48, 0.62) * k + lift * 0.25 * run); set(`shin${L}`, -lift * L0(0.95, 1.25) * k - 0.06 - 0.12 * run); set(`foot${L}`, a > 0 ? 0.1 : -0.18 * k); set(`arm${L}`, -a * L0(0.42, 0.6) * k, 0, (L === 'L' ? -1 : 1) * L0(0.07, 0.14)); set(`fore${L}`, L0(0.32 + Math.max(0, -a) * 0.35, 1.45 + a * -0.2)); } }
    if (this.pose === 'stand') { const w = s(T * 0.43); set('hips', 0, w * 0.04, w * 0.03); set('spine', breathe, 0, -w * 0.035); set('legL', 0, 0, -w * 0.03); set('legR', 0, 0, -w * 0.03); } // weight shifts from one leg to the other
    const ph = this.gesture === 'phone' || this.holding; if (ph && !this.phone) { this.phone = phoneProp(); this.phone.position.set(this.fem ? -0.03 : -0.034, this.fem ? -0.3 : -0.345, -0.012); this.b.foreR.add(this.phone); } if (this.phone) this.phone.visible = ph;
    switch (this.gesture) {
      case 'wave': set('armR', 2.55, 0, 0.35 + s(T * 7) * 0.08); set('foreR', 0.35, 0, s(T * 7) * 0.4); break;
      case 'phone': // forearm turned so the palm faces up with the phone lying in it; the thumb hand nudges now and then
        set('armR', 0.5, 0, -0.06); set('foreR', 1.32 + s(T * 0.9) * 0.03, -1.4, 0.12 + s(T * 2.3) * 0.02); set('neck', -0.3); set('head', -0.24 + s(T * 0.5) * 0.04, -0.12 + s(T * 0.37) * 0.05); break;
      case 'pocket': set('armR', -0.42, 0, 0.16); set('foreR', 0.78 + s(T * 6) * 0.05, -0.1, -0.12); set('neck', -0.14); set('head', -0.14, -0.25); break; // hand in the trouser pocket
      case 'watch': { const q = s(T * 0.75) + s(T * 0.31) * 0.5; // peers left and right at the traffic, leaning out to see past it
        set('neck', -0.05, q * 0.3); set('head', -0.02 + s(T * 0.9) * 0.05, q * 0.5); if (!sit) { set('spine', 0.02 + breathe - Math.abs(q) * 0.07, q * 0.14, -q * 0.07); set('chest', breathe, q * 0.14); } break; }
      case 'look': set('neck', 0, s(this.phase * 9) * 0.45); set('head', 0.02, s(this.phase * 9) * 0.6 + s(T * 0.4) * 0.12); break;
      case 'talk': set('head', s(T * 2.6) * 0.06, s(this.phase * 5) * 0.65); set('armR', 0.55 + s(T * 2.1) * 0.15, 0, 0.1); set('foreR', 1.35 + s(T * 2.9) * 0.28, 0.3); break;
      case 'clap': { const c = Math.abs(s(T * 8)) * 0.24; set('armL', 0.9, 0, 0.12 - c); set('armR', 0.9, 0, -0.12 + c); set('foreL', 1.0, -0.55); set('foreR', 1.0, 0.55); break; }
      case 'photo': set('armL', 1.25, 0, 0.12); set('armR', 1.25, 0, -0.12); set('foreL', 0.85, -0.35); set('foreR', 0.85, 0.35); break;
      case 'pose': { const fy = clamp(this.faceYaw, -0.9, 0.9);
        if (this.fem) { // graceful and cheerful: hand on hip, V-sign by the face, weight on one leg, head tilted, gentle sway
          const sw = s(T * 2.2) * 0.04; hy = H - 0.005; set('hips', 0, sw, 0.07); set('spine', 0.02, -sw * 0.5, -0.05); set('chest', 0.04 + breathe, 0, -0.05);
          set('armL', -0.1, 0, -0.72); set('foreL', -0.25, 0, 1.55); set('armR', 1.0, 0, 0.2); set('foreR', 2.15, -0.85, 0.1);
          set('legL', 0.02, 0, -0.03); set('legR', 0.22, 0, -0.02); set('shinR', -0.42); set('footR', 0.18); set('neck', 0.05, fy * 0.4, 0.06); set('head', 0.06 + s(T * 2.2) * 0.02, fy * 0.6, 0.2 + sw);
        } else { // folded arms, feet apart, chin slightly up
          set('armL', 0.62, 0, -0.04); set('armR', 0.7, 0, 0.04); set('foreL', 0.2, 0.25, 2.15); set('foreR', 0.3, -0.25, -2.15);
          set('legL', 0, 0, -0.17); set('legR', 0, 0, 0.17); set('footL', 0, 0, 0.17); set('footR', 0, 0, -0.17); hy = H - 0.015; set('chest', -0.03 + breathe); set('neck', 0, fy * 0.4); set('head', 0.08, fy * 0.6);
        } break; }
      case 'drink': { // seated sip: rest → reach to the table → cup to the mouth → sip → back down → rest
        const d = this.drink, sm = (a: number, b: number): number => { const x = clamp((d - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
        const reach = sm(0, 0.2) - sm(0.9, 1), up = sm(0.25, 0.45) - sm(0.65, 0.85), sip = sm(0.45, 0.52) - sm(0.6, 0.66), L = (a: number, b: number, t: number): number => a + (b - a) * t;
        // rest (arm 0.5, forearm 1.0) → reach: lean forward, arm out, palm at table height ~0.6 m ahead → cup at the lips
        const lean = reach * (1 - up), ax = L(L(0.5, 1.2, reach), 1.2, up), fx = L(L(1.0, 0.4, reach), 1.9, up), fy = L(L(-0.45, -0.05, reach), 0.4, up), az = L(L(0.1, 0.03, reach), -0.9, up);
        set('armR', ax, 0, az); set('foreR', fx, fy); set('spine', 0.06 + breathe - lean * 0.66); set('neck', 0.08 + lean * 0.25); set('head', lean * 0.15 + sip * 0.28, 0); break; }
      case 'pray': set('armL', 0.62, 0, 0.1); set('armR', 0.62, 0, -0.1); set('foreL', 1.75, -0.62); set('foreR', 1.75, 0.62); set('head', -0.28); break;
    }
    if (sit && this.shapes) for (const L of ['L', 'R'] as const) o[`leg${L}`]![2] = 0; // knees together in a skirt
    if (this.heel) for (const L of ['L', 'R'] as const) { o[`foot${L}`]![0] -= this.heel; if (sit) o[`leg${L}`]![0] += this.heel * 0.35; }
    const k = 1 - Math.exp(-dt * 9); this.hipY += (hy - this.hipY) * k; this.b.hips.position.y = this.hipY;
    for (const n of BONES) { const w = o[n] ?? [0, 0, 0], c = (this.cur[n] ??= [...w]); for (let i = 0; i < 3; i++) c[i]! += (w[i]! - c[i]!) * k; this.b[n].rotation.set(c[0], c[1], c[2]); }
    if (this.hand?.visible) this.hand.quaternion.copy(this.b.armL.quaternion).multiply(this.b.foreL.quaternion).invert();
  }
  dispose(): void { this.setFace(null); this.bag?.geometry.dispose(); this.hand?.geometry.dispose(); this.geo.dispose(); this.skel.dispose(); this.root.removeFromParent(); }
}

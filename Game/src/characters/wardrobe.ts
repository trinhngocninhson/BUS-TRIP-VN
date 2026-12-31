import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AgeGroup, Gender } from '../../../Shared/persona.ts';
import { rng } from '../world/noise.ts';
import { BONES, type Bone, type Role } from './rig.ts';

/** Two body moulds (nam, nữ) and a pile of garment layers that all share one 15-bone rig. A person is one mould with a few layers
 *  stacked on it, merged into a single mesh; skin and trousers hidden by an upper layer are left out so nothing pokes through. */
interface Part { p: Float32Array; n: Float32Array; u: Float32Array; j: Uint8Array; w: Float32Array; i: Uint16Array | Uint32Array; layer: number; slot: string; meta: Meta }
/** `only`: trim that comes with one garment (collar, buttons, sleeves, drawstring). `lift`: sole height. `pivot`: where a hand holds the bag. */
interface Meta { layer: string; slot: string; only?: string; lift?: number; /** Pitch of the foot in heeled shoes. */ heel?: number; pivot?: [number, number, number] }
interface Manifest { layers: string[]; cols: number; size: number; parts: Record<string, Meta>; hide: Record<Gender, Record<string, string>>; hats: Record<Gender, Record<string, [number, number, number]>>; height: Record<Gender, number> }
export interface Look {
  sex: Gender; age: AgeGroup; /** Layers from the skin outwards: part name → colour. */ wear: [string, string][]; hair: string | null; hairCol: string; skin: string; /** Backpack tint. */ bag: string | null; /** Handbag part name. */ hand?: string | null;
}
const parts = new Map<string, Part>(), rests = {} as Record<Gender, Record<Bone, THREE.Vector3>>; let man: Manifest | null = null, material: THREE.MeshStandardMaterial | null = null;
const layerOf = (n: string): number => Math.max(0, man!.layers.indexOf(n));

export async function loadWardrobe(glbUrl: string, sheetUrl: string): Promise<void> {
  if (man) return;
  const [g, img] = await Promise.all([new GLTFLoader().loadAsync(glbUrl), new THREE.ImageLoader().loadAsync(sheetUrl)]), m = g.scene.userData as Manifest;
  g.scene.updateMatrixWorld(true); man = m;
  for (const s of ['nam', 'nu'] as const) { rests[s] = {} as Record<Bone, THREE.Vector3>; for (const b of BONES) rests[s][b] = g.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(`${s}.${b}`))!.getWorldPosition(new THREE.Vector3()); }
  for (const [name, meta] of Object.entries(m.parts)) {
    const o = g.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)) as THREE.SkinnedMesh, a = o.geometry.attributes, N = a.position!.count;
    const rd = (k: string, c: number): Float32Array => { const x = a[k]!, r = new Float32Array(N * c); for (let i = 0; i < N; i++) for (let q = 0; q < c; q++) r[i * c + q] = x.getComponent(i, q); return r; };
    parts.set(name, { p: rd('position', 3), n: rd('normal', 3), u: rd('uv', 2), j: Uint8Array.from(rd('skinIndex', 4)), w: rd('skinWeight', 4), i: o.geometry.index!.array as Uint16Array, layer: meta.layer ? layerOf(meta.layer) : 0, slot: meta.slot, meta }); o.geometry.dispose();
  }
  material = clothMaterial(img, m);
}
/** One material for everybody: every fabric, skin and hair picture is a layer of one texture array, so a person costs one draw call. */
function clothMaterial(img: HTMLImageElement, m: Manifest): THREE.MeshStandardMaterial {
  const S = m.size, L = m.layers.length, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true })!, data = new Uint8Array(S * S * 4 * L);
  for (let k = 0; k < L; k++) { g.clearRect(0, 0, S, S); g.drawImage(img, (k % m.cols) * S, Math.floor(k / m.cols) * S, S, S, 0, 0, S, S); data.set(g.getImageData(0, 0, S, S).data, k * S * S * 4); }
  const t = new THREE.DataArrayTexture(data, S, S, L); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  const x = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, shadowSide: THREE.FrontSide });
  x.onBeforeCompile = (s) => {
    s.uniforms.uSheet = { value: t };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLayer; varying vec3 vSheet; varying float vRough;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSheet = vec3(uv, aLayer.x); vRough = aLayer.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2DArray uSheet; varying vec3 vSheet; varying float vRough;').replace('#include <map_fragment>', 'vec4 sheet = texture(uSheet, vec3(vSheet.xy, floor(vSheet.z + 0.5))); if (sheet.a < 0.38) discard; diffuseColor.rgb *= sheet.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;');
  };
  return x;
}
export const wardrobeReady = (): boolean => !!man;
export const clothMat = (): THREE.MeshStandardMaterial => material!;
export const restOf = (s: Gender): Record<Bone, THREE.Vector3> => rests[s];
export const partNames = (s: Gender): string[] => [...parts.keys()].filter((k) => k.startsWith(s + '.')).map((k) => k.slice(s.length + 1));

// ---------- choosing clothes ----------
type Wear = [string, string][];
const SHIRT = ['#f4f4f2', '#8fb0d6', '#5f7fa8', '#b9c7cf', '#d9cdb8', '#7d8f78'], TEE = ['#2b2b2f', '#f3f1ec', '#8b9098', '#5d6b57', '#7a4a45', '#40577a', '#d8c9ae'], KID = ['#e3b23c', '#c94f45', '#4f8fc4', '#5fa37d', '#f0a7b5', '#f3f1ec'], KNIT = ['#b01c26', '#e9a8b4', '#efe6d6', '#3e4f78', '#8fa98a', '#2b2b2f'];
const WASH = ['#66625f', '#c2c6c6', '#7f93ad', '#a99c8c'], NAVY = '#33446e', LIGHT = '#c3dcf2', NYLON = ['#b0b4ba', '#ded5c6', '#36363b', '#efede8', '#8f9a84'], CLOTH = ['#303036', '#4a4540', '#3a4357', '#8b8071', '#6a6d72'];
const HAIR = ['#2c2522', '#352a25', '#463127', '#5d3f2d'], GREY = ['#a9a7a4', '#d2d0cc', '#7d7a77'], SKIN = ['#fffaf5', '#f8e6d6', '#eed3bd', '#dcbca3'], WHITE = '#ffffff';
const HAIRS: Record<Gender, Record<AgeGroup, string[]>> = {
  nam: { child: ['short1', 'short2', 'undercut'], young: ['undercut', 'tousled', 'short2'], middle: ['short1', 'slick', 'short2'], old: ['slick', 'short1'] },
  nu: { child: ['bangs', 'ponytail', 'bob'], young: ['long', 'straight', 'long', 'bangs', 'ponytail'], middle: ['long', 'bun', 'blunt', 'bob'], old: ['bun', 'bob'] },
};
/** One outfit = clothes, shoes and accessories that belong together, for one gender. `ages` keeps every set suitable. */
interface Outfit { id: string; sex: Gender; ages: AgeGroup[]; wear: (pick: <T>(a: readonly T[]) => T) => Wear; hair?: string[]; dye?: string[]; bag?: string; hand?: string }
const ALL: AgeGroup[] = ['child', 'young', 'middle', 'old'], ADULT: AgeGroup[] = ['young', 'middle'], Y: AgeGroup[] = ['young'];
export const OUTFITS: Outfit[] = [
  // men
  { id: 'blazer', sex: 'nam', ages: ADULT, wear: (p) => { const c = p(['#36363c', '#36363c', '#b9a78c', '#465270']), k = c === '#36363c'; return [['p_wide', k ? '#34343a' : p(['#34343a', '#d8d0c0'])], ['inner', '#f6f5f2'], ['necklace', '#c9ccd2'], ['blazer', c], ['strap_blazer', '#17171a'], ['sh_chunk', WHITE], ['cap', k ? '#2b2b30' : '#efece4']]; }, hair: ['short2'], bag: WHITE },
  { id: 'parachute', sex: 'nam', ages: ['child', 'young'], wear: (p) => [['p_para', p(NYLON)], ['tank', p(['#ffffff', '#ffffff', '#2b2b2f'])], ['cross', WHITE], ['sh_low', WHITE], ['glasses', '#1b1b1d']], hair: ['undercut', 'short2'] },
  { id: 'bomber', sex: 'nam', ages: Y, wear: (p) => [['p_baggy', p(['#c2c6c6', '#c2c6c6', '#8b94a3'])], ['hoodie', p(['#8a8c92', '#cfcac0'])], ['bomber', p(['#3a3a42', '#3a3a42', '#4d5442'])], ['starneck', WHITE], ['wchain', WHITE], ['furhat', WHITE], ['sh_boot', WHITE]], hair: ['tousled'] },
  { id: 'puffer', sex: 'nam', ages: Y, wear: (p) => [['p_cargo', p(['#36363b', '#36363b', '#5a5e50'])], ['tank', WHITE], ['puffer', p(['#3a3a40', '#3a3a40', '#77705f'])], ['sh_hi', WHITE]], hair: ['undercut', 'tousled'], dye: ['#f2dcae', '#f2dcae', '#5d3f2d'] },
  { id: 'tee', sex: 'nam', ages: ['child', 'young', 'middle'], wear: (p) => [['p_baggy', p(WASH)], ['tee2', p(TEE)], ['sh_low', WHITE]] },
  { id: 'smart', sex: 'nam', ages: ['middle', 'old'], wear: (p) => [['p_wide', p(CLOTH)], ['shirt', p(SHIRT)], ['leather', p(['#5a4030', '#2b2624', '#8d6d4d'])]] },
  { id: 'plain', sex: 'nam', ages: ['middle', 'old'], wear: (p) => [['p_wide', p(CLOTH)], ['tee2', p(['#e9e4d8', '#8b9098', '#5d6b57', '#5b6478'])], ['sh_low', WHITE]] },
  // women
  { id: 'cardigan', sex: 'nu', ages: ADULT, wear: (p) => { const c = p(KNIT); return [['p_flare', p([NAVY, NAVY, LIGHT])], ['halter', c], ['cardi', c], ['pendant', WHITE], ['sh_chunk', WHITE]]; }, hair: ['long'], hand: 'bag_bucket' },
  { id: 'strap', sex: 'nu', ages: Y, wear: (p) => [['p_para', p(NYLON)], ['bandeau', p(['#2a2a2e', '#2a2a2e', '#f1eee8'])], ['pendant', WHITE], ['sh_sandal', WHITE]], hair: ['straight', 'bangs'], dye: ['#ead9b4', '#2c2522'] },
  { id: 'baggy', sex: 'nu', ages: ['child', 'young', 'middle'], wear: (p) => [['p_baggy', p(WASH)], ['tee2', p(TEE)], ['sh_low', WHITE]], hair: ['bangs', 'straight', 'ponytail'] },
  { id: 'peplum', sex: 'nu', ages: ['child', 'young', 'middle'], wear: (p) => [['p_flare', p([LIGHT, LIGHT, '#8fa9c9'])], ['lace', WHITE], ['peplum', WHITE], ['sh_low', WHITE]], hair: ['long', 'ponytail'] },
  { id: 'pink', sex: 'nu', ages: Y, wear: () => [['d_pink', WHITE], ['pendant', WHITE], ['earring', WHITE], ['hairflower', WHITE], ['sh_heel', WHITE]], hair: ['long'] },
  { id: 'milk', sex: 'nu', ages: Y, wear: () => [['d_milk', WHITE], ['earring', WHITE], ['sh_mj', WHITE]], hair: ['ponytail', 'long'], dye: ['#a04a30', '#352a25'] },
  { id: 'green', sex: 'nu', ages: Y, wear: () => [['d_green', WHITE], ['pendant', WHITE], ['hairflower', WHITE], ['sh_heel', '#bfe08d']], hair: ['long'], dye: ['#5d3f2d', '#463127'] },
  { id: 'tiered', sex: 'nu', ages: ['young', 'middle', 'old'], wear: (p) => [['d_tier', p(['#ffffff', '#ffffff', '#e9d3cf', '#cfdce8'])], ['earring', WHITE], ['sh_heel', WHITE]], hair: ['long', 'bun'], hand: 'bag_spark' },
  { id: 'bows', sex: 'nu', ages: ['child', 'young', 'middle'], wear: () => [['d_bow', WHITE], ['pearls', WHITE], ['earring', WHITE], ['sh_heel', WHITE]], hair: ['long', 'ponytail'] },
  { id: 'dots', sex: 'nu', ages: Y, wear: () => [['d_dot', WHITE], ['earring', WHITE], ['sh_heel', WHITE]], hair: ['bun', 'long'], hand: 'bag_mini' },
  { id: 'aodai', sex: 'nu', ages: ADULT, wear: () => AODAI_SET, hair: ['long'] },
  { id: 'aodai2', sex: 'nu', ages: ['young', 'middle', 'old'], wear: (p) => { const c = p(['#f4f1ee', '#e9a9b8', '#9fc3dd', '#b99ad0', '#7fb99a', '#8d2f4f']); return [['aoquan', p(['#f7f5f1', c])], ['aodai', c], ['pearls', WHITE], ['leather', '#e9d8c4']]; } },
  { id: 'knit', sex: 'nu', ages: ['middle', 'old'], wear: (p) => [['p_wide', p(CLOTH)], ['tee2', p(['#efe6d6', '#8b9098', '#a58a94', '#7d8f78'])], ['sh_low', WHITE]] },
];
export const AODAI_SET: Wear = [['aoquan', '#c4121c'], ['aodai', '#d3141f'], ['star', '#ffd21c'], ['leather', '#e9c9a8'], ['band', '#1f7fa8']];

/** A random outfit that suits the gender and age group. Same seed → same clothes. */
export function pickLook(seed: number, sex: Gender, age: AgeGroup, role: Role = 'passenger', force?: string): Look {
  const r = rng(seed), pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!, skin = pick(SKIN), old = age === 'old', kid = age === 'child';
  if (role !== 'passenger') return { sex: 'nam', age: 'middle', wear: [['p_wide', '#2b3340'], ['shirt', role === 'driver' ? '#e9eef2' : '#4f83bd'], ['leather', '#26211e'], ['cap', '#1c2f4d']], hair: 'short2', hairCol: '#2c2522', skin, bag: null }; // crew uniform
  const own = OUTFITS.filter((o) => o.sex === sex && (force ? o.id === force : o.ages.includes(age))), o = pick(own.length ? own : OUTFITS.filter((x) => x.sex === sex)), wear: Wear = [...o.wear(pick)], has = (n: string): boolean => wear.some(([k]) => k === n), fits = (o.hair ?? HAIRS[sex][age]).filter((h) => ALL.includes(age) && (!old || h !== 'long'));
  const hair = pick(kid || old || !fits.length ? HAIRS[sex][age] : fits), hairCol = old ? pick(GREY) : age === 'middle' && r() < 0.2 ? '#7a726c' : o.dye && !kid ? pick(o.dye) : pick(HAIR); let bag = o.bag ?? null;
  if (kid) for (let i = wear.length - 1; i >= 0; i--) { if (wear[i]![0] === 'tee2') wear[i]![1] = pick(KID); if (wear[i]![0] === 'sh_heel') wear[i]![0] = 'sh_mj'; if (wear[i]![0] === 'cross') wear.splice(i, 1); }
  if (has('tee2') && !old && r() < 0.45) { wear.push(['strap_tee', '#2a2c30']); bag = pick(['#ffffff', '#ff9a8a', '#8fb7ff', '#d9e08a']); }
  if (!has('cap') && !has('furhat') && !has('band') && !has('hairflower')) { const q = r(); if (q < (old ? 0.35 : age === 'middle' ? 0.14 : 0.03)) wear.push(['nonla', '#ffffff']); else if (q > (kid ? 0.7 : 0.86) && !old && (has('tee2') || has('tank'))) wear.push(['cap', pick(['#c23a35', '#20262f', '#f0efe9', '#2f6fae'])]); }
  if (!has('glasses') && r() < (old ? 0.5 : 0.08)) wear.push(['glasses', '#1b1b1d']);
  return { sex, age, wear, hair, hairCol, skin, bag, hand: kid ? null : o.hand ?? null };
}

// ---------- stacking the layers ----------
const ROUGH: Record<string, number> = { skin: 0.58, eyes: 0.3, hair: 0.5, shoe: 0.6, silver: 0.3, star: 0.55, dark: 0.35, band: 0.5, hat: 0.85, strap: 0.7, satin: 0.55 };
/** Accessories sized for one garment but chosen by the outfit, and trim dyed like its garment. */
const SEPARATE = new Set(['cross', 'starneck', 'wchain']), DYED = new Set(['strap1', 'hbtn']);
const bit = (b: Uint8Array, i: number): boolean => ((b[i >> 3]! >> (i & 7)) & 1) === 1;
const decode = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** Merges mould + layers. The face features come last so they can be skipped when a profile photo covers the face (`plain` = index count without them). */
export function dress(k: Look): { geo: THREE.BufferGeometry; plain: number; /** Positions for sitting, when a skirt needs them. */ lap: THREE.BufferAttribute | null } {
  const m = man!, get = (n: string): Part | undefined => parts.get(`${k.sex}.${n}`), H = m.hide[k.sex], wear = k.wear.filter(([n]) => get(n)), hide = wear.map(([n]) => H[n]).filter((x): x is string => !!x).map(decode);
  const hat = wear.map(([n]) => m.hats[k.sex][n]).find(Boolean), tops = wear.map(([n]) => get(n)!).filter((p) => p.slot === 'top'), hem = Math.max(...tops.map(hemOf)), old = k.age === 'middle' ? 'middleage' : k.age === 'old' ? 'old' : 'young';
  const list: { d: Part; col: THREE.Color; keep: (a: number, b: number, c: number) => boolean }[] = [], add = (n: string, col: string, keep: (p: Part) => (a: number, b: number, c: number) => boolean = () => () => true): void => { const d = get(n); if (d) list.push({ d, col: new THREE.Color(col), keep: keep(d) }); };
  const trim = (g: string, col: string): void => { for (const [n, d] of parts) { const id = n.slice(k.sex.length + 1); if (d.meta.only === g && n.startsWith(k.sex + '.') && !SEPARATE.has(id)) add(id, d.meta.layer === 'sw' && !DYED.has(id) ? '#ffffff' : col); } };
  const S = get('skin')!, bottoms = wear.some(([n]) => get(n)!.slot === 'bot'), waist = (i: number): boolean => { const y = S.p[i * 3 + 1]!, j = S.j[i * 4]!; return y > hem - 0.07 && y < hem + 0.08 && (j < 3 || j > 8); };
  add('skin', k.skin, () => (a, b, c) => !(bottoms && tops.length && waist(a) && waist(b) && waist(c)) && !hide.some((h) => bit(h, a) && bit(h, b) && bit(h, c)));
  for (const [n, c] of wear) add(n, c, (p) => p.slot === 'bot' && tops.length ? (a, b, q) => Math.min(p.p[a * 3 + 1]!, p.p[b * 3 + 1]!, p.p[q * 3 + 1]!) < hem + 0.07 : n === 'tank' && wear.some(([w]) => w === 'puffer') ? (a, b, q) => p.p[a * 3 + 1]! < rests[k.sex].armL.y - 0.16 || Math.max(Math.abs(p.p[a * 3]!), Math.abs(p.p[b * 3]!), Math.abs(p.p[q * 3]!)) < Math.abs(rests[k.sex].armL.x) - 0.035 : n === 'leather' ? (a, b, q) => Math.max(p.p[a * 3 + 1]!, p.p[b * 3 + 1]!, p.p[q * 3 + 1]!) < 0.125 : () => true); // shoe files include tall socks: cut them
  for (const [n, c] of wear) trim(n, c);
  if (k.hair) add('h_' + k.hair, k.hairCol, (p) => hat ? (a, b, c) => [a, b, c].some((i) => p.p[i * 3 + 1]! < hat[0] - (wear.some(([w]) => w === 'cap') ? 0.022 : 0.01) + hat[1] * (p.p[i * 3 + 2]! - hat[2])) : () => true);
  add('eyes', '#ffffff');
  const tuck = (d: Part): Float32Array => { const p = d.p.slice(); for (let i = 0; i < p.length; i += 3) { const k = Math.min(1, Math.max(0, (p[i + 1]! - hem + 0.03) / 0.03)) * 0.03; p[i] = p[i]! - d.n[i]! * k; p[i + 2] = p[i + 2]! - d.n[i + 2]! * k; } return p; }; // waistband slips under the shirt
  const neck = rests[k.sex].neck, dressed = tops.length > 0 && !wear.some(([n]) => n === 'bandeau');
  const comb = (d: Part): Float32Array => { const p = d.p.slice(); for (let i = 0; i < p.length; i += 3) { const t = Math.min(1, Math.max(0, (neck.y + 0.03 - p[i + 1]!) / 0.09)); p[i + 2]! += (p[i + 2]! > neck.z - 0.02 ? 0.034 : -0.014) * t; } return p; }; // long hair falls over the collar and back of the garment
  const scalp = k.hair ? scalpOf(S, get('h_' + k.hair)) : null, root = new THREE.Color(k.hairCol).multiplyScalar(0.8);
  let N = 0; for (const x of list) N += x.d.p.length / 3;
  const gown = wear.some(([n]) => n.startsWith('d_')), P = new Float32Array(N * 3), L = gown ? new Float32Array(N * 3) : null, Q = new Float32Array(N * 3), U = new Float32Array(N * 2), C = new Float32Array(N * 3), J = new Uint8Array(N * 4), W = new Float32Array(N * 4), A = new Float32Array(N * 2), I: number[] = [], sk = layerOf(`skin_${k.sex}`), hd = layerOf(`head_${k.sex}_${old}`); let o = 0, plain = 0;
  for (const { d, col, keep } of list) {
    const n = d.p.length / 3, isSkin = d.slot === 'skin', rough = ROUGH[d.slot] ?? (d.meta.layer === 'sw' ? 0.5 : 0.85); if (d.slot === 'eyes') plain = I.length;
    P.set(d.slot === 'bot' && tops.length ? tuck(d) : d.slot === 'hair' && dressed ? comb(d) : d.p, o * 3); L?.set(d.slot === 'full' || d.slot === 'deco' ? seatedShape(d, k.sex) : d.p, o * 3); Q.set(d.n, o * 3); J.set(d.j, o * 4); W.set(d.w, o * 4);
    for (let i = 0; i < n; i++) { let u = d.u[i * 2]!, l = d.layer; if (isSkin) { l = u > 5 ? hd : sk; if (u > 5) u -= 10; } U[(o + i) * 2] = u; U[(o + i) * 2 + 1] = d.u[i * 2 + 1]!; const c = scalp?.[i] && isSkin ? root : col; C[(o + i) * 3] = c.r; C[(o + i) * 3 + 1] = c.g; C[(o + i) * 3 + 2] = c.b; A[(o + i) * 2] = l; A[(o + i) * 2 + 1] = rough; }
    for (let i = 0; i < d.i.length; i += 3) { const a = d.i[i]!, b = d.i[i + 1]!, c = d.i[i + 2]!; if (keep(a, b, c)) I.push(a + o, b + o, c + o); }
    o += n;
  }
  const g = new THREE.BufferGeometry(), at = (n: string, a: THREE.TypedArray, s: number): void => { g.setAttribute(n, new THREE.BufferAttribute(a, s)); };
  at('position', P, 3); at('normal', Q, 3); at('uv', U, 2); at('color', C, 3); at('skinIndex', J, 4); at('skinWeight', W, 4); at('aLayer', A, 2); g.setIndex(I); return { geo: g, plain, lap: L && new THREE.BufferAttribute(L, 3) };
}
/** Seated shape of skirts: pulled in towards the legs (order of the layers kept), so that the bend at the hips drapes the cloth over the lap. */
const laps = new Map<Part, Float32Array>(), DIR = 36;
function seatedShape(d: Part, sex: Gender): Float32Array {
  const done = laps.get(d); if (done) return done; const S = parts.get(`${sex}.skin`)!, hip = rests[sex].legL.y, knee = rests[sex].shinL.y, cz = rests[sex].legL.z, bins = new Map<number, number[]>(), bin = (y: number): number => Math.floor(y / 0.03), n = S.p.length / 3;
  for (let i = 0; i < n; i++) { const y = S.p[i * 3 + 1]!, j = S.j[i * 4]!; if (y > hip + 0.2 || (j > 2 && j < 9)) continue; for (let e = -1; e < 2; e++) { const b = bin(y) + e, h = bins.get(b) ?? Array<number>(DIR).fill(0); bins.set(b, h); for (let q = 0; q < DIR; q++) { const f = q / DIR * Math.PI * 2; h[q] = Math.max(h[q]!, S.p[i * 3]! * Math.sin(f) + (S.p[i * 3 + 2]! - cz) * Math.cos(f)); } } }
  const loose = d === parts.get(`${sex}.d_tier`) ? 0.5 : 0.13, p = d.p.slice(); for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1]!, k = Math.min(1, Math.max(0, (hip + 0.12 - y) / 0.12)), h = bins.get(bin(y)); if (!k || !h) continue; const x = p[i]!, z = p[i + 2]! - cz, r = Math.hypot(x, z), f = Math.atan2(x, z); let R = 9;
    for (let q = 0; q < DIR; q++) { const c = Math.cos(f - q / DIR * Math.PI * 2); if (c > 0.05) R = Math.min(R, h[q]! / c); }
    if (r > R) { const m = (R + 0.010 + (r - R) * loose) / r, s = 1 + (Math.min(1, m) - 1) * k; p[i] = x * s; p[i + 2] = cz + z * s; }
    p[i + 1] = Math.max(y, hip) === hip ? Math.min(y, Math.max(knee + 0.05, hip - (hip - y) * 1.4)) : y; // the hem reaches the knees
  } laps.set(d, p); return p;
}
/** Skin right under the hair takes the hair colour, so no bare scalp shows between strands or under a cap. */
const scalps = new Map<Part, Uint8Array>();
function scalpOf(S: Part, h?: Part): Uint8Array | null {
  if (!h) return null; const done = scalps.get(h); if (done) return done; const n = S.p.length / 3, m = new Uint8Array(n), C = 0.016, grid = new Map<string, number[]>(), key = (x: number, y: number, z: number): string => `${x},${y},${z}`, q = (v: number): number => Math.floor(v / C);
  for (let i = 0; i < h.p.length; i += 3) { const K = key(q(h.p[i]!), q(h.p[i + 1]!), q(h.p[i + 2]!)); (grid.get(K) ?? grid.set(K, []).get(K)!).push(i); }
  let top = 0, zMin = 9, zMax = -9; for (let v = 0; v < n; v++) if (S.u[v * 2]! > 5) { const z = S.p[v * 3 + 2]!; top = Math.max(top, S.p[v * 3 + 1]!); zMin = Math.min(zMin, z); zMax = Math.max(zMax, z); } const back = zMin + (zMax - zMin) * 0.64; // never the face or the ears
  for (let v = 0; v < n; v++) { if (S.u[v * 2]! <= 5 || !(S.p[v * 3 + 2]! > back || S.p[v * 3 + 1]! > top - 0.045)) continue; const x = S.p[v * 3]!, y = S.p[v * 3 + 1]!, z = S.p[v * 3 + 2]!; for (let a = -1; a < 2 && !m[v]; a++) for (let b = -1; b < 2 && !m[v]; b++) for (let c = -1; c < 2 && !m[v]; c++) for (const i of grid.get(key(q(x) + a, q(y) + b, q(z) + c)) ?? []) if (Math.hypot(h.p[i]! - x, h.p[i + 1]! - y, h.p[i + 2]! - z) < C && S.n[v * 3 + 2]! > -0.8) { m[v] = 1; break; } }
  scalps.set(h, m); return m;
}
const hems = new Map<Part, number>();
function hemOf(p: Part): number { let h = hems.get(p); if (h === undefined) { h = 9; for (let i = 0; i < p.p.length / 3; i++) if (p.j[i * 4]! < 3 || p.j[i * 4]! > 8) h = Math.min(h, p.p[i * 3 + 1]!); hems.set(p, h); } return h; }
/** Rigid piece (backpack, handbag) with its origin at the bone or at the point where the hand holds it. */
function rigid(d: Part, tint: string, o: THREE.Vector3): THREE.BufferGeometry {
  const n = d.p.length / 3, c = new THREE.Color(tint), g = new THREE.BufferGeometry(), C = new Float32Array(n * 3), A = new Float32Array(n * 2); for (let i = 0; i < n; i++) { C.set([c.r, c.g, c.b], i * 3); A.set([d.layer, 0.6], i * 2); }
  const at = (k: string, a: Float32Array, z: number): void => { g.setAttribute(k, new THREE.BufferAttribute(a, z)); }; at('position', d.p.slice(), 3); at('normal', d.n.slice(), 3); at('uv', d.u.slice(), 2); at('color', C, 3); at('aLayer', A, 2); g.setIndex([...d.i]); return g.translate(-o.x, -o.y, -o.z);
}
export const bagGeometry = (sex: Gender, tint: string): THREE.BufferGeometry => rigid(parts.get(`${sex}.backpack`)!, tint, rests[sex].chest);
/** Handbag: geometry around the grip, and the grip's place in forearm space. */
export function handBag(sex: Gender, name: string): { geo: THREE.BufferGeometry; grip: THREE.Vector3 } | null {
  const d = parts.get(`${sex}.${name}`), q = d?.meta.pivot; if (!d || !q) return null; const p = new THREE.Vector3(-q[0], q[2], q[1]); return { geo: rigid(d, '#ffffff', p), grip: p.clone().sub(rests[sex].foreL) };
}
/** Sole height of the shoes, and whether the skirt needs the arms held a little away from the body. */
export function stance(k: Look): { lift: number; heel: number; wide: boolean } { let lift = 0, heel = 0, wide = false; for (const [n] of k.wear) { lift = Math.max(lift, parts.get(`${k.sex}.${n}`)?.meta.lift ?? 0); heel = Math.max(heel, parts.get(`${k.sex}.${n}`)?.meta.heel ?? 0); wide ||= n.startsWith('d_') && n !== 'd_tier'; } return { lift, heel, wide }; }
const faces = new Map<Gender, THREE.BufferGeometry>();
/** The curved patch over the face that carries the profile photo, in head-bone space (shared by everyone with this mould). */
export function faceGeometry(sex: Gender): THREE.BufferGeometry {
  let g = faces.get(sex); if (g) return g; const d = parts.get(`${sex}.face`)!, b = rests[sex].head, u = d.u.slice(); for (let i = 0; i < u.length; i += 2) u[i + 1] = 1 - u[i + 1]!;
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.p.slice(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.n.slice(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex([...d.i]); g.translate(-b.x, -b.y, -b.z); g.userData.shared = true; faces.set(sex, g); return g;
}
interface Box { x: number; y: number; width: number; height: number }
declare global { interface Window { FaceDetector?: new (o?: { maxDetectedFaces?: number }) => { detect(i: CanvasImageSource): Promise<{ boundingBox: Box }[]> } } }
/** Profile photo → oval face texture. When the browser can locate a face on this machine the crop is centred on it; otherwise the middle of the photo is used. The photo never leaves the computer and is not analysed further. */
export async function faceTexture(img: HTMLImageElement): Promise<THREE.CanvasTexture> {
  const iw = img.naturalWidth, ih = img.naturalHeight; let cx = iw / 2, cy = ih * 0.48, h = ih * 0.86;
  if (window.FaceDetector) try { const f = (await new window.FaceDetector({ maxDetectedFaces: 1 }).detect(img))[0]?.boundingBox; if (f && f.height > ih * 0.12) { cx = f.x + f.width / 2; cy = f.y + f.height * 0.47; h = f.height * 1.3; } } catch { /* not available on this system */ }
  const w = h * 0.735, c = document.createElement('canvas'); c.width = 188; c.height = 256; const g = c.getContext('2d')!; g.drawImage(img, cx - w / 2, cy - h / 2, w, h, 0, 0, 188, 256);
  g.globalCompositeOperation = 'destination-in'; g.setTransform(94, 0, 0, 128, 94, 128); const q = g.createRadialGradient(0, 0, 0.8, 0, 0, 1); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true; return t;
}

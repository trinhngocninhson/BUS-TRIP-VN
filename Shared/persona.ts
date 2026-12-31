import { normalizeText } from './text.ts';

/** Which mould and wardrobe a viewer's character uses. TikTok does not share either value, so they come from what the
 *  viewer types, what the operator picks, or (gender only) a cautious guess from the display name. Never from the photo. */
export type Gender = 'nam' | 'nu';
export type AgeGroup = 'child' | 'young' | 'middle' | 'old';
export type PersonaSource = 'chat' | 'admin' | 'name' | 'random';
export interface Persona { gender?: Gender; age?: AgeGroup }
export const GENDER_NAME: Record<Gender, string> = { nam: 'Nam', nu: 'Nữ' };
export const AGE_NAME: Record<AgeGroup, string> = { child: 'Trẻ em', young: 'Thanh niên', middle: 'Trung niên', old: 'Cao tuổi' };
export const SOURCE_NAME: Record<PersonaSource, string> = { chat: 'khách chọn', admin: 'bạn chọn', name: 'đoán theo tên', random: 'ngẫu nhiên' };

export const ageGroup = (years: number): AgeGroup => (years < 13 ? 'child' : years < 36 ? 'young' : years < 60 ? 'middle' : 'old');

const WORDS: [RegExp, Persona][] = [
  [/^BE TRAI\b/, { gender: 'nam', age: 'child' }], [/^BE GAI\b/, { gender: 'nu', age: 'child' }], [/^(CON )?TRAI\b/, { gender: 'nam' }], [/^(CON )?GAI\b/, { gender: 'nu' }], [/^NAM\b/, { gender: 'nam' }], [/^NU\b/, { gender: 'nu' }],
  [/^(TRE EM|EM BE)\b/, { age: 'child' }], [/^THANH NIEN\b/, { age: 'young' }], [/^TRUNG NIEN\b/, { age: 'middle' }], [/^(CAO TUOI|LON TUOI|NGUOI GIA)\b/, { age: 'old' }], [/^(GIOI TINH|MINH|TOI|LA)\b/, {}],
];
/** Reads "nam", "nữ 25", "nữ 60 tuổi", "bé trai", … Returns null unless the whole text is about gender/age, so ordinary chat is never misread.
 *  `afterCommand`: the text followed "LÊN XE", where a bare number is an age. */
export function parsePersona(raw: string, afterCommand = false): Persona | null {
  if (/(^|[^\p{L}])năm(?!\p{L})/iu.test(raw.normalize('NFC'))) return null; // "năm" (year, five) is not "nam"
  let n = normalizeText(raw); const out: Persona = {}; let named = false;
  while (n) {
    const a = /^(\d{1,2})( TUOI)?\b/.exec(n);
    if (a) { const y = Number(a[1]); if (y < 3 || out.age) return null; out.age = ageGroup(y); named ||= !!a[2]; n = n.slice(a[0].length).trim(); continue; }
    const w = WORDS.find(([re]) => re.test(n)); if (!w) return null;
    if ((w[1].gender && out.gender) || (w[1].age && out.age)) return null;
    Object.assign(out, w[1]); named ||= !!(w[1].gender ?? w[1].age); n = n.replace(w[0], '').trim();
  }
  return (out.gender || out.age) && (named || afterCommand) ? out : null;
}

const set = (s: string): Set<string> => new Set(s.split(' '));
/** Given names that are overwhelmingly used for one gender. Ambiguous ones (Anh, An, Minh, Thanh, Hà, Khánh, Bảo, …) are left out on purpose. */
const FEMALE = set('linh trang hương hoa thảo yến nhung hằng loan nga hạnh thủy thuỷ thúy thuý huyền dung hiền ngân nhi my mai lan đào cúc liên nguyệt oanh phượng quyên quỳnh trinh trâm vy diễm diệu hồng thơm thu tuyết vân xuyến thương duyên chi nhàn lụa');
const MALE = set('hùng dũng tuấn cường long huy kiên thắng mạnh đức trung hiếu nghĩa quân sơn tùng tú việt khoa kiệt phúc thịnh tiến toàn trường vinh vũ hoàng hưng khang đạt duy đông hải lâm luân phong quang quốc tài thành thiện trọng trí tâm bình công chiến');
const HON: Record<string, Persona> = { anh: { gender: 'nam' }, chị: { gender: 'nu' }, ông: { gender: 'nam', age: 'old' }, bà: { gender: 'nu', age: 'old' }, chú: { gender: 'nam', age: 'middle' }, cô: { gender: 'nu', age: 'middle' }, dì: { gender: 'nu', age: 'middle' } };
/** Best guess from a display name; empty when the name does not say. */
export function guessPersona(name: string): Persona {
  const w = name.normalize('NFC').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  if (w.length < 2) return w[0] && FEMALE.has(w[0]) ? { gender: 'nu' } : {};
  const h = HON[w[0]!]; if (h) return { ...h };
  if (w.slice(1).includes('thị')) return { gender: 'nu' };
  if (w.length > 2 && w.slice(1, -1).includes('văn')) return { gender: 'nam' };
  const g = w.at(-1)!; return FEMALE.has(g) ? { gender: 'nu' } : MALE.has(g) ? { gender: 'nam' } : {};
}
/** Final choice for one viewer: own words or the operator first, then the name, then a stable random pick. */
export function resolvePersona(name: string, seed: number, gender: Gender | null, age: AgeGroup | null, src: 'chat' | 'admin' | null): { gender: Gender; age: AgeGroup; personaSource: PersonaSource } {
  const g = guessPersona(name), r = (Math.imul(seed ^ 0x9e37, 0x85ebca6b) >>> 8) % 100;
  return { gender: gender ?? g.gender ?? (seed % 2 ? 'nam' : 'nu'), age: age ?? g.age ?? (r < 62 ? 'young' : r < 90 ? 'middle' : 'old'), personaSource: gender || age ? src ?? 'chat' : g.gender ? 'name' : 'random' };
}

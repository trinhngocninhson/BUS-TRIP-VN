import { clamp, fbm, lerp, noise, smooth } from './noise.ts';
import type { Waypoint } from '../characters/passengers.ts';
/** Plans of the visit sites: where one can walk, how high it is, and the land around it. No graphics here, so that tests can walk them.
 *  Every site has the same car park (z 46…68, y 0) and visitors head towards −Z. Distances are condensed for the game, not surveyed. */
export type Mat = 'asphalt' | 'brick' | 'slate' | 'soil' | 'wood' | 'sand' | 'grass' | 'tile';
type P3 = [x: number, z: number, y: number];
export type Zone = { mat: Mat; /** width of the bank down to the natural land */ blend?: number } & (
  | { kind: 'pad'; x0: number; x1: number; z0: number; z1: number; y: number; /** height at z0 when it slopes */ y0?: number }
  | { kind: 'rib'; pts: P3[]; w: number; /** stands clear of the land (bridge) */ bridge?: 'stone' | 'wood' | 'gold' | 'roofed' });
export interface Info { id: string; x: number; z: number; label: string; text: string }
export type SiteId = 'trang_an' | 'ba_na' | 'hoi_an' | 'ban_gioc' | 'sa_vi';
export interface Plan { id: SiteId; zones: Zone[]; /** circles nobody can walk through */ solids: { x: number; z: number; r: number }[]; water: number | null; natural: (x: number, z: number) => number; waypoints: Waypoint[]; photo: [number, number]; infos: Info[]; area: { x0: number; x1: number; z0: number; z1: number } }
const LOT: Zone = { kind: 'pad', x0: -20, x1: 20, z0: 46, z1: 68, y: 0, mat: 'asphalt' };
const hills = (x: number, z: number, s = 1): number => (fbm(x / 60 + 9, z / 60, 4) - 0.35) * 30 * s;
const ring = (x: number, z: number, cx: number, cz: number, a: number, b: number): number => smooth(a, b, Math.hypot(x - cx, z - cz));
const wp = (x: number, z: number, next: number[], spot?: Waypoint['spot']): Waypoint => (spot ? { x, z, next, spot } : { x, z, next });
const line = (x0: number, z0: number, x1: number, z1: number, r: number): { x: number; z: number; r: number }[] => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (r * 1.1)); return Array.from({ length: n + 1 }, (_, i) => ({ x: lerp(x0, x1, i / n), z: lerp(z0, z1, i / n), r })); };
export const SITES: Record<SiteId, Plan> = {
  trang_an: {
    id: 'trang_an', water: -1.3, photo: [0, 16], area: { x0: -48, x1: 30, z0: -106, z1: 68 },
    zones: [LOT, { kind: 'rib', pts: [[0, 47, 0], [0, 29, 0]], w: 6, mat: 'brick' }, { kind: 'pad', x0: -26, x1: 26, z0: 12, z1: 30, y: 0, mat: 'slate', blend: 1.2 },
      { kind: 'rib', pts: [[14, 13, 0], [18, 2, 0.9], [17, -16, 0.9], [9, -31, 0]], w: 3.4, mat: 'slate', bridge: 'stone' }, { kind: 'pad', x0: -16, x1: 16, z0: -56, z1: -30, y: 0, mat: 'brick', blend: 4 },
      { kind: 'rib', pts: [[-15, -44, 0], [-26, -50, 0.5], [-38, -63, 0]], w: 3, mat: 'wood', bridge: 'wood' }, { kind: 'pad', x0: -46, x1: -30, z0: -76, z1: -62, y: 0, mat: 'slate', blend: 4 },
      { kind: 'rib', pts: [[-34, -75.5, 0], [-34, -92.2, 9]], w: 3.2, mat: 'slate', blend: 7 }, { kind: 'pad', x0: -38, x1: -22, z0: -104, z1: -92, y: 9, mat: 'slate', blend: 9 }],
    solids: [...line(-4.2, -50.5, 4.2, -50.5, 1.5), ...line(-4.2, -47.5, -2.6, -47.5, 0.6), { x: -24, z: -100, r: 0.4 }, { x: -18, z: 26, r: 2.4 }, { x: -22, z: 26, r: 2.4 }],
    natural: (x, z) => lerp(-4.5, 0.1 + (noise(x / 15, z / 15) - 0.3) * 1.2, smooth(9, 17, z - Math.max(0, Math.abs(x) - 30) * 0.25)) + ring(x, z, 0, 0, 150, 260) * 14,
    waypoints: [wp(1, 53, [1]), wp(0, 38, [0, 2]), wp(0, 25, [1, 3, 4], 'look'), wp(-12, 15, [2, 4], 'photo'), wp(13, 15, [2, 3, 5], 'photo'), wp(17, -8, [4, 6], 'look'), wp(7, -35, [5, 7, 8]), wp(0, -41, [6, 8], 'pray'), wp(-12, -44, [6, 7, 9], 'photo'), wp(-26, -50, [8, 10], 'look'), wp(-38, -68, [9, 11], 'photo'), wp(-34, -84, [10, 12]), wp(-30, -97, [11], 'photo')],
    infos: [{ id: 'ta_intro', x: 4, z: 33, label: 'KHU DU LỊCH TRÀNG AN', text: 'Quần thể danh thắng Tràng An (Ninh Bình) được UNESCO ghi danh ngày 25/6/2014, là di sản thế giới hỗn hợp đầu tiên của Việt Nam, cả về văn hoá và thiên nhiên.' }, { id: 'ta_ben', x: -7, z: 20, label: 'BẾN THUYỀN', text: 'Khách tham quan Tràng An bằng thuyền chèo tay, đi theo các tuyến xuyên qua nhiều hang động và ghé các đền giữa núi.' }, { id: 'ta_den', x: 7, z: -44, label: 'ĐỀN GIỮA NƯỚC', text: 'Các tuyến thuyền ghé những điểm tâm linh như đền Trình, đền Trần, phủ Khống, hành cung Vũ Lâm. Ngôi đền trong game là phỏng dựng chung, không phải bản sao một đền cụ thể.' }, { id: 'ta_vl', x: -33, z: -66, label: 'HÀNH CUNG VŨ LÂM', text: 'Hành cung Vũ Lâm là căn cứ thời Trần, gắn với việc các vua Trần xuất gia tu hành, nay thuộc vùng lõi Tràng An.' }],
  },
  ba_na: {
    id: 'ba_na', water: null, photo: [-20, -69.5], area: { x0: -117, x1: 38, z0: -84, z1: 68 },
    zones: [LOT, { kind: 'rib', pts: [[0, 47, 0], [0, 33, 0]], w: 8, mat: 'slate' }, { kind: 'pad', x0: -24, x1: 24, z0: 6, z1: 34, y: 0, mat: 'slate' }, { kind: 'rib', pts: [[14, 7, 0], [14, -5, 0], [18, -17, 2]], w: 5, mat: 'slate' }, { kind: 'pad', x0: 8, x1: 36, z0: -42, z1: -16, y: 2, mat: 'brick', blend: 6 },
      { kind: 'rib', pts: [[22, -41, 2], [14, -52, 2], [2, -61, 2], [-12, -67, 2], [-28, -70, 2], [-44, -69.5, 2], [-60, -65, 2], [-78, -58, 2]], w: 5.2, mat: 'wood', bridge: 'gold' }, { kind: 'pad', x0: -105, x1: -77, z0: -81, z1: -35, y: 2, mat: 'tile', blend: 9 }, { kind: 'rib', pts: [[-105, -58, 2], [-110, -58, 3.6]], w: 9, mat: 'slate', blend: 3 }],
    solids: [{ x: 0, z: 20, r: 4.3 }, ...[[14, -24], [30, -24], [14, -34], [30, -34]].flatMap(([x, z]) => line(x! - 3, z!, x! + 3, z!, 1.9)), ...line(-114.8, -63, -114.8, -53, 0.8), ...[-62.4, -53.6].flatMap((z) => line(-115, z, -110.6, z, 1)), ...[-77, -39].flatMap((z) => [-100.5, -92, -83.5].map((x) => ({ x, z, r: 1.3 })))],
    natural: (x, z) => { const dx = Math.max(0, Math.abs(x) - 46), dz = Math.max(0, -42 - z, z - 84), d = Math.hypot(dx, dz), b = Math.max(0, Math.hypot(x + 120, z + 58) - 40); return Math.max(-smooth(2, 62, d) * 52 + hills(x, z, 0.35 * smooth(6, 40, d)), 1 - b * 0.9) + smooth(190, 320, Math.hypot(x, z)) * (20 + 50 * fbm(x / 110, z / 110, 4)); },
    waypoints: [wp(1, 53, [1]), wp(0, 38, [0, 2]), wp(0, 29, [1, 3, 4], 'photo'), wp(-14, 16, [2, 4], 'look'), wp(13, 11, [2, 3, 5], 'photo'), wp(14, -4, [4, 6]), wp(22, -19, [5, 7]), wp(22, -29, [6, 8], 'photo'), wp(21, -40, [7, 9]), wp(2, -61, [8, 10], 'photo'), wp(-28, -70, [9, 11], 'photo'), wp(-60, -65, [10, 12], 'look'), wp(-86, -58, [11, 13, 14, 15], 'photo'), wp(-91, -44, [12, 15], 'look'), wp(-91, -72, [12, 15], 'look'), wp(-99, -58, [12, 13, 14, 16], 'photo'), wp(-109, -58, [15], 'photo')],
    infos: [{ id: 'bn_intro', x: 6, z: 37, label: 'BÀ NÀ', text: 'Khu du lịch Bà Nà nằm trên núi phía tây Đà Nẵng. Tuyến cáp treo Suối Mơ – Bà Nà được ghi nhận dài hơn 5.000 m, chênh độ cao giữa hai ga khoảng 1.290 m.' }, { id: 'bn_lang', x: -9, z: 29, label: 'LÀNG PHÁP', text: 'Làng Pháp có quảng trường với đài phun nước ở trung tâm và các dãy nhà kiểu châu Âu. Nhà thờ và dãy nhà trong game do game tự thiết kế, không phải bản sao.' }, { id: 'bn_hoa', x: 20.5, z: -21.5, label: 'VƯỜN HOA', text: 'Vườn hoa trên núi: các luống hoa nhiều màu dẫn ra cây cầu trên mây.' }, { id: 'bn_cau', x: 26, z: -39.5, label: 'CẦU VÀNG', text: 'Cầu Vàng ở Bà Nà dài gần 150 m, ở độ cao khoảng 1.414 m, mở cửa năm 2018, nổi tiếng với đôi bàn tay khổng lồ nâng cây cầu. Cầu trong game được phỏng dựng và thu ngắn.' }, { id: 'bn_ld', x: -96, z: -50, label: 'LÂU ĐÀI', text: 'Khu làng Pháp trên đỉnh Bà Nà có các toà lâu đài đá với tháp tròn mái nhọn. Lâu đài trong game được phỏng dựng theo phong cách đó, không phải bản đo vẽ.' }],
  },
  hoi_an: {
    id: 'hoi_an', water: -1.3, photo: [8, 7], area: { x0: -78, x1: 46, z0: -64, z1: 68 },
    zones: [LOT, { kind: 'rib', pts: [[0, 47, 0], [0, 33, 0]], w: 6, mat: 'brick' }, { kind: 'pad', x0: -45, x1: 45, z0: 26, z1: 34, y: 0, mat: 'slate' }, ...[-20, 0, 20].map((x): Zone => ({ kind: 'rib', pts: [[x, 27, 0], [x, 11, 0]], w: 4, mat: 'slate' })), { kind: 'pad', x0: -45, x1: 45, z0: 4, z1: 12.5, y: 0, mat: 'brick', blend: 1.2 },
      { kind: 'rib', pts: [[-44, 30, 0], [-49, 30, 0.9], [-57, 30, 0.9], [-62.5, 30, 0]], w: 5, mat: 'wood', bridge: 'roofed' }, { kind: 'pad', x0: -76, x1: -62, z0: 22, z1: 38, y: 0, mat: 'brick', blend: 1.5 },
      { kind: 'rib', pts: [[8, 5, 0], [8, -8, 1.3], [8, -30, 1.3], [8, -43, 0]], w: 4.4, mat: 'slate', bridge: 'stone' }, { kind: 'pad', x0: -36, x1: 40, z0: -62, z1: -42, y: 0, mat: 'brick', blend: 1.2 }],
    solids: [...[-28, -18, -8, 24, 33].map((x) => ({ x, z: -52, r: 1.9 })), { x: -70, z: 33, r: 0.6 }],
    natural: (x, z) => { const river = smooth(3.5, 1, z) * smooth(-43, -40, z), canal = smooth(6.5, 4.5, Math.abs(x + 53)) * smooth(60, 50, z) * smooth(0, 3, z); return lerp(-0.1 + (noise(x / 12, z / 12) - 0.5) * 0.15, -4, Math.max(river, canal)) + ring(x, z, 0, 0, 220, 320) * hills(x, z, 0.8); },
    waypoints: [wp(1, 53, [1]), wp(0, 40, [0, 2]), wp(0, 30, [1, 3, 4, 6]), wp(-22, 30, [2, 5, 6], 'look'), wp(24, 30, [2, 7], 'photo'), wp(-41, 30, [3, 8], 'photo'), wp(-20, 9, [3, 7, 9], 'look'), wp(16, 8, [4, 6, 9], 'photo'), wp(-66, 30, [5], 'photo'), wp(8, 6, [6, 7, 10]), wp(8, -19, [9, 11], 'photo'), wp(8, -46, [10, 12, 13]), wp(-14, -47, [11, 13], 'photo'), wp(28, -47, [11, 12], 'look')],
    infos: [{ id: 'ha_intro', x: 3.8, z: 36, label: 'PHỐ CỔ HỘI AN', text: 'Đô thị cổ Hội An được UNESCO ghi danh ngày 4/12/1999, là ví dụ được bảo tồn tốt về một thương cảng Đông Nam Á từ thế kỷ 15 đến 19.' }, { id: 'ha_cau', x: -42, z: 27.2, label: 'CHÙA CẦU', text: 'Chùa Cầu được xây từ khoảng thế kỷ 17, dài chừng 18 m, có mái che, bằng gỗ. Một đầu cầu có tượng chó, một đầu có tượng khỉ. Đợt trùng tu gần đây hoàn thành tháng 8/2024.' }, { id: 'ha_song', x: -6, z: 5.4, label: 'SÔNG HOÀI', text: 'Các dãy nhà cổ quay ra sông Hoài, dấu vết của việc buôn bán đường thuỷ. Nhà phố cổ thường có mặt tiền hẹp và chạy sâu vào trong.' }, { id: 'ha_cho', x: 14, z: -45, label: 'PHỐ ĐÈN LỒNG', text: 'Dãy sạp đèn lồng bên kia cầu. Đặt giờ trong bảng điều khiển sang Chạng vạng hoặc Đêm để xem đèn sáng.' }],
  },
  ban_gioc: {
    id: 'ban_gioc', water: -4.2, photo: [3, -24], area: { x0: -64, x1: 24, z0: -28, z1: 68 },
    zones: [LOT, { kind: 'rib', pts: [[0, 47, 0], [3, 30, -1], [0, 11, -2]], w: 4.4, mat: 'brick' }, { kind: 'pad', x0: -20, x1: 22, z0: -8, z1: 12, y: -2, mat: 'grass' }, { kind: 'rib', pts: [[4, -7, -2], [5, -18, -3.4]], w: 4, mat: 'slate' }, { kind: 'pad', x0: -16, x1: 22, z0: -27, z1: -17, y: -3.4, mat: 'soil', blend: 2 },
      { kind: 'rib', pts: [[-19.5, 2, -2], [-44.3, 2, 9]], w: 3.4, mat: 'slate', blend: 9 }, { kind: 'pad', x0: -62, x1: -44, z0: -5, z1: 15, y: 9, mat: 'slate', blend: 11 }],
    solids: [...line(-57, 7, -51, 7, 2.6), { x: 13, z: 3, r: 1.9 }, { x: -12, z: 6, r: 1.6 }],
    natural: (x, z) => { const bank = -2 + (noise(x / 14, z / 14) - 0.5) * 0.8 + ring(x, z, 0, 20, 70, 180) * 24, edge = -70 + (noise(x / 16 + 3, 1) - 0.5) * 9, up = (a: number): number => smooth(edge - a, edge - a - 2.5, z); return z < -50 ? -7.5 + up(0) * 8.5 + up(13) * 8 + up(27) * 9 + smooth(-105, -200, z) * (18 + hills(x, z)) + up(0) * fbm(x / 7, z / 7, 3) * 1.6 : lerp(-7.5, bank, Math.max(smooth(-29, -24, z), smooth(78, 120, Math.abs(x)))); },
    waypoints: [wp(1, 53, [1]), wp(2, 36, [0, 2]), wp(1, 14, [1, 3, 6]), wp(8, -4, [2, 4, 6], 'photo'), wp(5, -19, [3, 5]), wp(-8, -23, [4, 7], 'photo'), wp(-14, 0, [2, 3, 8], 'photo'), wp(16, -22, [4, 5], 'look'), wp(-32, 2, [6, 9]), wp(-47, 2, [8, 10]), wp(-54, 1, [9, 11], 'pray'), wp(-59, -3, [9, 10], 'photo')],
    infos: [{ id: 'bg_intro', x: 5.6, z: 33, label: 'THÁC BẢN GIỐC', text: 'Thác Bản Giốc nằm trên sông Quây Sơn, xã Đàm Thuỷ, Cao Bằng, trên đường biên giới Việt – Trung. Đây là thác tự nhiên lớn nhất Việt Nam.' }, { id: 'bg_tang', x: 12, z: -6, label: 'BA TẦNG THÁC', text: 'Thác gồm thác chính và thác phụ, nước đổ qua ba tầng đá, rộng khoảng 300 m. Chiều cao mỗi nguồn ghi một khác. Cảnh trong game được thu nhỏ.' }, { id: 'bg_be', x: -3, z: -19, label: 'BẾN BÈ', text: 'Bè đưa khách ra gần chân thác để ngắm và chụp ảnh. Khu vực sát biên giới: luôn đi theo hướng dẫn tại chỗ.' }, { id: 'bg_chua', x: -48, z: 12, label: 'CHÙA TRÊN NÚI', text: 'Chùa Phật tích Trúc Lâm Bản Giốc nằm gần thác, từ sân chùa nhìn được toàn cảnh. Ngôi chùa trong game là phỏng dựng.' }],
  },
  sa_vi: {
    id: 'sa_vi', water: -2.3, photo: [0, 26], area: { x0: -70, x1: 128, z0: -84, z1: 68 },
    zones: [LOT, { kind: 'rib', pts: [[0, 47, 0], [0, 35, 0]], w: 8, mat: 'brick' }, { kind: 'pad', x0: -24, x1: 24, z0: 4, z1: 36, y: 0, mat: 'slate' }, { kind: 'rib', pts: [[0, 5, 0], [0, -8, -0.6], [0, -21, -1]], w: 5, mat: 'wood' }, { kind: 'pad', x0: -68, x1: 72, z0: -50, z1: -20, y: -1, y0: -2.1, mat: 'sand', blend: 14 },
      { kind: 'rib', pts: [[66, -38, -1.66], [92, -50, -1.6], [110, -62, -1.6], [122, -78, -1.7]], w: 13, mat: 'sand', blend: 12 }],
    solids: [{ x: 0, z: 14, r: 4.6 }, { x: -18, z: 10, r: 2.6 }, { x: -18, z: 14, r: 2.6 }, { x: 8.5, z: 30, r: 0.4 }],
    natural: (x, z) => lerp(-7, -0.5 + (noise(x / 11, z / 11) - 0.5) * 0.9, smooth(-34, -14, z)) + smooth(90, 200, z) * 10 * fbm(x / 50, z / 50, 3),
    waypoints: [wp(1, 53, [1]), wp(0, 39, [0, 2]), wp(0, 29, [1, 3, 4], 'photo'), wp(-12, 18, [2, 5], 'look'), wp(13, 16, [2, 5], 'photo'), wp(8, 7, [3, 4, 6]), wp(0, -9, [5, 7]), wp(0, -25, [6, 8, 9], 'photo'), wp(-26, -32, [7], 'look'), wp(30, -34, [7, 10], 'photo'), wp(64, -38, [9, 11], 'look'), wp(108, -60, [10], 'photo')],
    infos: [{ id: 'sv_intro', x: 6.5, z: 38, label: 'MŨI SA VĨ', text: 'Mũi Sa Vĩ ở Trà Cổ, Móng Cái, Quảng Ninh, được coi là điểm địa đầu đông bắc trên đất liền của Việt Nam.' }, { id: 'sv_cum', x: 7.5, z: 20, label: 'QUẢNG TRƯỜNG ĐỊA ĐẦU', text: 'Cụm thông tin cổ động Sa Vĩ gồm quảng trường, cụm công trình chính và nhà dịch vụ, hoàn thành tháng 10/2013. Biểu tượng trong game là thiết kế riêng, không phải bản sao công trình thật.' }, { id: 'sv_rung', x: 4.5, z: -4, label: 'RỪNG PHI LAO', text: 'Hàng dương (phi lao) chắn gió sau bãi biển là hình ảnh quen thuộc của Sa Vĩ và Trà Cổ.' }, { id: 'sv_bien', x: 6, z: -23, label: 'BÃI BIỂN TRÀ CỔ', text: 'Khi thuỷ triều xuống, nơi đây lộ ra dải cát uốn lượn. Nhiều người đến Sa Vĩ để ngắm bình minh.' }],
  },
};
/** Signed distance to a zone (≤ 0 inside) and its height there. */
export function zoneAt(a: Zone, x: number, z: number): { d: number; y: number } {
  if (a.kind === 'pad') { const dx = Math.max(a.x0 - x, x - a.x1), dz = Math.max(a.z0 - z, z - a.z1); return { d: dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz), y: a.y0 === undefined ? a.y : lerp(a.y0, a.y, clamp((z - a.z0) / (a.z1 - a.z0), 0, 1)) }; }
  let d = Infinity, y = 0; for (let i = 1; i < a.pts.length; i++) { const [x0, z0, y0] = a.pts[i - 1]!, [x1, z1, y1] = a.pts[i]!, ux = x1 - x0, uz = z1 - z0, t = clamp(((x - x0) * ux + (z - z0) * uz) / (ux * ux + uz * uz), 0, 1), q = Math.hypot(x - x0 - ux * t, z - z0 - uz * t); if (q < d) { d = q; y = lerp(y0, y1, t); } }
  return { d: d - a.w / 2, y };
}
/** Land height: the natural shape, graded level under and beside everything that is built on it. */
export function landAt(p: Plan, x: number, z: number): { y: number; d: number } {
  let y = p.natural(x, z), d = Infinity, k = 0, w = 0, top = Infinity; for (const a of p.zones) { if (a.kind === 'rib' && a.bridge) continue; const q = zoneAt(a, x, z); d = Math.min(d, q.d); if (q.d <= 0) top = Math.min(top, q.y); const t = 1 - smooth(0, a.blend ?? 10, q.d); if (t > 0) { const u = t * t * t; k += u * q.y; w += u; } }
  if (w > 0) { let m = 0; for (const a of p.zones) if (!(a.kind === 'rib' && a.bridge)) m = Math.max(m, 1 - smooth(0, a.blend ?? 10, zoneAt(a, x, z).d)); y = lerp(y, k / w, m); }
  y = Math.min(y, top); // never above a path that lies on it
  return { y, d };
}
/** Walkable height, or null off the paths, in the water and inside solid things. */
export function walkAt(p: Plan, x: number, z: number): number | null {
  for (const s of p.solids) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + 0.25) ** 2) return null;
  let best: number | null = null; for (const a of p.zones) { const q = zoneAt(a, x, z); if (q.d > (a.kind === 'rib' && a.bridge ? -0.35 : -0.15)) continue; if (a.kind === 'pad') return q.y; best = best === null ? q.y : Math.max(best, q.y); } return best;
}

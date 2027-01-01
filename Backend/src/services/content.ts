import type { GameAction, MissionView, Settings, TripStatus } from '../../../Shared/contracts/index.ts';

export const DEFAULT_SETTINGS: Settings = {
  maxPassengers: 40, visitSeconds: 420, gatherSeconds: 30, fadeSeconds: 1.2, bubbleSeconds: 6, maxBubbles: 8, maxCommentLength: 120,
  blockedWords: ['địt', 'lồn', 'cặc', 'đụ má', 'đm', 'vcl', 'fuck'],
  keywords: { join: ['LÊN XE'], joinVip: ['LÊN XE VIP', 'XE CAO CẤP', 'VIP'], leave: ['XUỐNG XE'], checkin: ['CHECKIN', 'CHECK IN'], photo: ['CHỤP ẢNH'], vote: ['BÌNH CHỌN'], invite: ['RỦ BẠN'], mission: ['NHIỆM VỤ'] },
  weather: 'clear', timeOfDay: 8.5, wind: 0.5, trafficDensity: 0.6, laneMode: 'two_way', quality: 'AUTO', fpsLimit: 60, volume: 0.7, maxSpeedKmh: 55, stationId: 'thai_nguyen', destinationId: 'thach_long', tripSpeed: 1,
  hudProfile: 'FULL', hud: { trip: true, vehicle: true, location: true, minimap: true, passengers: true, chat: true, missions: true, events: true, vote: true, gifts: true, leaderboard: false },
  showLoadingText: true, avatarFaces: true, liveUrl: '', connectorRiskAccepted: false,
  selectors: { row: '[data-e2e="chat-message"]', name: '[data-e2e="message-owner-name"]', text: '[data-e2e="chat-message-text"], .break-words' },
  referral: { enabled: true, xp: 30, maxUses: 20, hours: 24 },
  leaderboards: { xp: true, checkins: true, missions: true, trips: true, connectors: true },
  randomEvents: { enabled: true, minGapSeconds: 45, probability: 0.35 },
  retention: { commentDays: 30, avatarDays: 30, logDays: 30 },
  levels: [{ name: 'Khách mới', xp: 0 }, { name: 'Khách quen', xp: 100 }, { name: 'Hành khách bạc', xp: 300 }, { name: 'Hành khách vàng', xp: 700 }, { name: 'Nhà thám hiểm', xp: 1500 }, { name: 'Đại sứ du lịch', xp: 3000 }],
};

export type MissionTrigger = GameAction | 'comment' | 'checkin' | 'quiz_correct' | 'vote_cast' | 'photo_join';
export interface MissionDef { id: string; type: MissionView['type']; title: string; trigger: MissionTrigger; target: number; xp: number }
export const MISSIONS: MissionDef[] = [
  { id: 'driver', type: 'conductor', title: 'Trao đổi với tài xế', trigger: 'talk_driver', target: 1, xp: 5 },
  { id: 'aisle', type: 'conductor', title: 'Đi dọc xe kiểm tra các hàng ghế', trigger: 'inspect_row', target: 5, xp: 10 },
  { id: 'greet', type: 'conductor', title: 'Chào 3 hành khách', trigger: 'greet_passenger', target: 3, xp: 10 },
  { id: 'mic', type: 'conductor', title: 'Cầm micro thông báo', trigger: 'announce', target: 1, xp: 5 },
  { id: 'door', type: 'conductor', title: 'Mở cửa khi xe đã dừng ở trạm', trigger: 'door_open_at_stop', target: 1, xp: 5 },
  { id: 'sign', type: 'conductor', title: 'Đặt biển trạm tập trung', trigger: 'place_sign', target: 1, xp: 10 },
  { id: 'info', type: 'conductor', title: 'Đọc bảng thông tin ở khu tham quan', trigger: 'read_info', target: 2, xp: 10 },
  { id: 'photo', type: 'conductor', title: 'Chụp ảnh kỷ niệm', trigger: 'photo_taken', target: 1, xp: 10 },
  { id: 'ontime', type: 'conductor', title: 'Đưa khách lên xe đúng giờ', trigger: 'board_on_time', target: 1, xp: 15 },
  { id: 'chat', type: 'passenger', title: 'Khách gửi 10 bình luận', trigger: 'comment', target: 10, xp: 10 },
  { id: 'quiz', type: 'passenger', title: '3 khách trả lời đúng câu hỏi', trigger: 'quiz_correct', target: 3, xp: 20 },
  { id: 'checkins', type: 'community', title: 'Cả đoàn đạt 5 lượt check-in', trigger: 'checkin', target: 5, xp: 20 },
  { id: 'votes', type: 'community', title: 'Cả đoàn góp 5 phiếu bình chọn', trigger: 'vote_cast', target: 5, xp: 15 },
];

export interface EventTemplate { id: string; title: string; text: string; seconds: number; status: TripStatus[]; minS?: number; maxS?: number; cooldown: number }
export const EVENT_TEMPLATES: EventTemplate[] = [
  { id: 'scenic', title: 'Cảnh đẹp bên đường', text: 'Nhìn sang bên trái: dòng sông chạy dọc thung lũng!', seconds: 20, status: ['driving'], minS: 400, maxS: 2300, cooldown: 180 },
  { id: 'weather', title: 'Thời tiết bất ngờ', text: 'Một cơn mưa rừng đang kéo qua.', seconds: 50, status: ['driving'], minS: 300, maxS: 2200, cooldown: 300 },
  { id: 'quiz', title: 'Đố vui hành trình', text: '', seconds: 45, status: ['driving', 'exploring'], cooldown: 60 },
  { id: 'lost_item', title: 'Tìm đồ thất lạc', text: 'Một hành khách để quên túi trên xe. Lơ xe hãy đi tìm!', seconds: 90, status: ['driving'], cooldown: 200 },
  { id: 'quick_photo', title: 'Chụp ảnh nhanh', text: 'Bình luận CHỤP ẢNH để có tên trong ảnh chung!', seconds: 30, status: ['driving', 'exploring'], cooldown: 120 },
  { id: 'guide', title: 'Hướng dẫn viên', text: '', seconds: 60, status: ['exploring'], cooldown: 200 },
];
// Only facts that several independent sources agree on (see Docs/Reference). Asked on trips to `at`.
export const QUIZ: { at: string; q: string; a: string[] }[] = [
  { at: 'thach_long', q: 'Chùa Thạch Long nằm gần quốc lộ số mấy?', a: ['3', 'QUOC LO 3', 'QL3'] },
  { at: 'thach_long', q: '"Thạch Long" nghĩa là gì?', a: ['RONG DA'] },
  { at: 'thach_long', q: 'Chùa Thạch Long nằm bên trong loại địa hình nào?', a: ['HANG', 'HANG DA', 'DONG'] },
  { at: 'thach_long', q: 'Ngày hội chùa Thạch Long là mùng mấy tháng Giêng?', a: ['7', 'MUNG 7'] },
  { at: 'thach_long', q: 'Chùa Thạch Long thuộc xã nào (tên mới)?', a: ['TAN KY', 'XA TAN KY'] },
  { at: 'trang_an', q: 'Khu du lịch Tràng An thuộc tỉnh nào?', a: ['NINH BINH', 'TINH NINH BINH'] },
  { at: 'trang_an', q: 'Quần thể danh thắng Tràng An được UNESCO ghi danh năm nào?', a: ['2014', 'NAM 2014'] },
  { at: 'trang_an', q: 'Khách tham quan các hang động Tràng An bằng phương tiện gì?', a: ['THUYEN', 'DO', 'THUYEN CHEO TAY', 'DI THUYEN'] },
  { at: 'ba_na', q: 'Bà Nà Hills thuộc thành phố nào?', a: ['DA NANG', 'TP DA NANG', 'THANH PHO DA NANG'] },
  { at: 'ba_na', q: 'Cầu Vàng ở Bà Nà mở cửa năm nào?', a: ['2018', 'NAM 2018'] },
  { at: 'ba_na', q: 'Khách lên đỉnh Bà Nà bằng phương tiện gì?', a: ['CAP TREO', 'CAP'] },
  { at: 'hoi_an', q: 'Phố cổ Hội An được UNESCO ghi danh năm nào?', a: ['1999', 'NAM 1999'] },
  { at: 'hoi_an', q: 'Hai đầu Chùa Cầu có tượng khỉ và tượng con gì?', a: ['CHO', 'CON CHO'] },
  { at: 'hoi_an', q: 'Dòng sông chảy bên phố cổ Hội An tên là gì?', a: ['HOAI', 'SONG HOAI', 'THU BON', 'SONG THU BON'] },
  { at: 'ban_gioc', q: 'Thác Bản Giốc thuộc tỉnh nào?', a: ['CAO BANG', 'TINH CAO BANG'] },
  { at: 'ban_gioc', q: 'Thác Bản Giốc nằm trên dòng sông nào?', a: ['QUAY SON', 'SONG QUAY SON'] },
  { at: 'ban_gioc', q: 'Thác Bản Giốc đổ qua mấy tầng?', a: ['3', 'BA', '3 TANG', 'BA TANG'] },
  { at: 'sa_vi', q: 'Mũi Sa Vĩ thuộc thành phố nào của Quảng Ninh?', a: ['MONG CAI', 'TP MONG CAI'] },
  { at: 'sa_vi', q: 'Bãi biển cạnh mũi Sa Vĩ tên là gì?', a: ['TRA CO', 'BIEN TRA CO', 'BAI BIEN TRA CO'] },
  { at: 'sa_vi', q: 'Loài cây chắn gió trồng thành hàng ở Sa Vĩ là cây gì?', a: ['PHI LAO', 'DUONG', 'CAY PHI LAO', 'CAY DUONG'] },
];
export const ACHIEVEMENTS = [
  { id: 'first_trip', name: 'Chuyến đầu tiên', description: 'Hoàn thành 1 chuyến đi' },
  { id: 'thach_long', name: 'Dấu chân Thạch Long', description: 'Check-in tại Chùa Thạch Long' },
  { id: 'trang_an', name: 'Dấu chân Tràng An', description: 'Check-in tại Khu du lịch Tràng An' },
  { id: 'ba_na', name: 'Dấu chân Bà Nà', description: 'Check-in tại Bà Nà Hills' },
  { id: 'hoi_an', name: 'Dấu chân Hội An', description: 'Check-in tại Phố cổ Hội An' },
  { id: 'ban_gioc', name: 'Dấu chân Bản Giốc', description: 'Check-in tại Thác Bản Giốc' },
  { id: 'sa_vi', name: 'Dấu chân Sa Vĩ', description: 'Check-in tại Mũi Sa Vĩ' },
  { id: 'connector', name: 'Người kết nối', description: 'Rủ thành công 1 người bạn' },
  { id: 'scholar', name: 'Nhà thông thái', description: 'Trả lời đúng một câu đố' },
];

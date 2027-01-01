export const ROUTE = {
  id: 'THACH_LONG_FIRST_TRIP', name: 'Chuyến đi vòng khép kín', length: 4200,
  stops: [{ index: 0, s: 2600, name: 'Chùa Thạch Long – Tân Kỳ, Thái Nguyên', worldId: 'thach_long' }],
  /** The road is a closed loop of `length` metres: route coordinate s and s + length are the same place. The trip starts at startS
   *  and ends one full lap later at endS = startS + length, back at the departure bus stop. `extent` is how far s runs. */
  startS: 60, endS: 4260, extent: 4700,
};
/** Departure and return terminal; the admin picks one. Station names are real places, the station scene is designed for the game. */
export const BUS_STATIONS = [
  { id: 'thai_nguyen', name: 'Bến xe Thái Nguyên', city: 'TP. Thái Nguyên', color: '#1f5fa8' },
  { id: 'my_dinh', name: 'Bến xe Mỹ Đình', city: 'Hà Nội', color: '#1d7a4a' },
  { id: 'giap_bat', name: 'Bến xe Giáp Bát', city: 'Hà Nội', color: '#b2362b' },
  { id: 'gia_lam', name: 'Bến xe Gia Lâm', city: 'Hà Nội', color: '#c27a12' },
  { id: 'nuoc_ngam', name: 'Bến xe Nước Ngầm', city: 'Hà Nội', color: '#5b3f99' },
  { id: 'mien_dong', name: 'Bến xe Miền Đông', city: 'TP. Hồ Chí Minh', color: '#0f7f8c' },
] as const;
export type StationId = (typeof BUS_STATIONS)[number]['id'];
export const stationById = (id: string): (typeof BUS_STATIONS)[number] => BUS_STATIONS.find((s) => s.id === id) ?? BUS_STATIONS[0];
export const TRIP_SPEEDS = [1, 1.5, 2, 3, 5] as const;
export const DESTINATIONS = [
  { id: 'thach_long', name: 'Chùa Thạch Long', place: 'Tân Kỳ, Thái Nguyên', available: true },
  { id: 'trang_an', name: 'Khu du lịch Tràng An', place: 'Ninh Bình', available: true },
  { id: 'ba_na', name: 'Bà Nà Hills', place: 'Đà Nẵng', available: true },
  { id: 'hoi_an', name: 'Phố cổ Hội An', place: 'Đà Nẵng', available: true },
  { id: 'ban_gioc', name: 'Thác Bản Giốc', place: 'Cao Bằng', available: true },
  { id: 'sa_vi', name: 'Mũi Sa Vĩ', place: 'Móng Cái, Quảng Ninh', available: true },
  ...['Hà Nội', 'Vịnh Hạ Long', 'Sa Pa', 'Hà Giang', 'Đèo Hải Vân', 'Huế', 'Đà Lạt', 'TP. Hồ Chí Minh', 'Phú Quốc']
    .map((name) => ({ id: name, name, place: '', available: false })),
];
/** Destinations that have a world in the game. */
export const OPEN_DESTINATIONS = DESTINATIONS.filter((d) => d.available);
export const destinationById = (id: string): (typeof DESTINATIONS)[number] => OPEN_DESTINATIONS.find((d) => d.id === id) ?? DESTINATIONS[0]!;

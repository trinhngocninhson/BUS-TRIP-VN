export const ROUTE = {
  id: 'THACH_LONG_FIRST_TRIP', name: 'Chuyến đầu tiên tới Chùa Thạch Long', length: 4200,
  stops: [{ index: 0, s: 2600, name: 'Chùa Thạch Long – Tân Kỳ, Thái Nguyên', worldId: 'thach_long' }],
  startS: 60, endS: 4080,
};
export const DESTINATIONS = [
  { id: 'thach_long', name: 'Chùa Thạch Long', available: true },
  ...['Hà Nội', 'Tràng An', 'Vịnh Hạ Long', 'Sa Pa', 'Hà Giang', 'Đèo Hải Vân', 'Huế', 'Hội An', 'Đà Lạt', 'TP. Hồ Chí Minh', 'Phú Quốc']
    .map((name) => ({ id: name, name, available: false })),
];

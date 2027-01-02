import type { TierId } from './contracts/index.ts';
// Bus-local space: forward = -Z, right (door side) = +X, ground = 0. Units: metres.
export type SeatKind = 'seat' | 'bed' | 'lounge';
export interface SeatDef { id: string; x: number; y: number; z: number; deck: 0 | 1; row: number }
export interface VehicleDefinition {
  id: string; name: string; tier: TierId; seatKind: SeatKind; length: number; width: number; height: number;
  floorY: number; upperFloorY: number | null; wheelZ: [number, number]; door: [number, number]; driver: { x: number; y: number; z: number };
  windows: { y0: number; y1: number }[]; paint: string; accent: string; interior: string; fabric: string; seats: SeatDef[]; plate: string;
}
function grid(xs: number[], z0: number, pitch: number, rows: number, y: number, deck: 0 | 1, prefix: string): SeatDef[] {
  const out: SeatDef[] = [];
  for (let r = 0; r < rows; r++) xs.forEach((x, c) => out.push({ id: `${prefix}${r + 1}${'ABCDEF'[c]}`, x, y, z: z0 + r * pitch, deck, row: r }));
  return out;
}
const FOUR = [-0.96, -0.5, 0.5, 0.96];
export const VEHICLES: VehicleDefinition[] = [
  { id: 'coach', name: 'Xe khách ghế ngồi', tier: 'free', seatKind: 'seat', length: 12, width: 2.5, height: 3.45, floorY: 1.1, upperFloorY: null,
    wheelZ: [-3.5, 3.1], door: [-5.4, -4.5], driver: { x: -0.7, y: 1.1, z: -4.75 }, windows: [{ y0: 1.95, y1: 2.85 }],
    paint: '#f1efe9', accent: '#b3201f', interior: '#c9c6bd', fabric: '#27466f', seats: grid(FOUR, -3.1, 0.88, 10, 1.1, 0, ''), plate: 'GAME-001' },
  { id: 'sleeper', name: 'Xe giường nằm', tier: 'standard', seatKind: 'bed', length: 12, width: 2.5, height: 3.75, floorY: 1.0, upperFloorY: null,
    wheelZ: [-3.5, 3.1], door: [-5.4, -4.5], driver: { x: -0.7, y: 1.0, z: -4.75 }, windows: [{ y0: 1.6, y1: 2.25 }, { y0: 2.6, y1: 3.2 }],
    paint: '#d9a21b', accent: '#7c1712', interior: '#b9ad9a', fabric: '#6d2a22',
    seats: [...grid([-0.92, 0, 0.92], -2.55, 1.45, 6, 1.3, 0, 'D'), ...grid([-0.92, 0, 0.92], -2.55, 1.45, 6, 2.25, 1, 'T')], plate: 'GAME-002' },
  { id: 'limousine', name: 'Xe limousine du lịch', tier: 'premium', seatKind: 'lounge', length: 10.4, width: 2.45, height: 3.35, floorY: 1.0, upperFloorY: null,
    wheelZ: [-2.9, 2.7], door: [-4.65, -3.75], driver: { x: -0.7, y: 1.0, z: -4.0 }, windows: [{ y0: 1.8, y1: 2.75 }],
    paint: '#15181d', accent: '#c79a3c', interior: '#8d7a62', fabric: '#6b4a2f', seats: grid([-0.88, -0.2, 0.88], -2.2, 1.12, 6, 1.0, 0, ''), plate: 'GAME-003' },
  { id: 'doubledecker', name: 'Xe du lịch hai tầng', tier: 'vip', seatKind: 'seat', length: 12, width: 2.55, height: 4.3, floorY: 0.62, upperFloorY: 2.45,
    wheelZ: [-3.5, 3.1], door: [-5.4, -4.5], driver: { x: -0.7, y: 0.62, z: -4.75 }, windows: [{ y0: 1.35, y1: 2.15 }, { y0: 3.0, y1: 3.85 }],
    paint: '#0e5a55', accent: '#e3b341', interior: '#c4bfb2', fabric: '#8d2331',
    seats: [...grid(FOUR, -3.0, 0.92, 4, 0.62, 0, 'D'), ...grid(FOUR, -4.6, 1.02, 6, 2.45, 1, 'T')], plate: 'GAME-004' },
];
export const vehicleById = (id: string): VehicleDefinition => {
  const v = VEHICLES.find((x) => x.id === id);
  if (!v) throw new Error(`Không có loại xe: ${id}`);
  return v;
};
export const TIERS: { id: TierId; name: string }[] = [
  { id: 'free', name: 'Bình dân (miễn phí)' }, { id: 'standard', name: 'Phổ thông' }, { id: 'premium', name: 'Cao cấp' }, { id: 'vip', name: 'Siêu VIP' },
];

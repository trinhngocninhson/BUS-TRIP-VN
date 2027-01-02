// Versioned contracts shared by the connector, backend, admin and game.
import type { AgeGroup, Gender, PersonaSource } from '../persona.ts';
export const CONTRACT_VERSION = 1 as const;

export type EventSource = 'MANUAL' | 'VISIBLE_UI_AUTOMATION' | 'SIMULATOR';
export type Reliability = 'HIGH' | 'MEDIUM' | 'LOW';
export type LiveEventKind = 'comment' | 'gift' | 'like' | 'share' | 'follow' | 'join' | 'live_status';

export interface LiveEvent {
  v: 1;
  id: string;
  kind: LiveEventKind;
  source: EventSource;
  reliability: Reliability;
  timestamp: number;
  roomId?: string;
  actor: { id?: string; name: string; avatarUrl?: string };
  text?: string;
  /** count is cumulative inside a streak; only `final` events are settled. */
  gift?: { giftId: string; name: string; count: number; streakId?: string; final: boolean };
}

export type ConnectorState = 'DISCONNECTED' | 'CONNECTING' | 'WAITING_FOR_CHAT' | 'RECEIVING' | 'PARSER_ERROR' | 'ERROR';
export interface ConnectorStatus { adapter: string; state: ConnectorState; detail: string; lastEventAt: number | null; received: number }

export type TierId = 'free' | 'standard' | 'premium' | 'vip';
export type TripStatus = 'boarding' | 'driving' | 'exploring' | 'gathering' | 'finished';
export type Weather = 'clear' | 'cloudy' | 'rain' | 'fog';
export type Quality = 'AUTO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';
export type HudProfile = 'CLEAN' | 'FULL' | 'PHOTO' | 'STOP' | 'VOTING';

export interface Passenger {
  id: number; userId: number; name: string; seatId: string; seed: number; level: string; xp: number;
  tier: TierId; source: EventSource; hasAvatar: boolean; checkedIn: boolean;
  /** Character mould and wardrobe group; `personaSource` says who decided. `lookSeed` picks the outfit, new for every trip. */
  gender: Gender; age: AgeGroup; personaSource: PersonaSource; lookSeed: number;
}
export interface TripCheckpoint {
  tripId: number; routeId: string; roadS: number; stopIndex: number; elapsed: number; vehicleId: string;
  seats: Record<string, number>; player: { x: number; y: number; z: number; yaw: number }; savedAt: number;
}
export interface TripView {
  id: number; name: string; routeId: string; vehicleId: string; tier: TierId; vipSeats: number; status: TripStatus;
  paused: boolean; boardingOpen: boolean; emergency: boolean; visitEndsAt: number | null; stopIndex: number;
  /** Where this trip goes (OPEN_DESTINATIONS id). */ destinationId: string; destination: string; checkpoint: TripCheckpoint | null;
}
export interface MissionView { id: string; type: 'conductor' | 'passenger' | 'community'; title: string; progress: number; target: number; status: 'active' | 'done' }
export interface GameEventView { id: number; template: string; title: string; text: string; endsAt: number; data: Record<string, unknown> }
export interface VoteView { id: number; title: string; endsAt: number; status: 'open' | 'closed' | 'confirmed'; options: { code: string; name: string; count: number; available: boolean }[] }

export interface Settings {
  maxPassengers: number; visitSeconds: number; gatherSeconds: number; fadeSeconds: number;
  bubbleSeconds: number; maxBubbles: number; maxCommentLength: number; blockedWords: string[];
  keywords: Record<CommandName, string[]>;
  weather: Weather; timeOfDay: number; wind: number; trafficDensity: number; laneMode: 'two_way' | 'one_way';
  quality: Quality; fpsLimit: 30 | 60; volume: number; maxSpeedKmh: number;
  /** Departure and return bus station (BUS_STATIONS id). */ stationId: string; /** Visit site of the next trip (OPEN_DESTINATIONS id). */ destinationId: string; /** Trip speed multiplier for driving (1, 1.5, 2, 3, 5). */ tripSpeed: number;
  hudProfile: HudProfile; hud: Record<HudPart, boolean>; showLoadingText: boolean; /** Show the viewer's profile photo as the character's face. */ avatarFaces: boolean;
  liveUrl: string; connectorRiskAccepted: boolean; selectors: { row: string; name: string; text: string };
  referral: { enabled: boolean; xp: number; maxUses: number; hours: number };
  leaderboards: Record<LeaderboardId, boolean>;
  randomEvents: { enabled: boolean; minGapSeconds: number; probability: number };
  retention: { commentDays: number; avatarDays: number; logDays: number };
  levels: { name: string; xp: number }[];
}
export type CommandName = 'join' | 'joinVip' | 'leave' | 'checkin' | 'photo' | 'vote' | 'invite' | 'mission';
export type HudPart = 'trip' | 'vehicle' | 'location' | 'minimap' | 'passengers' | 'chat' | 'missions' | 'events' | 'vote' | 'gifts' | 'leaderboard';
export type LeaderboardId = 'xp' | 'checkins' | 'missions' | 'trips' | 'connectors';

export type AppMode = 'live' | 'test';
export interface SimOptions { viewers: number; perMinute: number; gifts: boolean }
export interface SimView extends SimOptions { running: boolean; sent: number }
export interface PreflightView { running: boolean; startedAt: number; finishedAt: number | null; ok: boolean | null; checks: Record<string, boolean>; errors: string[] }
/** Engine state plus the app-level test-mode state added by the server. */
export interface Snapshot extends EngineSnapshot { mode: AppMode; sim: SimView; preflight: PreflightView | null }
export interface EngineSnapshot {
  version: string; trip: TripView; passengers: Passenger[]; waitlist: number; capacity: number; seatsFree: number;
  settings: Settings; missions: MissionView[]; event: GameEventView | null; vote: VoteView | null;
  leaderboard: { board: LeaderboardId; rows: { name: string; value: number }[] } | null;
  connector: ConnectorStatus; gameConnected: boolean; scene: string; referralConversions: number;
}

export type ServerMessage =
  | { type: 'snapshot'; data: Snapshot }
  | { type: 'chat'; name: string; text: string; userId: number | null; /** TikTok @ID when the chat row shows it. */ handle?: string | null; source: EventSource }
  | { type: 'toast'; text: string; level: 'info' | 'good' | 'warn' }
  | { type: 'gift'; name: string; gift: string; count: number; source: EventSource }
  | { type: 'command'; name: GameCommand; args?: Record<string, unknown> };
export type GameCommand = 'reload' | 'preflight' | 'start' | 'photo' | 'test_destination' | 'test_return' | 'reload_destination' | 'emergency_return' | 'benchmark' | 'gather' | 'door' | 'reset_road' | 'to_station';

export type GameAction =
  | 'talk_driver' | 'inspect_row' | 'greet_passenger' | 'announce' | 'door_open_at_stop' | 'place_sign' | 'pickup_item'
  | 'photo_taken' | 'board_on_time' | 'read_info' | 'turn_wheel';
export type ClientMessage =
  | { type: 'action'; action: GameAction; key?: string }
  | { type: 'scene'; state: string; log?: string }
  | { type: 'telemetry'; s: number; speed: number; fps: number; quality: string }
  | { type: 'status'; status: TripStatus }
  | { type: 'checkpoint'; data: TripCheckpoint }
  /** The conductor ended a check-in muster: these passengers stood in line. */
  | { type: 'checkin_group'; userIds: number[] };

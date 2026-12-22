import { NetPlayerState, PublicRoomSummary, VehicleKind } from '../shared/multiplayerTypes';

export type CityId = 'basantpur';

export type TimeOfDayMode = 'golden' | 'blue' | 'night';

export type CameraDistancePreset = 'close' | 'standard' | 'wide';

export type ShoulderSide = 'right' | 'left';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface CityStation {
  id: string;
  x: number;
  z?: number;
  label: string;
  native?: string;
}

export interface CityMeta {
  id: CityId;
  name: string;
  country: string;
  fullTitle: string;
  script: string;
  lang: string;
  accent: string;
  line: string;
  modulePath: string;
  exportKey?: string;
  defaultSpawnZ: number;
  defaultFollowDist: number;
  defaultYaw: number;
  defaultPitch: number;
}

export interface ZoneInfo {
  native: string;
  latin: string;
}

export interface NearbyVehiclePrompt {
  id: string;
  kind: VehicleKind;
  label: string;
  hasDriver: boolean;
  isFull: boolean;
}

export interface ViewerSnapshot {
  cityId: CityId;
  cityName: string;
  fullTitle: string;
  cityScript: string;
  cityLang: string;
  cityAccent: string;
  cityLine: string;
  loading: boolean;
  loadLabel: string;
  loadProgress: number;
  error: string | null;
  stations: CityStation[];
  activeStationId: string | null;
  zone: ZoneInfo | null;
  timeOfDay: TimeOfDayMode;
  rain: boolean;
  graphicsQuality: GraphicsQuality;
  distancePreset: CameraDistancePreset;
  shoulderSide: ShoulderSide;
  autoStroll: boolean;
  muted: boolean;
  isMoving: boolean;
  guideX: number;
  guideZ: number;
  followDist: number;
  // Multiplayer state
  connectionStatus: ConnectionStatus;
  networkError: string | null;
  selfId: string;
  playerName: string;
  roomId: string;
  roomName: string;
  roomCapacity: number;
  playerCount: number;
  rooms: PublicRoomSummary[];
  players: NetPlayerState[];
  // Vehicle state
  currentVehicleId: string | null;
  currentVehicleKind: VehicleKind | null;
  currentVehicleLabel: string | null;
  isDriver: boolean;
  vehicleSpeedKmh: number;
  nearbyVehicle: NearbyVehiclePrompt | null;
}

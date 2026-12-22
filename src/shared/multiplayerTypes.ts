export type VehicleKind =
  | 'auto_rickshaw'
  | 'passenger_tempo'
  | 'cargo_three_wheeler'
  | 'hatchback'
  | 'sedan'
  | 'suv'
  | 'indian_taxi'
  | 'delivery_van'
  | 'scooter'
  | 'motorcycle';

export interface VehicleSpec {
  kind: VehicleKind;
  label: string;
  category: 'Three-Wheeler' | 'Four-Wheeler' | 'Two-Wheeler';
  maxSpeed: number;
  reverseSpeed: number;
  accel: number;
  brakeDecel: number;
  turnRate: number;
  seats: number;
  length: number;
  width: number;
  camDist: number;
  camHeight: number;
  primaryColor: number;
  secondaryColor: number;
}

export interface NetPlayerState {
  id: string;
  name: string;
  accent: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  sprinting: boolean;
  vehicleId: string | null;
  seatIndex: number;
  updatedAt: number;
}

export interface NetVehicleState {
  id: string;
  kind: VehicleKind;
  colorIndex: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  braking: boolean;
  driverId: string | null;
  passengerIds: string[];
  updatedAt: number;
}

export interface PublicRoomSummary {
  id: string;
  name: string;
  district: string;
  players: number;
  capacity: number;
}

export type ClientToServerMessage =
  | {
      type: 'join';
      roomId: string;
      sessionId: string;
      name: string;
      accent?: string;
    }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      sprinting: boolean;
    }
  | {
      type: 'vehicle:enter';
      vehicleId: string;
    }
  | {
      type: 'vehicle:exit';
    }
  | {
      type: 'vehicle:control';
      vehicleId: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      steer: number;
      braking: boolean;
    }
  | {
      type: 'vehicle:horn';
      vehicleId: string;
    }
  | {
      type: 'ping';
      t: number;
    };

export type ServerToClientMessage =
  | {
      type: 'room:init';
      roomId: string;
      roomName: string;
      capacity: number;
      selfId: string;
      players: NetPlayerState[];
      vehicles: NetVehicleState[];
      rooms: PublicRoomSummary[];
      serverTime: number;
    }
  | {
      type: 'rooms:list';
      rooms: PublicRoomSummary[];
    }
  | {
      type: 'player:joined';
      player: NetPlayerState;
      playerCount: number;
    }
  | {
      type: 'player:left';
      playerId: string;
      playerCount: number;
    }
  | {
      type: 'world:snapshot';
      players: NetPlayerState[];
      vehicles: NetVehicleState[];
      serverTime: number;
    }
  | {
      type: 'vehicle:state';
      vehicle: NetVehicleState;
      affectedPlayerIds?: string[];
    }
  | {
      type: 'vehicle:horn';
      vehicleId: string;
      kind: VehicleKind;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      t: number;
      serverTime: number;
    };

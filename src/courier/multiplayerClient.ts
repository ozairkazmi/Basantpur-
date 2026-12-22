import {
  ClientToServerMessage,
  NetPlayerState,
  NetVehicleState,
  PublicRoomSummary,
  ServerToClientMessage,
  VehicleKind,
} from '../shared/multiplayerTypes';
import { ConnectionStatus } from './types';

const ACCENT_PALETTE = ['#c64f2f', '#2d6a88', '#3e7346', '#9a5828', '#5e4382', '#b53f59'];

function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem('basantpur_session_id');
    if (existing && existing.length >= 6) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `bp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem('basantpur_session_id', created);
    return created;
  } catch {
    return `bp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getOrCreatePlayerName(): string {
  try {
    const saved = window.localStorage.getItem('basantpur_player_name');
    if (saved && saved.trim()) return saved.trim().slice(0, 18);
  } catch {
    // ignore
  }
  return `Traveller-${Math.floor(100 + Math.random() * 899)}`;
}

function getOrCreateAccent(): string {
  try {
    const saved = window.sessionStorage.getItem('basantpur_player_accent');
    if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) return saved;
    const picked = ACCENT_PALETTE[Math.floor(Math.random() * ACCENT_PALETTE.length)];
    window.sessionStorage.setItem('basantpur_player_accent', picked);
    return picked;
  } catch {
    return ACCENT_PALETTE[0];
  }
}

export interface MultiplayerCallbacks {
  onStatus: (status: ConnectionStatus, error?: string | null) => void;
  onInit: (msg: Extract<ServerToClientMessage, { type: 'room:init' }>) => void;
  onRoomsList: (rooms: PublicRoomSummary[]) => void;
  onPlayerJoined: (player: NetPlayerState, playerCount: number) => void;
  onPlayerLeft: (playerId: string, playerCount: number) => void;
  onWorldSnapshot: (players: NetPlayerState[], vehicles: NetVehicleState[]) => void;
  onVehicleState: (vehicle: NetVehicleState, affectedPlayerIds?: string[]) => void;
  onVehicleHorn: (vehicleId: string, kind: VehicleKind) => void;
  onError: (code: string, message: string) => void;
}

export class MultiplayerClient {
  readonly sessionId: string;
  private playerName: string;
  private accent: string;
  private roomId = 'basantpur-central';
  private callbacks: MultiplayerCallbacks;

  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'connecting';
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private disposed = false;

  private lastMoveSendTs = 0;
  private lastVehicleSendTs = 0;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
    this.sessionId = getOrCreateSessionId();
    this.playerName = getOrCreatePlayerName();
    this.accent = getOrCreateAccent();
  }

  getPlayerName(): string {
    return this.playerName;
  }

  getAccent(): string {
    return this.accent;
  }

  getRoomId(): string {
    return this.roomId;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  connect(roomId = this.roomId): void {
    this.roomId = roomId;
    if (this.disposed) return;
    this.clearTimers();
    this.openSocket(false);
    void this.fetchRooms();
  }

  async fetchRooms(): Promise<void> {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data?.rooms) && !this.disposed) {
        this.callbacks.onRoomsList(data.rooms);
      }
    } catch {
      // non-fatal; WebSocket delivers rooms:list too
    }
  }

  switchRoom(roomId: string): void {
    if (!roomId || roomId === this.roomId) return;
    this.roomId = roomId;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({
        type: 'join',
        roomId: this.roomId,
        sessionId: this.sessionId,
        name: this.playerName,
        accent: this.accent,
      });
    } else {
      this.connect(roomId);
    }
  }

  setPlayerName(name: string): void {
    const clean = name.replace(/[<>`"'\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
    if (!clean) return;
    this.playerName = clean;
    try {
      window.localStorage.setItem('basantpur_player_name', clean);
    } catch {
      // ignore
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({
        type: 'join',
        roomId: this.roomId,
        sessionId: this.sessionId,
        name: this.playerName,
        accent: this.accent,
      });
    }
  }

  sendPlayerMove(x: number, y: number, z: number, yaw: number, speed: number, sprinting: boolean, force = false): void {
    const now = performance.now();
    if (!force && now - this.lastMoveSendTs < 50) return;
    this.lastMoveSendTs = now;
    this.send({ type: 'player:move', x, y, z, yaw, speed, sprinting });
  }

  sendVehicleEnter(vehicleId: string): void {
    this.send({ type: 'vehicle:enter', vehicleId });
  }

  sendVehicleExit(): void {
    this.send({ type: 'vehicle:exit' });
  }

  sendVehicleControl(
    vehicleId: string,
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    steer: number,
    braking: boolean,
    force = false,
  ): void {
    const now = performance.now();
    if (!force && now - this.lastVehicleSendTs < 50) return;
    this.lastVehicleSendTs = now;
    this.send({ type: 'vehicle:control', vehicleId, x, y, z, yaw, speed, steer, braking });
  }

  sendVehicleHorn(vehicleId: string): void {
    this.send({ type: 'vehicle:horn', vehicleId });
  }

  private openSocket(isReconnect: boolean): void {
    if (this.disposed) return;
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.status = isReconnect ? 'reconnecting' : 'connecting';
    this.callbacks.onStatus(this.status, null);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    const sock = new WebSocket(wsUrl);
    this.ws = sock;

    sock.onopen = () => {
      if (this.disposed || this.ws !== sock) return;
      this.reconnectAttempt = 0;
      this.status = 'connected';
      this.callbacks.onStatus('connected', null);
      this.send({
        type: 'join',
        roomId: this.roomId,
        sessionId: this.sessionId,
        name: this.playerName,
        accent: this.accent,
      });
      this.startPingLoop();
    };

    sock.onmessage = (ev) => {
      if (this.disposed || this.ws !== sock) return;
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'room:init':
          this.roomId = msg.roomId;
          this.callbacks.onInit(msg);
          break;
        case 'rooms:list':
          this.callbacks.onRoomsList(msg.rooms);
          break;
        case 'player:joined':
          this.callbacks.onPlayerJoined(msg.player, msg.playerCount);
          break;
        case 'player:left':
          this.callbacks.onPlayerLeft(msg.playerId, msg.playerCount);
          break;
        case 'world:snapshot':
          this.callbacks.onWorldSnapshot(msg.players, msg.vehicles);
          break;
        case 'vehicle:state':
          this.callbacks.onVehicleState(msg.vehicle, msg.affectedPlayerIds);
          break;
        case 'vehicle:horn':
          this.callbacks.onVehicleHorn(msg.vehicleId, msg.kind);
          break;
        case 'error':
          this.callbacks.onError(msg.code, msg.message);
          break;
        case 'pong':
          break;
      }
    };

    sock.onclose = (ev) => {
      if (this.disposed || this.ws !== sock) return;
      this.stopPingLoop();
      if (ev.code === 4001) {
        // Replaced intentionally by newer tab/session; do not fight it in an infinite reconnect loop
        this.status = 'disconnected';
        this.callbacks.onStatus('disconnected', 'Session moved to another tab or connection.');
        return;
      }
      this.scheduleReconnect();
    };

    sock.onerror = () => {
      // onclose handles backoff reconnect cleanly
    };
  }

  private scheduleReconnect(): void {
    if (this.disposed) return;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.status = 'reconnecting';
    this.callbacks.onStatus('reconnecting', null);
    const delay = Math.min(6000, 900 * Math.pow(1.5, Math.min(5, this.reconnectAttempt)));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket(true);
    }, delay);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping', t: Date.now() });
      }
    }, 15000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers(): void {
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private send(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close(1000, 'Client closed');
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

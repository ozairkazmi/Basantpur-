import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const CIRCUMFERENCE = 2 * Math.PI * 240;
const HALF_CIRC = CIRCUMFERENCE * 0.5;

function wrapX(x: number): number {
  let v = ((x + HALF_CIRC) % CIRCUMFERENCE + CIRCUMFERENCE) % CIRCUMFERENCE - HALF_CIRC;
  if (v === -HALF_CIRC) v = HALF_CIRC;
  return v;
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Explorer';
  const cleaned = raw.replace(/[<>`"'\\]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Explorer';
  return cleaned.slice(0, 18);
}

function sanitizeSessionId(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (cleaned.length >= 6) return cleaned;
  }
  return crypto.randomUUID();
}

function sanitizeAccent(raw: unknown): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  const palette = ['#c64f2f', '#2d6a88', '#3e7346', '#9a5828', '#5e4382', '#b53f59'];
  return palette[Math.floor(Math.random() * palette.length)];
}

type VehicleKind =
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

interface NetPlayerState {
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

interface NetVehicleState {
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

interface PublicRoomSummary {
  id: string;
  name: string;
  district: string;
  players: number;
  capacity: number;
}

const VEHICLE_SPEATS_AND_MAX: Record<VehicleKind, { seats: number; maxSpeed: number }> = {
  auto_rickshaw: { seats: 3, maxSpeed: 16 },
  passenger_tempo: { seats: 6, maxSpeed: 18 },
  cargo_three_wheeler: { seats: 2, maxSpeed: 15 },
  hatchback: { seats: 4, maxSpeed: 22 },
  sedan: { seats: 4, maxSpeed: 25 },
  suv: { seats: 4, maxSpeed: 24 },
  indian_taxi: { seats: 4, maxSpeed: 22 },
  delivery_van: { seats: 2, maxSpeed: 19 },
  scooter: { seats: 2, maxSpeed: 19 },
  motorcycle: { seats: 2, maxSpeed: 25 },
};

const INITIAL_FLEET: Array<{
  id: string;
  kind: VehicleKind;
  x: number;
  z: number;
  yaw: number;
  colorIndex: number;
}> = [
  { id: 'veh-auto-1', kind: 'auto_rickshaw', x: -96, z: 12.2, yaw: Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-tempo-1', kind: 'passenger_tempo', x: -112, z: -12.0, yaw: -Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-scooter-1', kind: 'scooter', x: -88, z: 13.6, yaw: Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-taxi-1', kind: 'indian_taxi', x: -24, z: 11.4, yaw: Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-auto-2', kind: 'auto_rickshaw', x: 14, z: -11.5, yaw: -Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-tempo-2', kind: 'passenger_tempo', x: 34, z: 11.2, yaw: Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-hatch-1', kind: 'hatchback', x: -46, z: -11.4, yaw: -Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-auto-3', kind: 'auto_rickshaw', x: 242, z: 12.0, yaw: Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-tempo-3', kind: 'passenger_tempo', x: 262, z: -11.8, yaw: -Math.PI * 0.5, colorIndex: 2 },
  { id: 'veh-suv-1', kind: 'suv', x: 226, z: 11.2, yaw: Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-moto-1', kind: 'motorcycle', x: 274, z: 13.2, yaw: Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-cargo-1', kind: 'cargo_three_wheeler', x: 204, z: -11.8, yaw: -Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-auto-4', kind: 'auto_rickshaw', x: 486, z: 11.8, yaw: Math.PI * 0.5, colorIndex: 2 },
  { id: 'veh-tempo-4', kind: 'passenger_tempo', x: 514, z: 11.6, yaw: Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-van-1', kind: 'delivery_van', x: 468, z: -11.6, yaw: -Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-scooter-2', kind: 'scooter', x: 534, z: -12.6, yaw: -Math.PI * 0.5, colorIndex: 2 },
  { id: 'veh-sedan-1', kind: 'sedan', x: 740, z: 11.4, yaw: Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-auto-5', kind: 'auto_rickshaw', x: -738, z: -11.6, yaw: -Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-moto-2', kind: 'motorcycle', x: 720, z: -12.6, yaw: -Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-taxi-2', kind: 'indian_taxi', x: -492, z: 11.4, yaw: Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-sedan-2', kind: 'sedan', x: -518, z: -11.4, yaw: -Math.PI * 0.5, colorIndex: 0 },
  { id: 'veh-tempo-5', kind: 'passenger_tempo', x: -474, z: -11.8, yaw: -Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-auto-6', kind: 'auto_rickshaw', x: -242, z: 12.0, yaw: Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-hatch-2', kind: 'hatchback', x: -268, z: -11.4, yaw: -Math.PI * 0.5, colorIndex: 2 },
  { id: 'veh-cargo-2', kind: 'cargo_three_wheeler', x: -222, z: -11.8, yaw: -Math.PI * 0.5, colorIndex: 1 },
  { id: 'veh-suv-2', kind: 'suv', x: -294, z: 11.4, yaw: Math.PI * 0.5, colorIndex: 1 },
];

interface RoomState {
  id: string;
  name: string;
  district: string;
  capacity: number;
  players: Map<string, NetPlayerState>;
  vehicles: Map<string, NetVehicleState>;
  sockets: Map<string, WebSocket>;
  dirty: boolean;
}

function buildInitialVehicles(): Map<string, NetVehicleState> {
  const now = Date.now();
  const map = new Map<string, NetVehicleState>();
  for (const v of INITIAL_FLEET) {
    map.set(v.id, {
      id: v.id,
      kind: v.kind,
      colorIndex: v.colorIndex,
      x: v.x,
      y: 0,
      z: v.z,
      yaw: v.yaw,
      speed: 0,
      steer: 0,
      braking: false,
      driverId: null,
      passengerIds: [],
      updatedAt: now,
    });
  }
  return map;
}

const ROOM_DEFS = [
  { id: 'basantpur-central', name: 'Rajpath Market · Public #1', district: 'Rajpath Market', capacity: 20 },
  { id: 'basantpur-bazaar', name: 'Purana Bazaar · Public #2', district: 'Purana Bazaar', capacity: 20 },
  { id: 'basantpur-colony', name: 'Gulmohar Colony · Public #3', district: 'Gulmohar Colony', capacity: 20 },
];

const rooms = new Map<string, RoomState>();
for (const def of ROOM_DEFS) {
  rooms.set(def.id, {
    id: def.id,
    name: def.name,
    district: def.district,
    capacity: def.capacity,
    players: new Map(),
    vehicles: buildInitialVehicles(),
    sockets: new Map(),
    dirty: false,
  });
}

function getRoomSummaries(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const r of rooms.values()) {
    list.push({
      id: r.id,
      name: r.name,
      district: r.district,
      players: r.players.size,
      capacity: r.capacity,
    });
  }
  return list;
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(room: RoomState, payload: unknown, exceptPlayerId?: string): void {
  const raw = JSON.stringify(payload);
  for (const [pid, sock] of room.sockets.entries()) {
    if (exceptPlayerId && pid === exceptPlayerId) continue;
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(raw);
    }
  }
}

function broadcastRoomsList(): void {
  const msg = JSON.stringify({ type: 'rooms:list', rooms: getRoomSummaries() });
  for (const room of rooms.values()) {
    for (const sock of room.sockets.values()) {
      if (sock.readyState === WebSocket.OPEN) {
        sock.send(msg);
      }
    }
  }
}

function detachPlayerFromVehicle(room: RoomState, player: NetPlayerState): NetVehicleState | null {
  if (!player.vehicleId) return null;
  const veh = room.vehicles.get(player.vehicleId);
  player.vehicleId = null;
  player.seatIndex = -1;
  if (!veh) return null;

  let changed = false;
  if (veh.driverId === player.id) {
    veh.driverId = null;
    veh.speed = 0;
    veh.steer = 0;
    veh.braking = false;
    changed = true;
  }
  const idx = veh.passengerIds.indexOf(player.id);
  if (idx !== -1) {
    veh.passengerIds.splice(idx, 1);
    changed = true;
  }
  if (changed) {
    // Re-index remaining passengers cleanly
    veh.passengerIds.forEach((pid, pIdx) => {
      const p = room.players.get(pid);
      if (p) p.seatIndex = pIdx + 1;
    });
    veh.updatedAt = Date.now();
    room.dirty = true;
    return veh;
  }
  return null;
}

interface ClientSession {
  playerId: string | null;
  roomId: string | null;
  alive: boolean;
}

const sessionToSocket = new Map<string, { ws: WebSocket; roomId: string }>();

function leaveCurrentRoom(ws: WebSocket, meta: ClientSession): void {
  if (!meta.roomId || !meta.playerId) return;
  const room = rooms.get(meta.roomId);
  const pid = meta.playerId;
  meta.roomId = null;
  meta.playerId = null;

  if (!room) return;
  const activeSock = room.sockets.get(pid);
  if (activeSock && activeSock !== ws) {
    // A newer socket already took over this sessionId; do not tear down the replacement player!
    return;
  }

  room.sockets.delete(pid);
  const mapped = sessionToSocket.get(pid);
  if (mapped && mapped.ws === ws) {
    sessionToSocket.delete(pid);
  }

  const player = room.players.get(pid);
  if (player) {
    const affectedVeh = detachPlayerFromVehicle(room, player);
    room.players.delete(pid);
    if (affectedVeh) {
      broadcastToRoom(room, { type: 'vehicle:state', vehicle: affectedVeh });
    }
    broadcastToRoom(room, {
      type: 'player:left',
      playerId: pid,
      playerCount: room.players.size,
    });
    broadcastRoomsList();
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      city: 'BASANTPUR — INDIA',
      rooms: getRoomSummaries(),
      timestamp: Date.now(),
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  if (!IS_PROD) {
    const viteMod = await import('vite');
    const vite = await viteMod.createServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const idxPath = path.resolve(distDir, 'index.html');
      if (fs.existsSync(idxPath)) {
        res.sendFile(idxPath);
      } else {
        res.status(404).send('BASANTPUR — INDIA build artifacts not found.');
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

  wss.on('connection', (ws) => {
    const meta: ClientSession = { playerId: null, roomId: null, alive: true };

    ws.on('pong', () => {
      meta.alive = true;
    });

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString('utf8'));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        sendJson(ws, {
          type: 'pong',
          t: typeof msg.t === 'number' ? msg.t : Date.now(),
          serverTime: Date.now(),
        });
        return;
      }

      if (msg.type === 'join') {
        const targetRoomId = typeof msg.roomId === 'string' && rooms.has(msg.roomId) ? msg.roomId : 'basantpur-central';
        const targetRoom = rooms.get(targetRoomId)!;
        const sessionId = sanitizeSessionId(msg.sessionId);
        const name = sanitizeName(msg.name);
        const accent = sanitizeAccent(msg.accent);

        // Deduplicate: close any stale WebSocket holding this same sessionId
        const existing = sessionToSocket.get(sessionId);
        if (existing && existing.ws !== ws) {
          if (existing.roomId === targetRoomId) {
            // Take over socket cleanly in-place without dropping seat/position
            targetRoom.sockets.set(sessionId, ws);
            sessionToSocket.set(sessionId, { ws, roomId: targetRoomId });
            try {
              existing.ws.close(4001, 'Replaced by newer session');
            } catch {
              // ignore
            }
          } else {
            // Moving from another room: remove from previous room first
            const prevRoom = rooms.get(existing.roomId);
            if (prevRoom) {
              const oldPlayer = prevRoom.players.get(sessionId);
              prevRoom.sockets.delete(sessionId);
              if (oldPlayer) {
                const veh = detachPlayerFromVehicle(prevRoom, oldPlayer);
                prevRoom.players.delete(sessionId);
                if (veh) broadcastToRoom(prevRoom, { type: 'vehicle:state', vehicle: veh });
                broadcastToRoom(prevRoom, {
                  type: 'player:left',
                  playerId: sessionId,
                  playerCount: prevRoom.players.size,
                });
              }
            }
            try {
              existing.ws.close(4001, 'Switched room');
            } catch {
              // ignore
            }
          }
        }

        // If client is already in a different room on this socket, leave it first
        if (meta.roomId && meta.roomId !== targetRoomId) {
          leaveCurrentRoom(ws, meta);
        }

        const alreadyInTarget = targetRoom.players.has(sessionId);
        if (!alreadyInTarget && targetRoom.players.size >= targetRoom.capacity) {
          sendJson(ws, {
            type: 'error',
            code: 'ROOM_FULL',
            message: `${targetRoom.name} is currently at capacity (${targetRoom.capacity}/${targetRoom.capacity}).`,
          });
          return;
        }

        const now = Date.now();
        let player = targetRoom.players.get(sessionId);
        if (!player) {
          player = {
            id: sessionId,
            name,
            accent,
            x: -102 + (Math.random() - 0.5) * 6,
            y: 0,
            z: 15.6 + (Math.random() - 0.5) * 1.4,
            yaw: Math.PI * 0.5,
            speed: 0,
            sprinting: false,
            vehicleId: null,
            seatIndex: -1,
            updatedAt: now,
          };
          targetRoom.players.set(sessionId, player);
        } else {
          player.name = name;
          player.accent = accent;
          player.updatedAt = now;
        }

        meta.playerId = sessionId;
        meta.roomId = targetRoomId;
        targetRoom.sockets.set(sessionId, ws);
        sessionToSocket.set(sessionId, { ws, roomId: targetRoomId });

        sendJson(ws, {
          type: 'room:init',
          roomId: targetRoom.id,
          roomName: targetRoom.name,
          capacity: targetRoom.capacity,
          selfId: sessionId,
          players: Array.from(targetRoom.players.values()),
          vehicles: Array.from(targetRoom.vehicles.values()),
          rooms: getRoomSummaries(),
          serverTime: now,
        });

        broadcastToRoom(
          targetRoom,
          {
            type: 'player:joined',
            player,
            playerCount: targetRoom.players.size,
          },
          sessionId,
        );
        broadcastRoomsList();
        return;
      }

      // All actions below require an active joined room
      if (!meta.roomId || !meta.playerId) return;
      const room = rooms.get(meta.roomId);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player) return;

      if (msg.type === 'player:move') {
        if (player.vehicleId) return; // Seated players follow their vehicle
        player.x = wrapX(clampNum(msg.x, -HALF_CIRC * 2, HALF_CIRC * 2, player.x));
        player.y = clampNum(msg.y, -10, 80, player.y);
        player.z = clampNum(msg.z, -138, 138, player.z);
        player.yaw = clampNum(msg.yaw, -Math.PI * 8, Math.PI * 8, player.yaw);
        player.speed = clampNum(msg.speed, 0, 14, 0);
        player.sprinting = Boolean(msg.sprinting);
        player.updatedAt = Date.now();
        room.dirty = true;
        return;
      }

      if (msg.type === 'vehicle:enter') {
        const vehicleId = typeof msg.vehicleId === 'string' ? msg.vehicleId : '';
        const veh = room.vehicles.get(vehicleId);
        if (!veh) return;
        const spec = VEHICLE_SPEATS_AND_MAX[veh.kind];

        // Detach from any previously occupied vehicle
        if (player.vehicleId && player.vehicleId !== vehicleId) {
          const prevVeh = detachPlayerFromVehicle(room, player);
          if (prevVeh) broadcastToRoom(room, { type: 'vehicle:state', vehicle: prevVeh });
        }

        if (player.vehicleId === vehicleId) return;

        const occupiedCount = (veh.driverId ? 1 : 0) + veh.passengerIds.length;
        if (occupiedCount >= spec.seats) {
          sendJson(ws, {
            type: 'error',
            code: 'VEHICLE_FULL',
            message: 'All seats in this vehicle are occupied.',
          });
          return;
        }

        if (!veh.driverId) {
          veh.driverId = player.id;
          player.seatIndex = 0;
        } else {
          veh.passengerIds.push(player.id);
          player.seatIndex = veh.passengerIds.length;
        }
        player.vehicleId = veh.id;
        player.x = veh.x;
        player.y = veh.y;
        player.z = veh.z;
        player.yaw = veh.yaw;
        player.speed = 0;
        player.sprinting = false;
        player.updatedAt = Date.now();
        veh.updatedAt = player.updatedAt;
        room.dirty = true;

        broadcastToRoom(room, {
          type: 'vehicle:state',
          vehicle: veh,
          affectedPlayerIds: [player.id],
        });
        return;
      }

      if (msg.type === 'vehicle:exit') {
        const veh = detachPlayerFromVehicle(room, player);
        if (veh) {
          // Step slightly to the side of the parked vehicle
          const cos = Math.cos(veh.yaw);
          const sin = Math.sin(veh.yaw);
          player.x = wrapX(veh.x + cos * 1.45);
          player.z = Math.max(-135, Math.min(135, veh.z - sin * 1.45));
          player.y = veh.y;
          player.speed = 0;
          player.updatedAt = Date.now();
          broadcastToRoom(room, {
            type: 'vehicle:state',
            vehicle: veh,
            affectedPlayerIds: [player.id],
          });
        }
        return;
      }

      if (msg.type === 'vehicle:control') {
        const vehicleId = typeof msg.vehicleId === 'string' ? msg.vehicleId : '';
        const veh = room.vehicles.get(vehicleId);
        if (!veh || veh.driverId !== player.id) return;
        const spec = VEHICLE_SPEATS_AND_MAX[veh.kind];
        const now = Date.now();

        veh.x = wrapX(clampNum(msg.x, -HALF_CIRC * 2, HALF_CIRC * 2, veh.x));
        veh.y = clampNum(msg.y, -10, 80, veh.y);
        veh.z = clampNum(msg.z, -138, 138, veh.z);
        veh.yaw = clampNum(msg.yaw, -Math.PI * 8, Math.PI * 8, veh.yaw);
        veh.speed = clampNum(msg.speed, -10, spec.maxSpeed, veh.speed);
        veh.steer = clampNum(msg.steer, -1, 1, 0);
        veh.braking = Boolean(msg.braking);
        veh.updatedAt = now;

        player.x = veh.x;
        player.y = veh.y;
        player.z = veh.z;
        player.yaw = veh.yaw;
        player.updatedAt = now;
        for (const pid of veh.passengerIds) {
          const pax = room.players.get(pid);
          if (pax) {
            pax.x = veh.x;
            pax.y = veh.y;
            pax.z = veh.z;
            pax.yaw = veh.yaw;
            pax.updatedAt = now;
          }
        }
        room.dirty = true;
        return;
      }

      if (msg.type === 'vehicle:horn') {
        const vehicleId = typeof msg.vehicleId === 'string' ? msg.vehicleId : '';
        const veh = room.vehicles.get(vehicleId);
        if (!veh || player.vehicleId !== vehicleId) return;
        broadcastToRoom(
          room,
          {
            type: 'vehicle:horn',
            vehicleId: veh.id,
            kind: veh.kind,
          },
          player.id,
        );
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(ws, meta);
    });

    ws.on('error', () => {
      leaveCurrentRoom(ws, meta);
    });
  });

  // 20Hz authoritative room state broadcast
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.sockets.size === 0 || !room.dirty) continue;
      room.dirty = false;
      broadcastToRoom(room, {
        type: 'world:snapshot',
        players: Array.from(room.players.values()),
        vehicles: Array.from(room.vehicles.values()),
        serverTime: now,
      });
    }
  }, 50);

  // Heartbeat sweep to clean dead mobile/idle connections cleanly
  setInterval(() => {
    for (const room of rooms.values()) {
      for (const [pid, sock] of room.sockets.entries()) {
        if (sock.readyState !== WebSocket.OPEN) {
          room.sockets.delete(pid);
          continue;
        }
        try {
          sock.ping();
        } catch {
          // ignore
        }
      }
    }
  }, 25000);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[BASANTPUR] Multiplayer server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[BASANTPUR] Server boot error:', err);
  process.exit(1);
});

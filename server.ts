import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  CharacterId,
  ChatMessage,
  ClientToServerMessage,
  LeaderboardEntry,
  PlayerNetState,
  RoomSummary,
  ServerToClientMessage,
  Vec3,
  VehicleType,
  WeaponId,
  WorldEventState,
  WorldEventType,
} from './src/shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_FILE = path.resolve(process.cwd(), 'server-data.json');
const MAX_CHAT_HISTORY = 40;
const MAX_LEADERBOARD = 20;

const VALID_CHARACTERS = new Set<CharacterId>(['lucia', 'mateo']);
const VALID_VEHICLES = new Set<VehicleType>([
  'infernus',
  'saber',
  'mesa',
  'police',
  'banshee',
]);
const VALID_WEAPONS = new Set<WeaponId>(['fists', 'pistol', 'smg', 'shotgun']);

const CASH_DROP_SPOTS: Vec3[] = [
  { x: 120, y: 0.2, z: -70 },
  { x: 120, y: 0.2, z: 75 },
  { x: 0, y: 0.2, z: 0 },
  { x: 215, y: 0.2, z: 145 },
  { x: -105, y: 0.2, z: -105 },
  { x: 0, y: 0.2, z: -165 },
  { x: -165, y: 0.2, z: 105 },
  { x: 52, y: 0.2, z: 160 },
];

const RACE_BLITZ_TARGETS: Vec3[] = [
  { x: 120, y: 0.2, z: -180 },
  { x: -105, y: 0.2, z: -180 },
  { x: -180, y: 0.2, z: 105 },
  { x: 225, y: 0.2, z: 150 },
];

interface ClientConnection {
  id: string;
  ws: WebSocket;
  room: string;
  alive: boolean;
  lastUpdateAt: number;
  lastShootAt: number;
  lastChatAt: number;
  playerKey: string;
}

interface RoomState {
  name: string;
  players: Map<string, PlayerNetState>;
  chat: ChatMessage[];
  worldEvent: WorldEventState | null;
}

const rooms = new Map<string, RoomState>();
const clients = new Map<string, ClientConnection>();
let leaderboard: LeaderboardEntry[] = loadLeaderboard();

function loadLeaderboard(): LeaderboardEntry[] {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.leaderboard)) {
      return parsed.leaderboard
        .filter((e: unknown): e is LeaderboardEntry => {
          return Boolean(
            e &&
              typeof e === 'object' &&
              typeof (e as LeaderboardEntry).name === 'string' &&
              typeof (e as LeaderboardEntry).cash === 'number',
          );
        })
        .slice(0, MAX_LEADERBOARD);
    }
  } catch {
    // Ignore malformed file and start fresh.
  }
  return [];
}

function saveLeaderboard(): void {
  try {
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ leaderboard }, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  } catch {
    // Ignore disk write failures in read-only sandboxes.
  }
}

function sanitizeRoom(input: string): string {
  const cleaned = String(input || 'vice-coast-main')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 24);
  return cleaned || 'vice-coast-main';
}

function sanitizeName(input: string): string {
  const cleaned = String(input || 'Drifter')
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 18);
  return cleaned || 'Drifter';
}

function sanitizeColor(input: string, fallback = '#f97316'): string {
  return /^#[0-9a-fA-F]{6}$/.test(input) ? input : fallback;
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function getOrCreateRoom(roomName: string): RoomState {
  const name = sanitizeRoom(roomName);
  let room = rooms.get(name);
  if (!room) {
    room = {
      name,
      players: new Map(),
      chat: [
        {
          id: crypto.randomUUID(),
          room: name,
          senderId: 'system',
          senderName: 'Vice Dispatch',
          senderColor: '#f59e0b',
          text: `Connected to room "${name}". Press T to chat or M for events & crew roster.`,
          kind: 'system',
          timestamp: Date.now(),
        },
      ],
      worldEvent: null,
    };
    rooms.set(name, room);
  }
  return room;
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.players.size > 0 || room.name === 'vice-coast-main') {
      list.push({ room: room.name, playerCount: room.players.size });
    }
  }
  list.sort((a, b) => b.playerCount - a.playerCount);
  return list.slice(0, 12);
}

function sendJson(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(
  roomName: string,
  msg: ServerToClientMessage,
  excludeId?: string,
): void {
  const payload = JSON.stringify(msg);
  for (const conn of clients.values()) {
    if (conn.room !== roomName) continue;
    if (excludeId && conn.id === excludeId) continue;
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(payload);
    }
  }
}

function broadcastAll(msg: ServerToClientMessage): void {
  const payload = JSON.stringify(msg);
  for (const conn of clients.values()) {
    if (conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(payload);
    }
  }
}

function pushChat(room: RoomState, message: ChatMessage): void {
  room.chat.push(message);
  if (room.chat.length > MAX_CHAT_HISTORY) {
    room.chat.splice(0, room.chat.length - MAX_CHAT_HISTORY);
  }
  broadcastRoom(room.name, { type: 'chat:message', message });
}

function upsertLeaderboard(player: PlayerNetState, playerKey: string): void {
  const existing = leaderboard.find((e) => e.playerKey === playerKey);
  if (existing) {
    existing.name = player.name;
    existing.cash = Math.max(existing.cash, Math.round(player.cash));
    existing.missionsCompleted = Math.max(
      existing.missionsCompleted,
      Math.round(player.missionsCompleted),
    );
    existing.pvpKills = Math.max(existing.pvpKills, Math.round(player.pvpKills));
    existing.updatedAt = Date.now();
  } else {
    leaderboard.push({
      playerKey,
      name: player.name,
      cash: Math.round(player.cash),
      missionsCompleted: Math.round(player.missionsCompleted),
      pvpKills: Math.round(player.pvpKills),
      updatedAt: Date.now(),
    });
  }
  leaderboard.sort((a, b) => {
    const scoreA = a.cash + a.missionsCompleted * 15000 + a.pvpKills * 5000;
    const scoreB = b.cash + b.missionsCompleted * 15000 + b.pvpKills * 5000;
    return scoreB - scoreA;
  });
  if (leaderboard.length > MAX_LEADERBOARD) {
    leaderboard = leaderboard.slice(0, MAX_LEADERBOARD);
  }
  saveLeaderboard();
  broadcastAll({ type: 'leaderboard:updated', leaderboard });
}

function createWorldEvent(
  roomName: string,
  eventType: WorldEventType,
): WorldEventState {
  const now = Date.now();
  if (eventType === 'race_blitz') {
    const target =
      RACE_BLITZ_TARGETS[Math.floor(Math.random() * RACE_BLITZ_TARGETS.length)];
    return {
      id: crypto.randomUUID(),
      room: roomName,
      type: 'race_blitz',
      title: 'Coastal Blitz Sprint',
      reward: 20000,
      startedAt: now,
      expiresAt: now + 90_000,
      target,
    };
  }
  const target =
    CASH_DROP_SPOTS[Math.floor(Math.random() * CASH_DROP_SPOTS.length)];
  return {
    id: crypto.randomUUID(),
    room: roomName,
    type: 'cash_drop',
    title: 'Syndicate Cash Drop',
    reward: 15000,
    startedAt: now,
    expiresAt: now + 120_000,
    target,
  };
}

function removeClient(connId: string): void {
  const conn = clients.get(connId);
  if (!conn) return;
  clients.delete(connId);
  const room = rooms.get(conn.room);
  if (!room) return;
  const player = room.players.get(connId);
  room.players.delete(connId);
  if (player) {
    broadcastRoom(room.name, {
      type: 'player:left',
      id: connId,
      name: player.name,
    });
    pushChat(room, {
      id: crypto.randomUUID(),
      room: room.name,
      senderId: 'system',
      senderName: 'Vice Dispatch',
      senderColor: '#94a3b8',
      text: `${player.name} left the lobby.`,
      kind: 'system',
      timestamp: Date.now(),
    });
  }
  if (room.players.size === 0 && room.name !== 'vice-coast-main') {
    rooms.delete(room.name);
  }
  broadcastAll({ type: 'rooms:updated', rooms: getRoomSummaries() });
}

function handleMessage(conn: ClientConnection, raw: string): void {
  let msg: ClientToServerMessage;
  try {
    msg = JSON.parse(raw) as ClientToServerMessage;
  } catch {
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    sendJson(conn.ws, { type: 'pong' });
    return;
  }

  if (msg.type === 'join') {
    const targetRoomName = sanitizeRoom(msg.room);
    const playerName = sanitizeName(msg.name);
    const character: CharacterId = VALID_CHARACTERS.has(msg.character)
      ? msg.character
      : 'lucia';
    const color = sanitizeColor(msg.color, '#f97316');

    // Leave old room if switching
    if (conn.room && conn.room !== targetRoomName) {
      const oldRoom = rooms.get(conn.room);
      const oldPlayer = oldRoom?.players.get(conn.id);
      if (oldRoom && oldPlayer) {
        oldRoom.players.delete(conn.id);
        broadcastRoom(oldRoom.name, {
          type: 'player:left',
          id: conn.id,
          name: oldPlayer.name,
        });
      }
    }

    conn.room = targetRoomName;
    conn.playerKey = playerName.toLowerCase();
    const room = getOrCreateRoom(targetRoomName);

    const player: PlayerNetState = {
      id: conn.id,
      name: playerName,
      room: targetRoomName,
      character,
      color,
      x: 105,
      y: 0,
      z: 20,
      yaw: 0,
      speed: 0,
      inVehicle: false,
      vehicleType: 'infernus',
      vehicleColor: color,
      weapon: 'pistol',
      health: 100,
      wanted: 0,
      cash: clampNum(msg.cash, 0, 50_000_000, 2500),
      missionsCompleted: clampNum(msg.missionsCompleted, 0, 12, 0),
      pvpKills: clampNum(msg.pvpKills, 0, 9999, 0),
      updatedAt: Date.now(),
    };
    room.players.set(conn.id, player);
    upsertLeaderboard(player, conn.playerKey);

    sendJson(conn.ws, {
      type: 'init',
      selfId: conn.id,
      room: targetRoomName,
      players: Array.from(room.players.values()),
      chat: room.chat,
      worldEvent: room.worldEvent,
      leaderboard,
      rooms: getRoomSummaries(),
    });

    broadcastRoom(targetRoomName, { type: 'player:joined', player }, conn.id);
    pushChat(room, {
      id: crypto.randomUUID(),
      room: targetRoomName,
      senderId: 'system',
      senderName: 'Vice Dispatch',
      senderColor: '#38bdf8',
      text: `${playerName} entered Vice Coast.`,
      kind: 'system',
      timestamp: Date.now(),
    });
    broadcastAll({ type: 'rooms:updated', rooms: getRoomSummaries() });
    return;
  }

  const room = rooms.get(conn.room);
  if (!room) return;
  const player = room.players.get(conn.id);
  if (!player) return;

  if (msg.type === 'player:update') {
    const now = Date.now();
    if (now - conn.lastUpdateAt < 30) return; // cap ~33Hz
    conn.lastUpdateAt = now;
    const s = msg.state;
    if (!s || typeof s !== 'object') return;
    player.name = sanitizeName(s.name || player.name);
    player.character = VALID_CHARACTERS.has(s.character)
      ? s.character
      : player.character;
    player.color = sanitizeColor(s.color, player.color);
    player.x = clampNum(s.x, -400, 400, player.x);
    player.y = clampNum(s.y, -2, 80, player.y);
    player.z = clampNum(s.z, -400, 400, player.z);
    player.yaw = clampNum(s.yaw, -Math.PI * 4, Math.PI * 4, player.yaw);
    player.speed = clampNum(s.speed, -100, 180, 0);
    player.inVehicle = Boolean(s.inVehicle);
    player.vehicleType = VALID_VEHICLES.has(s.vehicleType)
      ? s.vehicleType
      : 'infernus';
    player.vehicleColor = sanitizeColor(s.vehicleColor, player.color);
    player.weapon = VALID_WEAPONS.has(s.weapon) ? s.weapon : 'pistol';
    player.health = clampNum(s.health, 0, 100, player.health);
    player.wanted = clampNum(s.wanted, 0, 5, 0);
    player.cash = clampNum(s.cash, 0, 50_000_000, player.cash);
    player.missionsCompleted = clampNum(
      s.missionsCompleted,
      0,
      12,
      player.missionsCompleted,
    );
    player.pvpKills = clampNum(s.pvpKills, 0, 9999, player.pvpKills);
    player.updatedAt = now;

    broadcastRoom(room.name, { type: 'player:updated', player }, conn.id);
    return;
  }

  if (msg.type === 'player:shoot') {
    const now = Date.now();
    if (now - conn.lastShootAt < 50) return;
    conn.lastShootAt = now;
    if (!msg.origin || !msg.direction) return;
    const weapon: WeaponId = VALID_WEAPONS.has(msg.weapon)
      ? msg.weapon
      : 'pistol';
    broadcastRoom(
      room.name,
      {
        type: 'player:shoot',
        id: conn.id,
        origin: {
          x: clampNum(msg.origin.x, -400, 400, player.x),
          y: clampNum(msg.origin.y, -2, 80, player.y + 1.4),
          z: clampNum(msg.origin.z, -400, 400, player.z),
        },
        direction: {
          x: clampNum(msg.direction.x, -1.5, 1.5, 0),
          y: clampNum(msg.direction.y, -1.5, 1.5, 0),
          z: clampNum(msg.direction.z, -1.5, 1.5, 1),
        },
        weapon,
      },
      conn.id,
    );
    return;
  }

  if (msg.type === 'pvp:hit') {
    const target = room.players.get(msg.targetId);
    if (!target || target.id === conn.id) return;
    const dmg = clampNum(msg.damage, 1, 55, 15);
    const weapon: WeaponId = VALID_WEAPONS.has(msg.weapon)
      ? msg.weapon
      : 'pistol';
    const nextHealth = Math.max(0, target.health - dmg);
    const killed = target.health > 0 && nextHealth <= 0;
    target.health = nextHealth;
    if (killed) {
      player.pvpKills += 1;
      player.cash += 5000;
      upsertLeaderboard(player, conn.playerKey);
      pushChat(room, {
        id: crypto.randomUUID(),
        room: room.name,
        senderId: 'system',
        senderName: 'Vice Dispatch',
        senderColor: '#ef4444',
        text: `${player.name} took down ${target.name} (+$5,000).`,
        kind: 'event',
        timestamp: Date.now(),
      });
    }
    broadcastRoom(room.name, {
      type: 'pvp:damage',
      attackerId: conn.id,
      attackerName: player.name,
      targetId: target.id,
      damage: dmg,
      weapon,
      newHealth: nextHealth,
      killed,
    });
    return;
  }

  if (msg.type === 'chat:send') {
    const now = Date.now();
    if (now - conn.lastChatAt < 350) return;
    conn.lastChatAt = now;
    const text = String(msg.text || '')
      .replace(/[\r\n\t]/g, ' ')
      .trim()
      .slice(0, 180);
    if (!text) return;
    pushChat(room, {
      id: crypto.randomUUID(),
      room: room.name,
      senderId: conn.id,
      senderName: player.name,
      senderColor: player.color,
      text,
      kind: 'chat',
      timestamp: now,
    });
    return;
  }

  if (msg.type === 'event:start') {
    const eventType: WorldEventType =
      msg.eventType === 'race_blitz' ? 'race_blitz' : 'cash_drop';
    if (room.worldEvent && room.worldEvent.expiresAt > Date.now()) {
      return;
    }
    room.worldEvent = createWorldEvent(room.name, eventType);
    broadcastRoom(room.name, {
      type: 'event:updated',
      worldEvent: room.worldEvent,
    });
    pushChat(room, {
      id: crypto.randomUUID(),
      room: room.name,
      senderId: 'system',
      senderName: 'Vice Event',
      senderColor: '#f59e0b',
      text: `${player.name} triggered ${room.worldEvent.title} — $${room.worldEvent.reward.toLocaleString()} reward!`,
      kind: 'event',
      timestamp: Date.now(),
    });
    return;
  }

  if (msg.type === 'event:claim') {
    const ev = room.worldEvent;
    if (!ev || ev.id !== msg.eventId) return;
    if (ev.expiresAt < Date.now()) {
      room.worldEvent = null;
      broadcastRoom(room.name, { type: 'event:updated', worldEvent: null });
      return;
    }
    // Validate proximity server-side
    const dx = player.x - ev.target.x;
    const dz = player.z - ev.target.z;
    if (Math.hypot(dx, dz) > 22) return;

    room.worldEvent = null;
    player.cash += ev.reward;
    upsertLeaderboard(player, conn.playerKey);
    broadcastRoom(room.name, {
      type: 'event:completed',
      eventId: ev.id,
      eventType: ev.type,
      winnerId: conn.id,
      winnerName: player.name,
      reward: ev.reward,
    });
    broadcastRoom(room.name, { type: 'event:updated', worldEvent: null });
    pushChat(room, {
      id: crypto.randomUUID(),
      room: room.name,
      senderId: 'system',
      senderName: 'Vice Event',
      senderColor: '#10b981',
      text: `${player.name} won ${ev.title} (+$${ev.reward.toLocaleString()})!`,
      kind: 'event',
      timestamp: Date.now(),
    });
    return;
  }

  if (msg.type === 'profile:sync') {
    player.name = sanitizeName(msg.name || player.name);
    player.cash = clampNum(msg.cash, 0, 50_000_000, player.cash);
    player.missionsCompleted = clampNum(
      msg.missionsCompleted,
      0,
      12,
      player.missionsCompleted,
    );
    player.pvpKills = clampNum(msg.pvpKills, 0, 9999, player.pvpKills);
    upsertLeaderboard(player, conn.playerKey);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: getRoomSummaries().length });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() });
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.json({ leaderboard });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    const id = crypto.randomUUID();
    const conn: ClientConnection = {
      id,
      ws,
      room: '',
      alive: true,
      lastUpdateAt: 0,
      lastShootAt: 0,
      lastChatAt: 0,
      playerKey: id,
    };
    clients.set(id, conn);

    ws.on('pong', () => {
      conn.alive = true;
    });

    ws.on('message', (data) => {
      handleMessage(conn, String(data));
    });

    ws.on('close', () => {
      removeClient(id);
    });

    ws.on('error', () => {
      removeClient(id);
    });
  });

  // Periodic heartbeat & expired world event cleanup
  setInterval(() => {
    const now = Date.now();
    for (const conn of clients.values()) {
      if (!conn.alive) {
        conn.ws.terminate();
        removeClient(conn.id);
        continue;
      }
      conn.alive = false;
      if (conn.ws.readyState === WebSocket.OPEN) {
        conn.ws.ping();
      }
    }
    for (const room of rooms.values()) {
      if (room.worldEvent && room.worldEvent.expiresAt <= now) {
        room.worldEvent = null;
        broadcastRoom(room.name, { type: 'event:updated', worldEvent: null });
      }
    }
  }, 15_000);

  // Mount Vite middleware in development or static dist/ in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Vice Coast server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Vice Coast server:', err);
  process.exit(1);
});

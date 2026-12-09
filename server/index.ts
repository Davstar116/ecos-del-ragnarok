import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { createGame, dispatchAction } from '../src/engine/game.js';
import { decideBotAction } from '../src/engine/bot.js';
import { sanitizeStateForPlayer } from '../src/engine/sanitize.js';
import type { Action, GameState, PlayerId } from '../src/engine/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Works both via tsx (server/index.ts) and compiled (dist-server/server/index.js)
const ROOT = fs.existsSync(path.join(__dirname, '..', 'dist'))
  ? path.join(__dirname, '..')
  : path.join(__dirname, '..', '..');
const DIST = path.join(ROOT, 'dist');

export interface LobbySeat {
  id: PlayerId;
  name: string;
  isBot: boolean;
  classId: string | null;
  pactId: string | null;
  ready: boolean;
  connected: boolean;
  socketId: string | null;
  token: string;
}

interface Room {
  code: string;
  hostId: PlayerId;
  seats: LobbySeat[];
  randomOrder: boolean;
  arbiterAll: boolean;
  state: GameState | null;
  botTimer: NodeJS.Timeout | null;
  lastFxId: number;
  createdAt: number;
}

const rooms = new Map<string, Room>();
const WORDS = ['ODIN', 'THOR', 'LOKI', 'RUNA', 'VALH', 'FREY', 'ASGR', 'SKAD', 'HELM', 'TYRS', 'FENR', 'YGGD', 'MJOA', 'BIFR'];

function genCode(): string {
  for (const w of WORDS) {
    if (!rooms.has(w)) return w;
  }
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let i = 0; i < 100; i++) {
    let code = '';
    for (let j = 0; j < 4; j++) code += chars[Math.floor(Math.random() * chars.length)];
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function publicLobby(room: Room) {
  return {
    code: room.code,
    hostId: room.hostId,
    randomOrder: room.randomOrder,
    arbiterAll: room.arbiterAll,
    started: room.state !== null,
    seats: room.seats.map((s) => ({
      id: s.id,
      name: s.name,
      isBot: s.isBot,
      classId: s.classId,
      pactId: s.pactId,
      ready: s.ready,
      connected: s.connected,
    })),
  };
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: true },
  pingInterval: 15000,
  pingTimeout: 25000,
});

function broadcastLobby(room: Room) {
  io.to(room.code).emit('lobby:update', publicLobby(room));
}

function broadcastState(room: Room) {
  if (!room.state) return;
  // Sync connection status into state players
  for (const p of room.state.players) {
    const seat = room.seats.find((s) => s.id === p.id);
    if (seat) p.conn = seat.isBot ? 'bot' : seat.connected ? 'online' : 'offline';
  }

  // Emit new FX events to all clients in room
  const newFx = room.state.fx.filter((f) => f.id > room.lastFxId);
  if (newFx.length > 0) {
    room.lastFxId = newFx[newFx.length - 1].id;
    io.to(room.code).emit('fx:event', newFx);
  }

  // Send personalized sanitized state per connected seat
  for (const s of room.seats) {
    if (s.socketId) {
      io.to(s.socketId).emit('state:update', sanitizeStateForPlayer(room.state, s.id));
    }
  }
}

function scheduleBotIfNeeded(room: Room) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (!room.state || room.state.phase === 'over') return;
  const move = decideBotAction(room.state);
  if (!move) return;

  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (!room.state) return;
    const next = decideBotAction(room.state);
    if (!next) return;
    const res = dispatchAction(room.state, next.actorId, next.action);
    if (res.ok) {
      room.state = res.state;
      broadcastState(room);
      scheduleBotIfNeeded(room);
    }
  }, 700);
}

io.on('connection', (socket: Socket) => {
  let boundRoom: string | null = null;
  let boundPlayer: PlayerId | null = null;

  socket.on('room:create', ({ name }: { name: string }, cb?: (res: unknown) => void) => {
    const code = genCode();
    const playerId = 'p-' + crypto.randomBytes(4).toString('hex');
    const token = crypto.randomBytes(12).toString('hex');
    const seat: LobbySeat = {
      id: playerId,
      name: (name || 'Guerrero').trim().slice(0, 18),
      isBot: false,
      classId: null,
      pactId: null,
      ready: true,
      connected: true,
      socketId: socket.id,
      token,
    };
    const room: Room = {
      code,
      hostId: playerId,
      seats: [seat],
      randomOrder: true,
      arbiterAll: true,
      state: null,
      botTimer: null,
      lastFxId: 0,
      createdAt: Date.now(),
    };
    rooms.set(code, room);
    boundRoom = code;
    boundPlayer = playerId;
    socket.join(code);
    broadcastLobby(room);
    cb?.({ ok: true, roomCode: code, playerId, reconnectToken: token, lobby: publicLobby(room) });
  });

  socket.on('room:join', ({ code, name }: { code: string; name: string }, cb?: (res: unknown) => void) => {
    const norm = (code || '').trim().toUpperCase();
    const room = rooms.get(norm);
    if (!room) return cb?.({ ok: false, error: 'Sala no encontrada.' });
    if (room.state) return cb?.({ ok: false, error: 'La partida ya comenzó.' });
    if (room.seats.length >= 4) return cb?.({ ok: false, error: 'La sala está llena (máx. 4).' });

    const playerId = 'p-' + crypto.randomBytes(4).toString('hex');
    const token = crypto.randomBytes(12).toString('hex');
    room.seats.push({
      id: playerId,
      name: (name || `Guerrero ${room.seats.length + 1}`).trim().slice(0, 18),
      isBot: false,
      classId: null,
      pactId: null,
      ready: false,
      connected: true,
      socketId: socket.id,
      token,
    });
    boundRoom = norm;
    boundPlayer = playerId;
    socket.join(norm);
    broadcastLobby(room);
    cb?.({ ok: true, roomCode: norm, playerId, reconnectToken: token, lobby: publicLobby(room) });
  });

  socket.on(
    'room:rejoin',
    ({ roomCode, playerId, reconnectToken }: { roomCode: string; playerId: string; reconnectToken: string }, cb?: (res: unknown) => void) => {
      const room = rooms.get((roomCode || '').toUpperCase());
      if (!room) return cb?.({ ok: false, error: 'Sala expirada.' });
      const seat = room.seats.find((s) => s.id === playerId && s.token === reconnectToken);
      if (!seat) return cb?.({ ok: false, error: 'Sesión inválida.' });

      seat.socketId = socket.id;
      seat.connected = true;
      boundRoom = room.code;
      boundPlayer = seat.id;
      socket.join(room.code);
      broadcastLobby(room);
      if (room.state) {
        broadcastState(room);
        cb?.({ ok: true, lobby: publicLobby(room), state: sanitizeStateForPlayer(room.state, seat.id) });
      } else {
        cb?.({ ok: true, lobby: publicLobby(room) });
      }
    },
  );

  socket.on('lobby:pick', ({ classId, pactId, name, ready }: { classId?: string | null; pactId?: string | null; name?: string; ready?: boolean }) => {
    if (!boundRoom || !boundPlayer) return;
    const room = rooms.get(boundRoom);
    if (!room || room.state) return;
    const seat = room.seats.find((s) => s.id === boundPlayer);
    if (!seat) return;

    if (typeof name === 'string' && name.trim()) seat.name = name.trim().slice(0, 18);
    if (typeof ready === 'boolean') seat.ready = ready;

    if (classId !== undefined) {
      const taken = classId && room.seats.some((s) => s.id !== seat.id && s.classId === classId);
      if (!taken) seat.classId = classId;
    }
    if (pactId !== undefined) {
      const taken = pactId && room.seats.some((s) => s.id !== seat.id && s.pactId === pactId);
      if (!taken) seat.pactId = pactId;
    }
    broadcastLobby(room);
  });

  socket.on('lobby:addBot', () => {
    if (!boundRoom || !boundPlayer) return;
    const room = rooms.get(boundRoom);
    if (!room || room.state || room.hostId !== boundPlayer || room.seats.length >= 4) return;
    const botNum = room.seats.filter((s) => s.isBot).length + 1;
    room.seats.push({
      id: 'bot-' + crypto.randomBytes(3).toString('hex'),
      name: `Bot Nórdico ${botNum}`,
      isBot: true,
      classId: null,
      pactId: null,
      ready: true,
      connected: true,
      socketId: null,
      token: '',
    });
    broadcastLobby(room);
  });

  socket.on('lobby:removeSeat', ({ seatId }: { seatId: string }) => {
    if (!boundRoom || !boundPlayer) return;
    const room = rooms.get(boundRoom);
    if (!room || room.state || room.hostId !== boundPlayer || seatId === room.hostId) return;
    room.seats = room.seats.filter((s) => s.id !== seatId);
    broadcastLobby(room);
  });

  socket.on('lobby:settings', ({ randomOrder, arbiterAll }: { randomOrder?: boolean; arbiterAll?: boolean }) => {
    if (!boundRoom || !boundPlayer) return;
    const room = rooms.get(boundRoom);
    if (!room || room.state || room.hostId !== boundPlayer) return;
    if (typeof randomOrder === 'boolean') room.randomOrder = randomOrder;
    if (typeof arbiterAll === 'boolean') room.arbiterAll = arbiterAll;
    broadcastLobby(room);
  });

  socket.on('lobby:start', (_: unknown, cb?: (res: unknown) => void) => {
    if (!boundRoom || !boundPlayer) return;
    const room = rooms.get(boundRoom);
    if (!room || room.state || room.hostId !== boundPlayer) return cb?.({ ok: false, error: 'Solo el Host puede iniciar.' });
    if (room.seats.length < 1) return cb?.({ ok: false, error: 'Se necesita al menos 1 jugador.' });

    room.state = createGame({
      seats: room.seats.map((s) => ({
        id: s.id,
        name: s.name,
        isBot: s.isBot,
        classId: s.classId,
        pactId: s.pactId,
      })),
      randomOrder: room.randomOrder,
      online: true,
      hostId: room.hostId,
      arbiterAll: room.arbiterAll,
    });
    room.lastFxId = 0;
    broadcastLobby(room);
    broadcastState(room);
    scheduleBotIfNeeded(room);
    cb?.({ ok: true });
  });

  socket.on('game:action', ({ action }: { action: Action }, cb?: (res: unknown) => void) => {
    if (!boundRoom || !boundPlayer) return cb?.({ ok: false, error: 'Sin sala activa.' });
    const room = rooms.get(boundRoom);
    if (!room || !room.state) return cb?.({ ok: false, error: 'Partida no iniciada.' });

    const res = dispatchAction(room.state, boundPlayer, action);
    if (!res.ok) return cb?.({ ok: false, error: res.error });

    room.state = res.state;
    broadcastState(room);
    scheduleBotIfNeeded(room);
    cb?.({ ok: true });
  });

  socket.on('disconnect', () => {
    if (!boundRoom || !boundPlayer) return;
    const room = rooms.get(boundRoom);
    if (!room) return;
    const seat = room.seats.find((s) => s.id === boundPlayer);
    if (seat && seat.socketId === socket.id) {
      seat.connected = false;
      seat.socketId = null;
      broadcastLobby(room);
      if (room.state) broadcastState(room);
    }
  });
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, uptime: Math.floor(process.uptime()) });
});

// Serve built PWA in production
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.send('Servidor Socket.IO de Ecos del Ragnarök activo. Usa Vite en :5173 o corre `npm run build` primero.');
  });
}

const PORT = Number(process.env.PORT || 3000);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n⚔️  Ecos del Ragnarök — Servidor listo en http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`   📱 Red local (Wi-Fi): http://${net.address}:${PORT}`);
      }
    }
  }
  console.log('');
});


import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import type { GameAction, GameSettings } from '@monokgb/shared';
import { Game, GameError } from './game';
import { RoomManager, type Room, type RoomMember } from './rooms';

const PORT = Number(process.env.PORT ?? 3001);
const LOBBY_GRACE_MS = 30_000;
const GAME_GRACE_MS = 120_000;

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: true }, maxHttpBufferSize: 256 * 1024 });
const rooms = new RoomManager();

// En production, le serveur sert aussi le client compilé.
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get(/^(?!\/socket\.io).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}
app.get('/health', (_req, res) => res.json({ ok: true, rooms: rooms.rooms.size }));

type Ack = (res: { ok: boolean; error?: string; [k: string]: unknown }) => void;
interface SocketData { roomCode?: string; playerId?: string }

const cleanName = (n: unknown) => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Joueur';
const safeAck = (ack: unknown): Ack => (typeof ack === 'function' ? (ack as Ack) : () => {});

function broadcast(room: Room) {
  io.to(room.code).emit('room:state', room.view());
}

function scheduleAuction(room: Room) {
  if (room.auctionTimer) { clearTimeout(room.auctionTimer); room.auctionTimer = null; }
  const a = room.game?.state.auction;
  if (!room.game || !a) return;
  const id = a.id;
  room.auctionTimer = setTimeout(() => {
    room.auctionTimer = null;
    const cur = room.game?.state.auction;
    if (!room.game || !cur || cur.id !== id) return;
    if (Date.now() < cur.endsAt - 50) { scheduleAuction(room); return; } // prolongée par une enchère
    room.game.finishAuction(id);
    afterGameChange(room);
  }, Math.max(0, a.endsAt - Date.now()));
}

function afterGameChange(room: Room) {
  room.lastActivity = Date.now();
  scheduleAuction(room);
  broadcast(room);
}

function attach(socket: Socket, room: Room, member: RoomMember) {
  const data = socket.data as SocketData;
  data.roomCode = room.code;
  data.playerId = member.id;
  if (member.disconnectTimer) { clearTimeout(member.disconnectTimer); member.disconnectTimer = undefined; }
  member.socketId = socket.id;
  member.connected = true;
  room.game?.setConnected(member.id, true);
  socket.join(room.code);
}

function leaveRoom(socket: Socket, voluntary: boolean) {
  const data = socket.data as SocketData;
  const room = data.roomCode ? rooms.get(data.roomCode) : undefined;
  const member = room?.members.find((m) => m.id === data.playerId);
  data.roomCode = undefined;
  data.playerId = undefined;
  if (!room || !member) return;
  socket.leave(room.code);
  if (member.socketId !== socket.id) return; // une autre connexion a repris la place

  const drop = () => {
    if (room.game) room.game.forfeit(member.id);
    else room.removeMember(member.id);
    if (room.members.every((m) => !m.connected) || room.members.length === 0) {
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === member.id) room.hostId = room.members.find((m) => m.connected)?.id ?? room.hostId;
    afterGameChange(room);
  };

  member.connected = false;
  member.socketId = null;
  room.game?.setConnected(member.id, false);
  if (voluntary) { drop(); return; }
  member.disconnectTimer = setTimeout(drop, room.game ? GAME_GRACE_MS : LOBBY_GRACE_MS);
  broadcast(room);
}

io.on('connection', (socket) => {
  const data = socket.data as SocketData;
  const ctx = () => {
    const room = data.roomCode ? rooms.get(data.roomCode) : undefined;
    const member = room?.members.find((m) => m.id === data.playerId);
    return room && member ? { room, member } : null;
  };

  socket.on('rooms:list', (ack) => safeAck(ack)({ ok: true, rooms: rooms.publicList() }));

  socket.on('room:create', (payload: { name?: string }, ack) => {
    const reply = safeAck(ack);
    leaveRoom(socket, true);
    const room = rooms.create();
    const m = room.addMember(cleanName(payload?.name));
    attach(socket, room, m);
    reply({ ok: true, code: room.code, playerId: m.id, token: m.token });
    broadcast(room);
  });

  socket.on('room:join', (payload: { code?: string; name?: string }, ack) => {
    const reply = safeAck(ack);
    const room = rooms.get(payload?.code ?? '');
    if (!room) return reply({ ok: false, error: 'Salon introuvable' });
    if (room.game) return reply({ ok: false, error: 'La partie a déjà commencé' });
    if (room.members.length >= room.settings.maxPlayers) return reply({ ok: false, error: 'Salon complet' });
    leaveRoom(socket, true);
    const m = room.addMember(cleanName(payload?.name));
    attach(socket, room, m);
    reply({ ok: true, code: room.code, playerId: m.id, token: m.token });
    broadcast(room);
  });

  socket.on('room:rejoin', (payload: { code?: string; token?: string }, ack) => {
    const reply = safeAck(ack);
    const room = rooms.get(payload?.code ?? '');
    const m = room?.members.find((x) => x.token === payload?.token);
    if (!room || !m) return reply({ ok: false, error: 'Session expirée' });
    if (m.socketId && m.socketId !== socket.id) io.sockets.sockets.get(m.socketId)?.leave(room.code);
    attach(socket, room, m);
    reply({ ok: true, code: room.code, playerId: m.id, token: m.token });
    broadcast(room);
  });

  socket.on('room:leave', () => leaveRoom(socket, true));

  socket.on('room:settings', (patch: Partial<GameSettings>) => {
    const c = ctx();
    if (!c || c.room.hostId !== c.member.id || c.room.game) return;
    c.room.updateSettings(patch ?? {});
    broadcast(c.room);
  });

  socket.on('room:color', (color: string) => {
    const c = ctx();
    if (!c || c.room.game) return;
    c.room.setColor(c.member.id, color);
    broadcast(c.room);
  });

  socket.on('room:kick', (playerId: string) => {
    const c = ctx();
    if (!c || c.room.hostId !== c.member.id || c.room.game || playerId === c.member.id) return;
    const target = c.room.members.find((m) => m.id === playerId);
    if (!target) return;
    if (target.socketId) {
      const s = io.sockets.sockets.get(target.socketId);
      s?.leave(c.room.code);
      s?.emit('room:kicked');
      if (s) { (s.data as SocketData).roomCode = undefined; (s.data as SocketData).playerId = undefined; }
    }
    c.room.removeMember(playerId);
    broadcast(c.room);
  });

  socket.on('room:start', (ack) => {
    const reply = safeAck(ack);
    const c = ctx();
    if (!c) return reply({ ok: false, error: 'Pas dans un salon' });
    const { room } = c;
    if (room.hostId !== c.member.id) return reply({ ok: false, error: "Seul l'hôte peut lancer la partie" });
    if (room.members.length < 2) return reply({ ok: false, error: 'Il faut au moins 2 joueurs' });
    if (room.game && room.game.state.phase !== 'over') return reply({ ok: false, error: 'Partie déjà en cours' });
    // une partie terminée peut être relancée : on retire les absents
    room.members = room.members.filter((m) => m.connected);
    if (room.members.length < 2) return reply({ ok: false, error: 'Il faut au moins 2 joueurs connectés' });
    room.game = new Game(room.members, structuredClone(room.settings));
    reply({ ok: true });
    afterGameChange(room);
  });

  socket.on('room:backToLobby', () => {
    const c = ctx();
    if (!c || c.room.hostId !== c.member.id || !c.room.game || c.room.game.state.phase !== 'over') return;
    c.room.game = null;
    c.room.members = c.room.members.filter((m) => m.connected);
    broadcast(c.room);
  });

  socket.on('game:action', (action: GameAction, ack) => {
    const reply = safeAck(ack);
    const c = ctx();
    if (!c?.room.game) return reply({ ok: false, error: 'Aucune partie en cours' });
    try {
      c.room.game.apply(c.member.id, action);
      reply({ ok: true });
      afterGameChange(c.room);
    } catch (e) {
      if (e instanceof GameError) return reply({ ok: false, error: e.message });
      console.error(e);
      reply({ ok: false, error: 'Erreur interne' });
    }
  });

  socket.on('chat', (text: string) => {
    const c = ctx();
    if (!c) return;
    c.room.addChat(c.member.id, text);
    broadcast(c.room);
  });

  socket.on('disconnect', () => leaveRoom(socket, false));
});

// Nettoyage des salons inactifs
setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const r of rooms.rooms.values()) if (r.lastActivity < cutoff) rooms.delete(r.code);
}, 10 * 60 * 1000).unref();

httpServer.listen(PORT, () => console.log(`MonoKGB serveur sur http://localhost:${PORT}`));

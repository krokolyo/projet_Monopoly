import { randomBytes, randomUUID } from 'node:crypto';
import {
  CUSTOM_EFFECT_KINDS, CUSTOM_MAP_ID, DEFAULT_SETTINGS, MAPS, PLAYER_COLORS, buildEffect, resolveMap, validateMap,
  type Card, type GameSettings, type LobbyPlayer, type PublicRoomInfo, type RoomView,
} from '@monokgb/shared';
import { Game } from './game';

export interface RoomMember extends LobbyPlayer {
  token: string;
  socketId: string | null;
  disconnectTimer?: NodeJS.Timeout;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class Room {
  members: RoomMember[] = [];
  hostId = '';
  settings: GameSettings = structuredClone(DEFAULT_SETTINGS);
  game: Game | null = null;
  chat: RoomView['chat'] = [];
  private chatId = 0;
  auctionTimer: NodeJS.Timeout | null = null;
  lastActivity = Date.now();

  constructor(public code: string) {}

  addMember(name: string): RoomMember {
    const used = new Set(this.members.map((m) => m.color));
    const color = PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
    const m: RoomMember = { id: randomUUID(), token: randomBytes(24).toString('hex'), name, color, connected: true, socketId: null };
    this.members.push(m);
    if (!this.hostId) this.hostId = m.id;
    return m;
  }

  removeMember(id: string) {
    this.members = this.members.filter((m) => m.id !== id);
    if (this.hostId === id) this.hostId = this.members.find((m) => m.connected)?.id ?? this.members[0]?.id ?? '';
  }

  setColor(id: string, color: string) {
    if (!PLAYER_COLORS.includes(color)) return;
    if (this.members.some((m) => m.id !== id && m.color === color)) return;
    const m = this.members.find((x) => x.id === id);
    if (m) m.color = color;
  }

  updateSettings(patch: Partial<GameSettings>) {
    const s = { ...this.settings };
    const num = (v: unknown, min: number, max: number, def: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
    };
    if (typeof patch.mapId === 'string' && MAPS[patch.mapId]) s.mapId = patch.mapId;
    if (patch.customMap) {
      const { map } = validateMap(patch.customMap);
      if (map) { s.customMap = map; s.mapId = CUSTOM_MAP_ID; }
    }
    if (patch.mapId === CUSTOM_MAP_ID && s.customMap) s.mapId = CUSTOM_MAP_ID;
    if (patch.mode === 'classic' || patch.mode === 'rounds') s.mode = patch.mode;
    if (patch.maxRounds !== undefined) s.maxRounds = num(patch.maxRounds, 5, 200, s.maxRounds);
    if (patch.maxPlayers !== undefined) s.maxPlayers = num(patch.maxPlayers, Math.max(2, this.members.length), 8, s.maxPlayers);
    if (patch.startingCash !== undefined) s.startingCash = num(patch.startingCash, 100, 100000, s.startingCash);
    if (patch.goSalary !== undefined) s.goSalary = num(patch.goSalary, 0, 10000, s.goSalary);
    if (patch.jailFine !== undefined) s.jailFine = num(patch.jailFine, 0, 10000, s.jailFine);
    for (const k of ['doubleRentOnSet', 'jackpot', 'auctions', 'noRentInJail', 'evenBuild', 'isPublic', 'onlyCustomCards', 'bankCorner'] as const) {
      if (typeof patch[k] === 'boolean') s[k] = patch[k] as boolean;
    }
    if (Array.isArray(patch.customCards)) s.customCards = sanitizeCards(patch.customCards, resolveMap(s).tiles.length);
    this.settings = s;
  }

  addChat(playerId: string, text: string) {
    const m = this.members.find((x) => x.id === playerId);
    const clean = String(text).trim().slice(0, 300);
    if (!m || !clean) return;
    this.chat.push({ id: ++this.chatId, playerId, name: m.name, text: clean });
    if (this.chat.length > 100) this.chat.shift();
  }

  view(): RoomView {
    return {
      code: this.code,
      hostId: this.hostId,
      players: this.members.map(({ id, name, color, connected }) => ({ id, name, color, connected })),
      settings: this.settings,
      game: this.game?.state ?? null,
      chat: this.chat,
      serverTime: Date.now(),
    };
  }

  publicInfo(): PublicRoomInfo {
    return {
      code: this.code,
      hostName: this.members.find((m) => m.id === this.hostId)?.name ?? '?',
      players: this.members.length,
      maxPlayers: this.settings.maxPlayers,
      mapName: resolveMap(this.settings).name,
      started: !!this.game,
    };
  }
}

function sanitizeCards(raw: unknown[], tileCount: number): Card[] {
  const allowed = new Set(CUSTOM_EFFECT_KINDS.map((k) => k.kind));
  const out: Card[] = [];
  for (const r of raw.slice(0, 40)) {
    if (!r || typeof r !== 'object') continue;
    const c = r as Partial<Card> & { effect?: { kind?: string; amount?: number; steps?: number; target?: number } };
    const kind = c.effect?.kind;
    if (!kind || !allowed.has(kind as Card['effect']['kind'])) continue;
    const text = String(c.text ?? '').trim().slice(0, 140);
    if (!text) continue;
    const deck = c.deck === 'chest' ? 'chest' : 'chance';
    const rawAmount = Number(c.effect?.amount ?? c.effect?.steps ?? c.effect?.target ?? 0);
    let amount = Number.isFinite(rawAmount) ? Math.round(rawAmount) : 0;
    if (kind === 'money' || kind === 'payEach' || kind === 'collectEach') amount = Math.max(-5000, Math.min(5000, amount));
    if (kind === 'moveBy') amount = Math.max(-20, Math.min(20, amount));
    if (kind === 'moveTo') amount = Math.max(0, Math.min(tileCount - 1, amount));
    out.push({ id: `custom-${out.length + 1}`, deck, text, custom: true, effect: buildEffect(kind as Card['effect']['kind'], amount) });
  }
  return out;
}

export class RoomManager {
  rooms = new Map<string, Room>();

  create(): Room {
    let code = '';
    do {
      code = Array.from({ length: 5 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
    } while (this.rooms.has(code));
    const room = new Room(code);
    this.rooms.set(code, room);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(String(code).toUpperCase().trim());
  }

  delete(code: string) {
    const r = this.rooms.get(code);
    if (r?.auctionTimer) clearTimeout(r.auctionTimer);
    this.rooms.delete(code);
  }

  publicList(): PublicRoomInfo[] {
    return [...this.rooms.values()]
      .filter((r) => r.settings.isPublic && r.members.length > 0)
      .map((r) => r.publicInfo())
      .slice(0, 50);
  }
}

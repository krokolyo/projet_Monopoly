// ---------- Plateau ----------

export type Tile =
  | { type: 'go'; name: string }
  | { type: 'street'; name: string; group: string; price: number; rents: number[]; houseCost: number }
  | { type: 'station'; name: string; price: number }
  | { type: 'utility'; name: string; price: number }
  | { type: 'tax'; name: string; amount: number }
  | { type: 'chance'; name: string }
  | { type: 'chest'; name: string }
  | { type: 'jail'; name: string }
  | { type: 'parking'; name: string }
  | { type: 'gotojail'; name: string };

export type BuyableTile = Extract<Tile, { price: number }>;

export interface ColorGroup {
  id: string;
  name: string;
  color: string;
}

export interface MapDef {
  id: string;
  name: string;
  description: string;
  /** Nombre de joueurs conseillé */
  minPlayers: number;
  maxPlayers: number;
  groups: ColorGroup[];
  /** Nombre de cases, multiple de 4. Coin 0 = départ, N/4 = prison, N/2 = parc, 3N/4 = allez en prison */
  tiles: Tile[];
  stationBaseRent: number;
}

// ---------- Cartes ----------

export type DeckId = 'chance' | 'chest';

export type CardEffect =
  | { kind: 'money'; amount: number }
  | { kind: 'moveTo'; target: number }
  | { kind: 'moveBy'; steps: number }
  | { kind: 'nearest'; tileType: 'station' | 'utility' }
  | { kind: 'jail' }
  | { kind: 'jailFree' }
  | { kind: 'payEach'; amount: number }
  | { kind: 'collectEach'; amount: number }
  | { kind: 'repairs'; perHouse: number; perHotel: number };

export interface Card {
  id: string;
  deck: DeckId;
  text: string;
  effect: CardEffect;
  custom?: boolean;
}

// ---------- Paramètres ----------

export type GameMode = 'classic' | 'rounds';

export interface GameSettings {
  mapId: string;
  mode: GameMode;
  /** Pour le mode "rounds" */
  maxRounds: number;
  maxPlayers: number;
  startingCash: number;
  goSalary: number;
  /** Loyer doublé sur terrain nu si le groupe complet est possédé */
  doubleRentOnSet: boolean;
  /** Taxes et amendes vont au parc, récupérées par qui s'y arrête */
  jackpot: boolean;
  /** Enchères quand un joueur refuse d'acheter */
  auctions: boolean;
  /** Pas de loyer perçu quand on est en prison */
  noRentInJail: boolean;
  /** Construction équilibrée obligatoire */
  evenBuild: boolean;
  jailFine: number;
  isPublic: boolean;
  customCards: Card[];
  /** Désactive les cartes par défaut (seulement les cartes perso) */
  onlyCustomCards: boolean;
}

// ---------- État de partie ----------

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  money: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailFreeCards: number;
  bankrupt: boolean;
  connected: boolean;
  /** Créancier en cas de dette (null = banque) */
  debtTo: string | null;
}

export interface PropertyState {
  owner: string | null;
  /** 0-4 maisons, 5 = hôtel */
  houses: number;
  mortgaged: boolean;
}

export type Phase = 'roll' | 'buy' | 'auction' | 'end' | 'over';

export interface Auction {
  id: number;
  tile: number;
  highestBid: number;
  highestBidder: string | null;
  endsAt: number;
}

export interface Trade {
  id: number;
  from: string;
  to: string;
  offerMoney: number;
  offerTiles: number[];
  requestMoney: number;
  requestTiles: number[];
}

export interface LogEntry {
  id: number;
  text: string;
  playerId?: string;
}

export interface GameState {
  mapId: string;
  settings: GameSettings;
  players: PlayerState[];
  properties: Record<number, PropertyState>;
  turn: number;
  phase: Phase;
  dice: [number, number] | null;
  doublesCount: number;
  rolledDouble: boolean;
  pendingBuy: number | null;
  auction: Auction | null;
  trades: Trade[];
  log: LogEntry[];
  jackpot: number;
  round: number;
  winner: string | null;
  lastCard: { deck: DeckId; text: string; playerId: string } | null;
}

// ---------- Actions ----------

export type GameAction =
  | { type: 'roll' }
  | { type: 'buy' }
  | { type: 'decline' }
  | { type: 'bid'; amount: number }
  | { type: 'endTurn' }
  | { type: 'build'; tile: number }
  | { type: 'sell'; tile: number }
  | { type: 'mortgage'; tile: number }
  | { type: 'unmortgage'; tile: number }
  | { type: 'payJail' }
  | { type: 'useJailCard' }
  | { type: 'proposeTrade'; to: string; offerMoney: number; offerTiles: number[]; requestMoney: number; requestTiles: number[] }
  | { type: 'acceptTrade'; id: number }
  | { type: 'rejectTrade'; id: number }
  | { type: 'bankrupt' };

// ---------- Salon ----------

export interface LobbyPlayer {
  id: string;
  name: string;
  color: string;
  connected: boolean;
}

export interface RoomView {
  code: string;
  hostId: string;
  players: LobbyPlayer[];
  settings: GameSettings;
  game: GameState | null;
  chat: { id: number; playerId: string; name: string; text: string }[];
  /** Horloge serveur, pour synchroniser les minuteurs */
  serverTime: number;
}

export interface PublicRoomInfo {
  code: string;
  hostName: string;
  players: number;
  maxPlayers: number;
  mapName: string;
  started: boolean;
}

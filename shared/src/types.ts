// ---------- Plateau ----------

export type Tile =
  | { type: 'go'; name: string }
  | { type: 'street'; name: string; group: string; price: number; rents: number[]; houseCost: number }
  /** `group` (optionnel) : pays/groupe voisin, purement visuel (drapeau de l'aéroport) */
  | { type: 'station'; name: string; price: number; group?: string }
  | { type: 'utility'; name: string; price: number }
  /** Taxe : `percent` (> 0) = pourcentage du solde du joueur ; sinon montant fixe `amount` */
  | { type: 'tax'; name: string; amount: number; percent?: number }
  | { type: 'chance'; name: string }
  | { type: 'chest'; name: string }
  | { type: 'jail'; name: string }
  | { type: 'parking'; name: string }
  | { type: 'gotojail'; name: string };

export type BuyableTile = Extract<Tile, { price: number }>;

/**
 * Drapeau simplifié, rendu en CSS par le client.
 * - `h` / `v` : bandes horizontales / verticales (une couleur répétée = bande plus large)
 * - `nordic` : croix scandinave [fond, croix, liseré optionnel]
 * - `cross` : croix centrée [fond, croix]
 * - `disc` : disque centré [fond, disque]
 * - `diamond` : losange [fond, losange, disque optionnel]
 * - `canton` : bandes horizontales + canton en haut à gauche [canton, ...bandes]
 * - `triangle` : bandes horizontales + triangle à gauche [triangle, ...bandes]
 */
export type FlagPattern = 'h' | 'v' | 'nordic' | 'cross' | 'disc' | 'diamond' | 'canton' | 'triangle';

export interface Flag {
  pattern: FlagPattern;
  colors: string[];
}

export interface ColorGroup {
  id: string;
  name: string;
  color: string;
  /** Drapeau réel (image SVG/PNG) : flagcdn.com ou upload.wikimedia.org uniquement */
  flagImage?: string;
  /** Drapeau dessiné en CSS : utilisé seul, ou en secours si l'image ne charge pas */
  flag?: Flag;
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
  /** Symbole monétaire affiché */
  currency: string;
  /** Noms des paquets de cartes */
  deckNames: Record<DeckId, string>;
  /** Plateau créé dans l'éditeur */
  custom?: boolean;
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
  /** Carte « Pardon » conservable : libère de la Banque */
  | { kind: 'pardon' }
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
  /**
   * Coin Banque (remplace le Parc Gratuit) : le joueur qui s'y arrête encaisse la cagnotte de la Banque
   * puis y reste bloqué jusqu'à 3 tours (sortie par un double ou une carte Pardon).
   * Pendant ce temps, les loyers qu'il devrait percevoir alimentent la cagnotte.
   */
  bankCorner: boolean;
  /** Plateau personnalisé (quand mapId === 'custom') */
  customMap: MapDef | null;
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
  /** Bloqué dans la Banque */
  inBank: boolean;
  bankTurns: number;
  pardonCards: number;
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

/** Effet visuel associé à une entrée du journal, rejoué par les clients. */
export type GameFx =
  | { kind: 'dice'; dice: [number, number]; double: boolean }
  /** steps signé : nombre de cases parcourues ; 0 = téléportation */
  | { kind: 'move'; from: number; to: number; steps: number }
  | { kind: 'card'; deck: DeckId; text: string }
  | { kind: 'buy'; tile: number; amount: number }
  | { kind: 'rent'; tile: number; amount: number; to: string }
  | { kind: 'tax'; amount: number }
  | { kind: 'go'; amount: number }
  | { kind: 'jail' }
  | { kind: 'jailOut' }
  | { kind: 'build'; tile: number; houses: number }
  | { kind: 'sell'; tile: number }
  | { kind: 'mortgage'; tile: number; on: boolean }
  | { kind: 'auction'; tile: number }
  | { kind: 'trade' }
  | { kind: 'jackpot'; amount: number }
  /** Arrivée à la Banque : cagnotte encaissée (amount, éventuellement 0) puis blocage */
  | { kind: 'bank'; amount: number }
  | { kind: 'bankOut' }
  /** Loyer détourné vers la Banque (propriétaire bloqué) */
  | { kind: 'bankRent'; tile: number; amount: number }
  | { kind: 'bankrupt' }
  | { kind: 'win' };

export interface LogEntry {
  id: number;
  text: string;
  playerId?: string;
  fx?: GameFx;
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
  /** Cagnotte de la Banque (règle `bankCorner`) */
  bankPot: number;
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
  | { type: 'usePardon' }
  /** `replaces` : modifie sa propre proposition, ou répond par une contre-proposition */
  | { type: 'proposeTrade'; to: string; offerMoney: number; offerTiles: number[]; requestMoney: number; requestTiles: number[]; replaces?: number }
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

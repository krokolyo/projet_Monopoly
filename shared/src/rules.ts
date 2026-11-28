import type { BuyableTile, GameSettings, GameState, MapDef, Tile } from './types';

export const PLAYER_COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6b9d'];

export const DEFAULT_SETTINGS: GameSettings = {
  mapId: 'metropole',
  mode: 'classic',
  maxRounds: 30,
  maxPlayers: 6,
  startingCash: 1500,
  goSalary: 200,
  doubleRentOnSet: true,
  jackpot: false,
  auctions: true,
  noRentInJail: false,
  evenBuild: true,
  jailFine: 50,
  isPublic: true,
  customCards: [],
  onlyCustomCards: false,
};

export const AUCTION_DURATION_MS = 8000;
export const AUCTION_BID_EXTENSION_MS = 5000;

export function isBuyable(t: Tile): t is BuyableTile {
  return t.type === 'street' || t.type === 'station' || t.type === 'utility';
}

export function groupTiles(map: MapDef, group: string): number[] {
  const out: number[] = [];
  map.tiles.forEach((t, i) => { if (t.type === 'street' && t.group === group) out.push(i); });
  return out;
}

export function ownsFullGroup(state: GameState, map: MapDef, playerId: string, group: string): boolean {
  return groupTiles(map, group).every((i) => state.properties[i]?.owner === playerId);
}

export function countOwnedOfType(state: GameState, map: MapDef, playerId: string, type: 'station' | 'utility'): number {
  let n = 0;
  map.tiles.forEach((t, i) => {
    const p = state.properties[i];
    if (t.type === type && p?.owner === playerId && !p.mortgaged) n++;
  });
  return n;
}

/** Loyer dû en arrivant sur la case `index`. `diceSum` sert aux services publics. */
export function computeRent(state: GameState, map: MapDef, index: number, diceSum: number): number {
  const tile = map.tiles[index];
  const prop = state.properties[index];
  if (!prop || !prop.owner || prop.mortgaged) return 0;
  const owner = prop.owner;
  if (tile.type === 'street') {
    if (prop.houses > 0) return tile.rents[prop.houses];
    const full = ownsFullGroup(state, map, owner, tile.group);
    const anyMortgaged = groupTiles(map, tile.group).some((i) => state.properties[i]?.mortgaged);
    return tile.rents[0] * (full && !anyMortgaged && state.settings.doubleRentOnSet ? 2 : 1);
  }
  if (tile.type === 'station') {
    const n = countOwnedOfType(state, map, owner, 'station');
    return n > 0 ? map.stationBaseRent * 2 ** (n - 1) : 0;
  }
  if (tile.type === 'utility') {
    const n = countOwnedOfType(state, map, owner, 'utility');
    return diceSum * (n >= 2 ? 10 : 4);
  }
  return 0;
}

export function mortgageValue(t: BuyableTile): number {
  return Math.floor(t.price / 2);
}

export function unmortgageCost(t: BuyableTile): number {
  return Math.ceil(mortgageValue(t) * 1.1);
}

export function netWorth(state: GameState, map: MapDef, playerId: string): number {
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return 0;
  let total = p.money;
  map.tiles.forEach((t, i) => {
    const prop = state.properties[i];
    if (!isBuyable(t) || prop?.owner !== playerId) return;
    total += prop.mortgaged ? t.price - mortgageValue(t) : t.price;
    if (t.type === 'street') total += prop.houses * t.houseCost;
  });
  return total;
}

/** Position (ligne, colonne) 1-indexée d'une case sur la grille carrée du plateau. */
export function tileGridPosition(index: number, total: number): { row: number; col: number; side: 0 | 1 | 2 | 3 } {
  const s = total / 4;
  const g = s + 1;
  if (index <= s) return { row: g, col: g - index, side: 0 };
  if (index <= 2 * s) return { row: g - (index - s), col: 1, side: 1 };
  if (index <= 3 * s) return { row: 1, col: 1 + (index - 2 * s), side: 2 };
  return { row: 1 + (index - 3 * s), col: g, side: 3 };
}

export function jailIndex(map: MapDef): number {
  return map.tiles.length / 4;
}

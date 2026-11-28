/**
 * Simulation : des bots aléatoires jouent des centaines de parties pour détecter les plantages du moteur.
 * Lancer avec `npm run sim`.
 */
import { DEFAULT_SETTINGS, MAPS, isBuyable, type GameAction, type GameSettings } from '@monokgb/shared';
import { Game, GameError } from './game';

let seed = 12345;
const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
let clock = 0;
const now = () => clock;

function randomAction(g: Game, pid: string): GameAction {
  const s = g.state;
  const me = s.players.find((p) => p.id === pid)!;
  const tiles = Object.keys(s.properties).map(Number);
  const mine = tiles.filter((i) => s.properties[i].owner === pid);
  const r = rng();
  if (me.money < 0) {
    const m = mine.find((i) => !s.properties[i].mortgaged);
    if (r < 0.3) return { type: 'sell', tile: mine[Math.floor(rng() * mine.length)] ?? 0 };
    if (m !== undefined && r < 0.9) return { type: 'mortgage', tile: m };
    return { type: 'bankrupt' };
  }
  if (r < 0.1 && mine.length) return { type: 'build', tile: mine[Math.floor(rng() * mine.length)] };
  if (r < 0.12 && mine.length) return { type: 'unmortgage', tile: mine[Math.floor(rng() * mine.length)] };
  if (r < 0.14) {
    const other = s.players.find((p) => p.id !== pid && !p.bankrupt);
    if (other) {
      const theirs = tiles.filter((i) => s.properties[i].owner === other.id);
      return { type: 'proposeTrade', to: other.id, offerMoney: Math.floor(rng() * 50), offerTiles: mine.slice(0, 1), requestMoney: 0, requestTiles: theirs.slice(0, 1) };
    }
  }
  if (r < 0.16 && s.trades.some((t) => t.to === pid)) return { type: 'acceptTrade', id: s.trades.find((t) => t.to === pid)!.id };
  if (s.phase === 'buy') return rng() < 0.6 ? { type: 'buy' } : { type: 'decline' };
  if (s.phase === 'roll' && me.inJail && rng() < 0.3) return { type: 'payJail' };
  if (s.phase === 'roll' && me.inBank && me.pardonCards > 0 && rng() < 0.5) return { type: 'usePardon' };
  if (s.phase === 'roll') return { type: 'roll' };
  return { type: 'endTurn' };
}

function checkInvariants(g: Game) {
  const s = g.state;
  for (const [k, prop] of Object.entries(s.properties)) {
    const t = g.map.tiles[Number(k)];
    if (!isBuyable(t)) throw new Error('propriété sur une case non achetable');
    if (prop.houses < 0 || prop.houses > 5) throw new Error('nombre de maisons invalide');
    if (prop.houses > 0 && t.type !== 'street') throw new Error('maison hors terrain');
    if (prop.owner && s.players.find((p) => p.id === prop.owner)?.bankrupt) throw new Error('propriété à un joueur en faillite');
  }
  if (s.phase !== 'over' && s.players[s.turn].bankrupt) throw new Error('tour à un joueur en faillite');
  if (s.bankPot < 0) throw new Error('cagnotte de la Banque négative');
  if (!s.settings.bankCorner && (s.bankPot > 0 || s.players.some((p) => p.inBank))) throw new Error('Banque utilisée sans la règle');
  for (const p of s.players) {
    if (p.inBank && p.inJail) throw new Error('joueur à la fois en prison et à la Banque');
    if (p.inBank && p.position !== g.map.tiles.length / 2) throw new Error('joueur bloqué hors de la Banque');
  }
}

let games = 0, finished = 0, totalActions = 0;
const errors = new Map<string, number>();
for (const mapId of Object.keys(MAPS)) {
  for (let n = 2; n <= 8; n++) {
    for (let k = 0; k < 15; k++) {
      const settings: GameSettings = { ...DEFAULT_SETTINGS, mapId, mode: k % 3 === 0 ? 'rounds' : 'classic', jackpot: k % 2 === 0, auctions: k % 4 !== 0, bankCorner: k % 2 === 1, maxRounds: 40 };
      const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Bot${i}`, color: '#000', connected: true }));
      const g = new Game(players, settings, rng, now);
      games++;
      for (let step = 0; step < 6000 && g.state.phase !== 'over'; step++) {
        clock += 1000;
        if (g.state.phase === 'auction') {
          const a = g.state.auction!;
          const bidder = g.state.players.filter((p) => !p.bankrupt)[Math.floor(rng() * n)];
          if (bidder && rng() < 0.5) {
            try { g.apply(bidder.id, { type: 'bid', amount: a.highestBid + 10 }); } catch (e) { if (!(e instanceof GameError)) throw e; }
          } else g.finishAuction(a.id);
          continue;
        }
        // de temps en temps un joueur non actif agit (dettes, échanges)
        const actor = rng() < 0.15 ? g.state.players[Math.floor(rng() * n)] : g.current;
        if (actor.bankrupt) continue;
        try {
          g.apply(actor.id, randomAction(g, actor.id));
          totalActions++;
        } catch (e) {
          if (!(e instanceof GameError)) { console.error(`Crash map=${mapId} n=${n}`, e); process.exit(1); }
          errors.set(e.message, (errors.get(e.message) ?? 0) + 1);
        }
        checkInvariants(g);
      }
      if (g.state.phase === 'over') finished++;
    }
  }
}
console.log(`${games} parties simulées, ${finished} terminées, ${totalActions} actions valides.`);
console.log('Refus les plus fréquents :', [...errors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6));

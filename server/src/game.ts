import {
  AUCTION_BID_EXTENSION_MS, AUCTION_DURATION_MS, BANK_CARDS, DEFAULT_CARDS, bankIndex, taxAmount,
  computeRent, groupTiles, resolveMap, isBuyable, jailIndex, mortgageValue, netWorth, ownsFullGroup, unmortgageCost,
  type Card, type DeckId, type GameAction, type GameFx, type GameSettings, type GameState, type LobbyPlayer, type MapDef, type PlayerState, type Trade,
} from '@monokgb/shared';

export class GameError extends Error {}

const fail = (msg: string): never => { throw new GameError(msg); };

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Moteur de règles. Toute la logique vit ici, le serveur ne fait que relayer les actions.
 * L'état (`state`) est entièrement sérialisable et envoyé tel quel aux clients.
 */
export class Game {
  state: GameState;
  map: MapDef;
  private decks: Record<DeckId, Card[]>;
  private logId = 0;
  private tradeId = 0;
  private auctionId = 0;

  constructor(players: LobbyPlayer[], settings: GameSettings, private rng: () => number = Math.random, private now: () => number = Date.now) {
    this.map = resolveMap(settings);
    const order = shuffle(players, rng);
    const properties: GameState['properties'] = {};
    this.map.tiles.forEach((t, i) => { if (isBuyable(t)) properties[i] = { owner: null, houses: 0, mortgaged: false }; });

    const base = settings.onlyCustomCards && settings.customCards.length > 0 ? [] : DEFAULT_CARDS;
    const all = [...base, ...(settings.bankCorner ? BANK_CARDS : []), ...settings.customCards];
    this.decks = {
      chance: shuffle(all.filter((c) => c.deck === 'chance'), rng),
      chest: shuffle(all.filter((c) => c.deck === 'chest'), rng),
    };

    this.state = {
      mapId: this.map.id,
      settings,
      players: order.map<PlayerState>((p) => ({
        id: p.id, name: p.name, color: p.color, money: settings.startingCash, position: 0,
        inJail: false, jailTurns: 0, jailFreeCards: 0, inBank: false, bankTurns: 0, pardonCards: 0,
        bankrupt: false, connected: p.connected, debtTo: null,
      })),
      properties,
      turn: 0,
      phase: 'roll',
      dice: null,
      doublesCount: 0,
      rolledDouble: false,
      pendingBuy: null,
      auction: null,
      trades: [],
      log: [],
      jackpot: 0,
      bankPot: 0,
      round: 1,
      winner: null,
      lastCard: null,
    };
    this.log(`La partie commence sur ${this.map.name} ! ${this.current.name} joue en premier.`);
  }

  // ---------- Accesseurs ----------

  get current(): PlayerState {
    return this.state.players[this.state.turn];
  }

  player(id: string): PlayerState {
    return this.state.players.find((p) => p.id === id) ?? fail('Joueur inconnu');
  }

  private log(text: string, playerId?: string, fx?: GameFx) {
    this.state.log.push({ id: ++this.logId, text, playerId, ...(fx ? { fx } : {}) });
    if (this.state.log.length > 200) this.state.log.splice(0, this.state.log.length - 200);
  }

  private alive(): PlayerState[] {
    return this.state.players.filter((p) => !p.bankrupt);
  }

  // ---------- Point d'entrée ----------

  apply(playerId: string, action: GameAction): void {
    if (this.state.phase === 'over') fail('La partie est terminée');
    const me = this.player(playerId);
    if (me.bankrupt) fail('Vous avez fait faillite');
    const isTurn = this.current.id === playerId;
    const requireTurn = () => { if (!isTurn) fail("Ce n'est pas votre tour"); };
    const requireSolvent = () => { if (me.money < 0) fail('Remboursez vos dettes avant (vendez ou hypothéquez)'); };

    switch (action.type) {
      case 'roll':
        requireTurn(); requireSolvent();
        if (this.state.phase !== 'roll') fail('Vous ne pouvez pas lancer les dés maintenant');
        return this.roll();
      case 'buy':
        requireTurn();
        if (this.state.phase !== 'buy' || this.state.pendingBuy === null) fail('Rien à acheter');
        return this.buy();
      case 'decline':
        requireTurn();
        if (this.state.phase !== 'buy') fail('Rien à refuser');
        return this.decline();
      case 'bid':
        return this.bid(me, action.amount);
      case 'endTurn':
        requireTurn(); requireSolvent();
        if (this.state.phase !== 'end') fail('Vous ne pouvez pas finir le tour maintenant');
        return this.nextTurn();
      case 'build':
        return this.build(me, action.tile, isTurn);
      case 'sell':
        return this.sell(me, action.tile);
      case 'mortgage':
        return this.mortgage(me, action.tile);
      case 'unmortgage':
        return this.unmortgage(me, action.tile);
      case 'payJail':
        requireTurn();
        if (!me.inJail || this.state.phase !== 'roll') fail('Impossible maintenant');
        if (me.money < this.state.settings.jailFine) fail('Pas assez d\'argent');
        this.pay(me, null, this.state.settings.jailFine, true);
        me.inJail = false; me.jailTurns = 0;
        this.log(`${me.name} paie ${this.state.settings.jailFine} et sort de prison.`, me.id, { kind: 'jailOut' });
        return;
      case 'useJailCard':
        requireTurn();
        if (!me.inJail || this.state.phase !== 'roll' || me.jailFreeCards <= 0) fail('Impossible maintenant');
        me.jailFreeCards--; me.inJail = false; me.jailTurns = 0;
        this.log(`${me.name} utilise une carte « Sortie de prison ».`, me.id, { kind: 'jailOut' });
        return;
      case 'usePardon':
        requireTurn();
        if (!me.inBank || this.state.phase !== 'roll' || me.pardonCards <= 0) fail('Impossible maintenant');
        me.pardonCards--; me.inBank = false; me.bankTurns = 0;
        this.log(`${me.name} utilise une carte Pardon et quitte la Banque.`, me.id, { kind: 'bankOut' });
        return;
      case 'proposeTrade':
        return this.proposeTrade(me, action);
      case 'acceptTrade':
        return this.acceptTrade(me, action.id);
      case 'rejectTrade': {
        const t = this.state.trades.find((x) => x.id === action.id) ?? fail('Échange introuvable');
        if (t.to !== me.id && t.from !== me.id) fail('Pas votre échange');
        this.state.trades = this.state.trades.filter((x) => x.id !== t.id);
        this.log(`${me.name} ${t.from === me.id ? 'annule' : 'refuse'} un échange.`, me.id);
        return;
      }
      case 'bankrupt':
        return this.declareBankruptcy(me);
      default:
        fail('Action inconnue');
    }
  }

  // ---------- Déplacements ----------

  private roll() {
    const p = this.current;
    const d1 = 1 + Math.floor(this.rng() * 6);
    const d2 = 1 + Math.floor(this.rng() * 6);
    const double = d1 === d2;
    this.state.dice = [d1, d2];
    this.state.lastCard = null;
    this.log(`${p.name} lance ${d1} + ${d2}${double ? ' (double !)' : ''}.`, p.id, { kind: 'dice', dice: [d1, d2], double });

    if (p.inJail) {
      if (double) {
        p.inJail = false; p.jailTurns = 0;
        this.log(`${p.name} sort de prison grâce au double.`, p.id, { kind: 'jailOut' });
        this.state.rolledDouble = false; // pas de relance après une sortie de prison
        this.moveBy(p, d1 + d2);
      } else {
        p.jailTurns++;
        if (p.jailTurns >= 3) {
          this.pay(p, null, this.state.settings.jailFine, true);
          p.inJail = false; p.jailTurns = 0;
          this.log(`${p.name} paie ${this.state.settings.jailFine} après 3 tours et sort de prison.`, p.id, { kind: 'jailOut' });
          this.state.rolledDouble = false;
          this.moveBy(p, d1 + d2);
        } else {
          this.state.rolledDouble = false;
          this.state.phase = 'end';
        }
      }
      return;
    }

    if (p.inBank) {
      this.state.rolledDouble = false; // pas de relance en sortant de la Banque
      if (double || p.bankTurns + 1 >= 3) {
        p.inBank = false; p.bankTurns = 0;
        this.log(double ? `${p.name} fait un double et quitte la Banque.` : `${p.name} quitte la Banque après 3 tours.`, p.id, { kind: 'bankOut' });
        this.moveBy(p, d1 + d2);
      } else {
        p.bankTurns++;
        this.state.phase = 'end';
      }
      return;
    }

    if (double) {
      this.state.doublesCount++;
      if (this.state.doublesCount >= 3) {
        this.log(`${p.name} fait trois doubles d'affilée : direction la prison !`, p.id, { kind: 'jail' });
        this.sendToJail(p);
        return;
      }
    }
    this.state.rolledDouble = double;
    this.moveBy(p, d1 + d2);
  }

  private moveBy(p: PlayerState, steps: number) {
    const n = this.map.tiles.length;
    const target = ((p.position + steps) % n + n) % n;
    this.logMove(p, target, steps);
    if (steps > 0 && target < p.position) this.passGo(p);
    p.position = target;
    this.land(p);
  }

  private moveTo(p: PlayerState, target: number, collectGo = true) {
    const n = this.map.tiles.length;
    this.logMove(p, target, ((target - p.position) % n + n) % n);
    if (collectGo && target < p.position) this.passGo(p);
    else if (collectGo && target === 0 && p.position !== 0) this.passGo(p);
    p.position = target;
    this.land(p);
  }

  /** Effet de déplacement (non affiché dans le journal). */
  private logMove(p: PlayerState, to: number, steps: number) {
    this.state.log.push({ id: ++this.logId, text: '', playerId: p.id, fx: { kind: 'move', from: p.position, to, steps } });
  }

  private passGo(p: PlayerState) {
    p.money += this.state.settings.goSalary;
    const name = this.map.tiles[0].name;
    this.log(`${p.name} passe par la case ${name} et reçoit ${this.state.settings.goSalary}.`, p.id, { kind: 'go', amount: this.state.settings.goSalary });
  }

  private sendToJail(p: PlayerState) {
    const j = jailIndex(this.map);
    if (p.position !== j) this.logMove(p, j, 0);
    p.position = j;
    p.inJail = true;
    p.jailTurns = 0;
    this.state.rolledDouble = false;
    this.state.doublesCount = 0;
    if (this.current.id === p.id) this.state.phase = 'end';
  }

  private afterLanding() {
    this.state.phase = this.state.rolledDouble && !this.current.inJail ? 'roll' : 'end';
  }

  private land(p: PlayerState) {
    const i = p.position;
    const tile = this.map.tiles[i];
    switch (tile.type) {
      case 'street': case 'station': case 'utility': {
        const prop = this.state.properties[i];
        if (!prop.owner) {
          this.state.pendingBuy = i;
          this.state.phase = 'buy';
          return;
        }
        if (prop.owner !== p.id) {
          const owner = this.player(prop.owner);
          if (prop.mortgaged) {
            this.log(`${tile.name} est hypothéquée : pas de loyer.`);
          } else if (this.state.settings.noRentInJail && owner.inJail) {
            this.log(`${owner.name} est en prison : pas de loyer.`);
          } else if (this.state.settings.bankCorner && owner.inBank) {
            // Propriétaire bloqué à la Banque : le loyer alimente la cagnotte de la Banque
            const sum = this.state.dice ? this.state.dice[0] + this.state.dice[1] : 7;
            const rent = computeRent(this.state, this.map, i, sum);
            this.pay(p, null, rent);
            this.state.bankPot += rent;
            this.log(`${owner.name} est bloqué à la Banque : les ${rent} de loyer de ${p.name} vont dans la cagnotte (${this.state.bankPot}).`, p.id, { kind: 'bankRent', tile: i, amount: rent });
          } else {
            const sum = this.state.dice ? this.state.dice[0] + this.state.dice[1] : 7;
            const rent = computeRent(this.state, this.map, i, sum);
            this.pay(p, owner, rent);
            this.log(`${p.name} paie ${rent} de loyer à ${owner.name} (${tile.name}).`, p.id, { kind: 'rent', tile: i, amount: rent, to: owner.id });
          }
        }
        break;
      }
      case 'tax': {
        const amount = taxAmount(tile, p.money);
        this.pay(p, null, amount, true);
        this.log(`${p.name} paie ${amount}${tile.percent ? ` (${tile.percent} % de son solde)` : ''} — ${tile.name}.`, p.id, { kind: 'tax', amount });
        break;
      }
      case 'chance': case 'chest':
        this.drawCard(p, tile.type);
        return; // drawCard gère la suite
      case 'gotojail':
        this.log(`${p.name} va en prison !`, p.id, { kind: 'jail' });
        this.sendToJail(p);
        return;
      case 'parking':
        if (this.state.settings.bankCorner && i === bankIndex(this.map)) {
          this.enterBank(p);
          return;
        }
        if (this.state.settings.jackpot && this.state.jackpot > 0) {
          this.log(`${p.name} remporte la cagnotte de ${this.state.jackpot} !`, p.id, { kind: 'jackpot', amount: this.state.jackpot });
          p.money += this.state.jackpot;
          this.state.jackpot = 0;
        }
        break;
      default:
        break;
    }
    this.afterLanding();
  }

  /** Arrivée sur le coin Banque : encaisse la cagnotte, puis reste bloqué (comme en prison). */
  private enterBank(p: PlayerState) {
    const pot = this.state.bankPot;
    if (pot > 0) { p.money += pot; this.state.bankPot = 0; }
    p.inBank = true;
    p.bankTurns = 0;
    this.state.rolledDouble = false;
    this.state.doublesCount = 0;
    this.log(pot > 0
      ? `${p.name} entre à la Banque, encaisse la cagnotte de ${pot} et y reste bloqué.`
      : `${p.name} entre à la Banque (cagnotte vide) et y reste bloqué.`, p.id, { kind: 'bank', amount: pot });
    if (this.current.id === p.id) this.state.phase = 'end';
  }

  private drawCard(p: PlayerState, deck: DeckId) {
    const cards = this.decks[deck];
    if (cards.length === 0) { this.afterLanding(); return; }
    const card = cards.shift()!;
    if (card.effect.kind !== 'jailFree' && card.effect.kind !== 'pardon') cards.push(card); // cartes conservées par le joueur
    this.state.lastCard = { deck, text: card.text, playerId: p.id };
    this.log(`${p.name} pioche : « ${card.text} »`, p.id, { kind: 'card', deck, text: card.text });
    const e = card.effect;
    const others = this.alive().filter((x) => x.id !== p.id);
    switch (e.kind) {
      case 'money':
        if (e.amount >= 0) p.money += e.amount; else this.pay(p, null, -e.amount, true);
        break;
      case 'moveTo':
        return this.moveTo(p, Math.min(e.target, this.map.tiles.length - 1));
      case 'moveBy':
        return this.moveBy(p, e.steps);
      case 'nearest': {
        const n = this.map.tiles.length;
        for (let k = 1; k <= n; k++) {
          const idx = (p.position + k) % n;
          if (this.map.tiles[idx].type === e.tileType) return this.moveTo(p, idx);
        }
        break;
      }
      case 'jail':
        this.log(`${p.name} va en prison !`, p.id, { kind: 'jail' });
        this.sendToJail(p);
        return;
      case 'jailFree':
        p.jailFreeCards++;
        break;
      case 'pardon':
        p.pardonCards++;
        break;
      case 'payEach':
        for (const o of others) this.pay(p, o, e.amount);
        break;
      case 'collectEach':
        for (const o of others) this.pay(o, p, e.amount);
        break;
      case 'repairs': {
        let total = 0;
        for (const [k, prop] of Object.entries(this.state.properties)) {
          if (prop.owner !== p.id) continue;
          void k;
          total += prop.houses === 5 ? e.perHotel : prop.houses * e.perHouse;
        }
        if (total > 0) this.pay(p, null, total, true);
        break;
      }
    }
    this.afterLanding();
  }

  /** Transfert d'argent. Le solde peut devenir négatif : le joueur doit alors se renflouer ou faire faillite. */
  private pay(from: PlayerState, to: PlayerState | null, amount: number, toJackpot = false) {
    if (amount <= 0) return;
    from.money -= amount;
    if (to) to.money += amount;
    else if (toJackpot && this.state.settings.jackpot) {
      // Avec le coin Banque, il n'y a plus de Parc Gratuit : les taxes alimentent la cagnotte de la Banque
      if (this.state.settings.bankCorner) this.state.bankPot += amount;
      else this.state.jackpot += amount;
    }
    if (from.money < 0) {
      from.debtTo = to ? to.id : null;
      this.log(`${from.name} est à découvert (${from.money}) : vendez, hypothéquez ou déclarez faillite.`, from.id);
    }
  }

  // ---------- Achat et enchères ----------

  private buy() {
    const p = this.current;
    const i = this.state.pendingBuy!;
    const tile = this.map.tiles[i];
    if (!isBuyable(tile)) fail('Case non achetable');
    const t = tile as Extract<typeof tile, { price: number }>;
    if (p.money < t.price) fail('Pas assez d\'argent');
    p.money -= t.price;
    this.state.properties[i].owner = p.id;
    this.state.pendingBuy = null;
    this.log(`${p.name} achète ${t.name} pour ${t.price}.`, p.id, { kind: 'buy', tile: i, amount: t.price });
    this.afterLanding();
  }

  private decline() {
    const i = this.state.pendingBuy!;
    this.state.pendingBuy = null;
    if (this.state.settings.auctions && this.alive().length > 1) {
      this.state.auction = { id: ++this.auctionId, tile: i, highestBid: 0, highestBidder: null, endsAt: this.now() + AUCTION_DURATION_MS };
      this.state.phase = 'auction';
      this.log(`${this.map.tiles[i].name} est mis aux enchères !`, undefined, { kind: 'auction', tile: i });
    } else {
      this.afterLanding();
    }
  }

  private bid(p: PlayerState, amount: number) {
    const a = this.state.auction;
    if (this.state.phase !== 'auction' || !a) fail('Aucune enchère en cours');
    amount = Math.floor(amount);
    if (!(amount > a!.highestBid)) fail('L\'enchère doit dépasser la mise actuelle');
    if (amount > p.money) fail('Pas assez d\'argent');
    a!.highestBid = amount;
    a!.highestBidder = p.id;
    a!.endsAt = Math.max(a!.endsAt, this.now() + AUCTION_BID_EXTENSION_MS);
    this.log(`${p.name} enchérit à ${amount}.`, p.id);
  }

  /** Appelé par le serveur à l'expiration du minuteur. */
  finishAuction(auctionId: number): boolean {
    const a = this.state.auction;
    if (!a || a.id !== auctionId || this.state.phase !== 'auction') return false;
    const tile = this.map.tiles[a.tile];
    if (a.highestBidder) {
      const w = this.player(a.highestBidder);
      if (!w.bankrupt && w.money >= a.highestBid) {
        w.money -= a.highestBid;
        this.state.properties[a.tile].owner = w.id;
        this.log(`${w.name} remporte ${tile.name} pour ${a.highestBid}.`, w.id, { kind: 'buy', tile: a.tile, amount: a.highestBid });
      }
    } else {
      this.log(`Personne n'a enchéri sur ${tile.name}.`);
    }
    this.state.auction = null;
    this.afterLanding();
    return true;
  }

  // ---------- Gestion des propriétés ----------

  private ownedTile(p: PlayerState, i: number) {
    const tile = this.map.tiles[i];
    const prop = this.state.properties[i];
    if (!tile || !prop || !isBuyable(tile)) fail('Case invalide');
    if (prop.owner !== p.id) fail('Cette propriété ne vous appartient pas');
    return { tile: tile as Extract<typeof tile, { price: number }>, prop };
  }

  private build(p: PlayerState, i: number, isTurn: boolean) {
    if (!isTurn) fail('Vous ne pouvez construire que pendant votre tour');
    if (this.state.phase === 'auction') fail('Attendez la fin de l\'enchère');
    const { tile, prop } = this.ownedTile(p, i);
    if (tile.type !== 'street') fail('On ne construit que sur les terrains');
    const t = tile as Extract<typeof tile, { type: 'street' }>;
    if (!ownsFullGroup(this.state, this.map, p.id, t.group)) fail('Il faut posséder tout le groupe');
    const group = groupTiles(this.map, t.group);
    if (group.some((g) => this.state.properties[g].mortgaged)) fail('Un terrain du groupe est hypothéqué');
    if (prop.houses >= 5) fail('Déjà un hôtel');
    if (this.state.settings.evenBuild) {
      const min = Math.min(...group.map((g) => this.state.properties[g].houses));
      if (prop.houses > min) fail('Construisez de façon équilibrée sur le groupe');
    }
    if (p.money < t.houseCost) fail('Pas assez d\'argent');
    p.money -= t.houseCost;
    prop.houses++;
    this.log(`${p.name} construit ${prop.houses === 5 ? 'un hôtel' : 'une maison'} sur ${t.name}.`, p.id, { kind: 'build', tile: i, houses: prop.houses });
  }

  private sell(p: PlayerState, i: number) {
    const { tile, prop } = this.ownedTile(p, i);
    if (tile.type !== 'street' || prop.houses === 0) fail('Rien à vendre ici');
    const t = tile as Extract<typeof tile, { type: 'street' }>;
    if (this.state.settings.evenBuild) {
      const max = Math.max(...groupTiles(this.map, t.group).map((g) => this.state.properties[g].houses));
      if (prop.houses < max) fail('Vendez de façon équilibrée sur le groupe');
    }
    prop.houses--;
    const refund = Math.floor(t.houseCost / 2);
    p.money += refund;
    this.log(`${p.name} vend un bâtiment sur ${t.name} (+${refund}).`, p.id, { kind: 'sell', tile: i });
    this.checkDebtCleared(p);
  }

  private mortgage(p: PlayerState, i: number) {
    const { tile, prop } = this.ownedTile(p, i);
    if (prop.mortgaged) fail('Déjà hypothéquée');
    if (tile.type === 'street' && groupTiles(this.map, tile.group).some((g) => this.state.properties[g].houses > 0)) {
      fail('Vendez d\'abord les bâtiments du groupe');
    }
    prop.mortgaged = true;
    const v = mortgageValue(tile);
    p.money += v;
    this.log(`${p.name} hypothèque ${tile.name} (+${v}).`, p.id, { kind: 'mortgage', tile: i, on: true });
    this.checkDebtCleared(p);
  }

  private unmortgage(p: PlayerState, i: number) {
    const { tile, prop } = this.ownedTile(p, i);
    if (!prop.mortgaged) fail('Pas hypothéquée');
    const cost = unmortgageCost(tile);
    if (p.money < cost) fail('Pas assez d\'argent');
    p.money -= cost;
    prop.mortgaged = false;
    this.log(`${p.name} lève l'hypothèque de ${tile.name} (-${cost}).`, p.id, { kind: 'mortgage', tile: i, on: false });
  }

  private checkDebtCleared(p: PlayerState) {
    if (p.money >= 0 && p.debtTo !== null) p.debtTo = null;
  }

  // ---------- Échanges ----------

  private validateTradeSide(p: PlayerState, money: number, tiles: number[]) {
    if (!Number.isInteger(money) || money < 0) fail('Montant invalide');
    if (!Array.isArray(tiles) || tiles.some((i) => !Number.isInteger(i))) fail('Propriétés invalides');
    if (money > Math.max(0, p.money)) fail(`${p.name} n'a pas assez d'argent`);
    for (const i of tiles) {
      const prop = this.state.properties[i];
      const tile = this.map.tiles[i];
      if (!prop || prop.owner !== p.id) fail(`${tile?.name ?? 'Case'} n'appartient pas à ${p.name}`);
      if (tile.type === 'street' && groupTiles(this.map, tile.group).some((g) => this.state.properties[g].houses > 0)) {
        fail(`Vendez d'abord les bâtiments du groupe de ${tile.name}`);
      }
    }
  }

  private proposeTrade(me: PlayerState, a: Extract<GameAction, { type: 'proposeTrade' }>) {
    const other = this.player(a.to);
    if (other.id === me.id || other.bankrupt) fail('Partenaire invalide');
    const offerTiles = [...new Set(a.offerTiles)];
    const requestTiles = [...new Set(a.requestTiles)];
    if (!offerTiles.length && !requestTiles.length && !a.offerMoney && !a.requestMoney) fail('Échange vide');
    this.validateTradeSide(me, a.offerMoney, offerTiles);
    this.validateTradeSide(other, a.requestMoney, requestTiles);

    // Modification de sa propre proposition, ou contre-proposition à une offre reçue
    let replaced: Trade | undefined;
    if (a.replaces !== undefined) {
      replaced = this.state.trades.find((t) => t.id === a.replaces) ?? fail('Échange introuvable (déjà accepté ou annulé ?)');
      const edit = replaced.from === me.id && replaced.to === other.id;
      const counter = replaced.to === me.id && replaced.from === other.id;
      if (!edit && !counter) fail('Vous ne pouvez pas modifier cet échange');
    }
    const pending = this.state.trades.filter((t) => t.from === me.id && t.id !== replaced?.id).length;
    if (pending >= 3) fail('Trop d\'échanges en attente');
    if (replaced) this.state.trades = this.state.trades.filter((t) => t.id !== replaced!.id);
    this.state.trades.push({ id: ++this.tradeId, from: me.id, to: other.id, offerMoney: a.offerMoney, offerTiles, requestMoney: a.requestMoney, requestTiles });
    if (!replaced) this.log(`${me.name} propose un échange à ${other.name}.`, me.id);
    else if (replaced.from === me.id) this.log(`${me.name} modifie sa proposition d'échange à ${other.name}.`, me.id);
    else this.log(`${me.name} fait une contre-proposition à ${other.name}.`, me.id);
  }

  private acceptTrade(me: PlayerState, id: number) {
    const t = this.state.trades.find((x) => x.id === id) ?? fail('Échange introuvable');
    if (t.to !== me.id) fail('Cet échange ne vous est pas destiné');
    const from = this.player(t.from);
    this.validateTradeSide(from, t.offerMoney, t.offerTiles);
    this.validateTradeSide(me, t.requestMoney, t.requestTiles);
    from.money += t.requestMoney - t.offerMoney;
    me.money += t.offerMoney - t.requestMoney;
    for (const i of t.offerTiles) this.state.properties[i].owner = me.id;
    for (const i of t.requestTiles) this.state.properties[i].owner = from.id;
    this.state.trades = this.state.trades.filter((x) => x.id !== id);
    // invalide les autres échanges qui portaient sur ces cases
    const moved = new Set([...t.offerTiles, ...t.requestTiles]);
    this.state.trades = this.state.trades.filter((x) => ![...x.offerTiles, ...x.requestTiles].some((i) => moved.has(i)));
    this.log(`${me.name} accepte l'échange de ${from.name}.`, me.id, { kind: 'trade' });
    this.checkDebtCleared(me);
    this.checkDebtCleared(from);
  }

  // ---------- Faillite et fin de partie ----------

  private declareBankruptcy(p: PlayerState) {
    const creditor = p.debtTo ? this.state.players.find((x) => x.id === p.debtTo && !x.bankrupt) ?? null : null;
    this.log(`${p.name} fait faillite${creditor ? ` au profit de ${creditor.name}` : ''}.`, p.id, { kind: 'bankrupt' });
    for (const [k, prop] of Object.entries(this.state.properties)) {
      if (prop.owner !== p.id) continue;
      const i = Number(k);
      const tile = this.map.tiles[i];
      if (tile.type === 'street' && prop.houses > 0) {
        p.money += prop.houses * Math.floor(tile.houseCost / 2);
        prop.houses = 0;
      }
      if (creditor) {
        prop.owner = creditor.id;
      } else {
        prop.owner = null;
        prop.mortgaged = false;
      }
    }
    if (creditor && p.money > 0) creditor.money += p.money;
    if (creditor) { creditor.jailFreeCards += p.jailFreeCards; creditor.pardonCards += p.pardonCards; }
    p.money = 0;
    p.jailFreeCards = 0;
    p.pardonCards = 0;
    p.bankrupt = true;
    p.inJail = false;
    p.inBank = false;
    p.debtTo = null;
    this.state.trades = this.state.trades.filter((t) => t.from !== p.id && t.to !== p.id);
    if (this.state.auction?.highestBidder === p.id) {
      this.state.auction.highestBidder = null;
      this.state.auction.highestBid = 0;
    }

    if (this.checkWinner()) return;
    if (this.current.id === p.id) {
      this.state.auction = null;
      this.state.pendingBuy = null;
      this.nextTurn();
    }
  }

  /** Utilisé quand un joueur quitte ou reste déconnecté trop longtemps. */
  forfeit(playerId: string) {
    const p = this.state.players.find((x) => x.id === playerId);
    if (!p || p.bankrupt || this.state.phase === 'over') return;
    p.debtTo = null;
    this.declareBankruptcy(p);
  }

  private checkWinner(): boolean {
    const alive = this.alive();
    if (alive.length <= 1) {
      this.endGame(alive[0]?.id ?? null);
      return true;
    }
    return false;
  }

  private endGame(winnerId: string | null) {
    this.state.phase = 'over';
    this.state.winner = winnerId;
    this.state.auction = null;
    this.state.pendingBuy = null;
    const w = winnerId ? this.player(winnerId) : null;
    this.log(w ? `🏆 ${w.name} remporte la partie !` : 'Partie terminée.', w?.id, { kind: 'win' });
  }

  private nextTurn() {
    const n = this.state.players.length;
    let idx = this.state.turn;
    for (let k = 0; k < n; k++) {
      idx = (idx + 1) % n;
      if (idx === 0) this.state.round++;
      if (!this.state.players[idx].bankrupt) break;
    }
    if (this.state.settings.mode === 'rounds' && this.state.round > this.state.settings.maxRounds) {
      const ranking = this.alive().sort((a, b) => netWorth(this.state, this.map, b.id) - netWorth(this.state, this.map, a.id));
      this.log(`Limite de ${this.state.settings.maxRounds} tours atteinte : le plus riche l'emporte.`);
      this.endGame(ranking[0]?.id ?? null);
      return;
    }
    this.state.turn = idx;
    this.state.phase = 'roll';
    this.state.dice = null;
    this.state.doublesCount = 0;
    this.state.rolledDouble = false;
    this.state.pendingBuy = null;
    this.state.lastCard = null;
  }

  setConnected(playerId: string, connected: boolean) {
    const p = this.state.players.find((x) => x.id === playerId);
    if (p) p.connected = connected;
  }
}

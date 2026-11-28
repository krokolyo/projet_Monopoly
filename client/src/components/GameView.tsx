import { useEffect, useState } from 'react';
import {
  groupTiles, isBuyable, netWorth, ownsFullGroup, resolveMap,
  type GameAction, type GameState, type MapDef, type RoomView,
} from '@monokgb/shared';
import { call, socket } from '../net';
import { tileChipBackground } from '../flag';
import { useGameFx, type FxView } from '../useGameFx';
import Board from './Board';
import Dice from './Dice';
import TileModal from './TileModal';
import TradeModal, { type TradeMode } from './TradeModal';
import { Chat } from './Lobby';

interface Props {
  view: RoomView;
  me: string;
  onLeave: () => void;
  notify: (t: string) => void;
  clockOffset: number;
}

export default function GameView({ view, me, onLeave, notify, clockOffset }: Props) {
  const state = view.game!;
  const map = resolveMap(state.settings);
  const fx = useGameFx(state, me, map.tiles.length);
  const [tileOpen, setTileOpen] = useState<number | null>(null);
  const [tradeMode, setTradeMode] = useState<TradeMode | null>(null);
  const [tab, setTab] = useState<'log' | 'chat'>('log');
  const [highlight, setHighlight] = useState<string | null>(null);
  const cur = map.currency;

  const act = async (action: GameAction) => {
    const res = await call('game:action', action);
    if (!res.ok) notify(res.error ?? 'Action impossible');
    return res.ok;
  };

  const myPlayer = state.players.find((p) => p.id === me);
  const current = state.players[state.turn];
  const isMyTurn = current?.id === me && state.phase !== 'over';
  const incoming = state.trades.filter((t) => t.to === me);
  const outgoing = state.trades.filter((t) => t.from === me);
  const name = (id: string) => state.players.find((p) => p.id === id)?.name ?? '?';

  return (
    <div className="game">
      <div className="board-wrap">
        <Board map={map} state={state} fx={fx} me={me} highlight={highlight} onTileClick={setTileOpen}>
          <CenterPanel state={state} map={map} me={me} act={act} clockOffset={clockOffset} fx={fx}
            isHost={view.hostId === me} />
        </Board>
        {fx.confetti && <Confetti />}
      </div>

      <aside className="sidebar">
        <div className="sidebar-head">
          <h1 className="logo small">Mono<span>KGB</span></h1>
          <span className="muted small">{map.name} · Salon {view.code} · Tour {state.round}{state.settings.mode === 'rounds' ? `/${state.settings.maxRounds}` : ''}</span>
          <button className="btn small ghost" onClick={() => {
            if (state.phase === 'over' || myPlayer?.bankrupt || confirm('Quitter la partie ? Vous serez déclaré en faillite.')) onLeave();
          }}>Quitter</button>
        </div>

        <ul className="players">
          {state.players.map((p) => {
            const owned = map.tiles.map((t, i) => ({ t, i })).filter(({ t, i }) => isBuyable(t) && state.properties[i]?.owner === p.id);
            const money = fx.money[p.id] ?? p.money;
            return (
              <li key={p.id} style={{ ['--c' as string]: p.color }}
                className={`${p.id === current?.id && state.phase !== 'over' ? 'current' : ''} ${p.bankrupt ? 'bankrupt' : ''} ${highlight === p.id ? 'lit' : ''}`}
                onMouseEnter={() => setHighlight(p.id)} onMouseLeave={() => setHighlight(null)}
                onFocus={() => setHighlight(p.id)} onBlur={() => setHighlight(null)}>
                <div className="player-row">
                  <span className="avatar">{p.name.slice(0, 1).toUpperCase()}</span>
                  <div className="grow">
                    <div className="pname">
                      {p.name}{p.id === me && <span className="muted"> (vous)</span>}
                      {!p.connected && !p.bankrupt && <span className="pill warn">déconnecté</span>}
                      {(fx.jailed[p.id] ?? p.inJail) && <span className="pill">🔒 prison</span>}
                      {(fx.banked[p.id] ?? p.inBank) && <span className="pill gold">🏦 Banque</span>}
                      {p.jailFreeCards > 0 && <span className="pill" title="Cartes sortie de prison">🎟️×{p.jailFreeCards}</span>}
                      {p.pardonCards > 0 && <span className="pill" title="Cartes Pardon (sortie de la Banque)">🕊️×{p.pardonCards}</span>}
                    </div>
                    <div className="muted small">
                      {p.bankrupt ? 'Faillite' : <>Patrimoine {netWorth(state, map, p.id).toLocaleString('fr-FR')} {cur} · {owned.length} propriété{owned.length > 1 ? 's' : ''}</>}
                    </div>
                  </div>
                  <span className={`money ${money < 0 ? 'neg' : ''}`}>
                    {p.bankrupt ? '—' : `${money.toLocaleString('fr-FR')} ${cur}`}
                    {fx.floats.filter((f) => f.playerId === p.id).map((f) => (
                      <span key={f.id} className={`money-float side ${f.amount > 0 ? 'pos' : 'neg'}`}>{f.amount > 0 ? '+' : '−'}{Math.abs(f.amount)}</span>
                    ))}
                  </span>
                  {p.id !== me && !p.bankrupt && myPlayer && !myPlayer.bankrupt && state.phase !== 'over' && (
                    <button className="btn small" title="Proposer un échange" onClick={() => setTradeMode({ kind: 'new', other: p.id })}>⇄</button>
                  )}
                </div>
                {owned.length > 0 && (
                  <div className="prop-pips">
                    {owned.map(({ t, i }) => {
                      const prop = state.properties[i];
                      const full = t.type === 'street' && ownsFullGroup(state, map, p.id, t.group) && groupTiles(map, t.group).length > 1;
                      return (
                        <button key={i} className={`pip ${prop.mortgaged ? 'mortgaged' : ''} ${full ? 'full' : ''}`}
                          style={{ background: tileChipBackground(map, t) }} title={`${t.name}${prop.mortgaged ? ' (hypothéquée)' : ''}${prop.houses ? ` · ${prop.houses === 5 ? 'hôtel' : `${prop.houses} maison(s)`}` : ''}`}
                          onClick={() => setTileOpen(i)}>
                          {prop.houses > 0 && <b>{prop.houses === 5 ? 'H' : prop.houses}</b>}
                        </button>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {(incoming.length > 0 || outgoing.length > 0) && (
          <div className="trades">
            <h3>Échanges</h3>
            {incoming.map((t) => (
              <div key={t.id} className="trade incoming">
                <div><strong>{name(t.from)}</strong> vous propose :</div>
                <TradeSummary map={map} give={t.offerTiles} giveMoney={t.offerMoney} get={t.requestTiles} getMoney={t.requestMoney} />
                <div className="row">
                  <button className="btn primary small" onClick={() => act({ type: 'acceptTrade', id: t.id })}>Accepter</button>
                  <button className="btn small" onClick={() => setTradeMode({ kind: 'counter', trade: t })}>Contre-proposer</button>
                  <button className="btn small ghost" onClick={() => act({ type: 'rejectTrade', id: t.id })}>Refuser</button>
                </div>
              </div>
            ))}
            {outgoing.map((t) => (
              <div key={t.id} className="trade">
                <div>Proposé à <strong>{name(t.to)}</strong> :</div>
                <TradeSummary map={map} give={t.offerTiles} giveMoney={t.offerMoney} get={t.requestTiles} getMoney={t.requestMoney} youGive />
                <div className="row">
                  <button className="btn small" onClick={() => setTradeMode({ kind: 'edit', trade: t })}>Modifier</button>
                  <button className="btn small ghost" onClick={() => act({ type: 'rejectTrade', id: t.id })}>Annuler</button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="tabs">
          <button className={tab === 'log' ? 'on' : ''} onClick={() => setTab('log')}>Journal</button>
          <button className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>Chat {view.chat.length > 0 && `(${view.chat.length})`}</button>
        </div>
        {tab === 'log'
          ? <div className="log">{[...state.log].reverse().filter((l) => l.text).map((l) => {
              const color = state.players.find((p) => p.id === l.playerId)?.color;
              return <div key={l.id} className={l.fx ? `fx-${l.fx.kind}` : ''} style={color ? { borderLeftColor: color } : undefined}>{l.text}</div>;
            })}</div>
          : <Chat view={view} />}
      </aside>

      {tileOpen !== null && (
        <TileModal index={tileOpen} state={state} map={map} me={me} isMyTurn={isMyTurn} act={act} onClose={() => setTileOpen(null)} />
      )}
      {tradeMode && (
        <TradeModal state={state} map={map} me={me} mode={tradeMode} onClose={() => setTradeMode(null)}
          onSubmit={async (a) => {
            if (await act(a)) { notify(tradeMode.kind === 'new' ? 'Échange proposé' : 'Nouvelle proposition envoyée'); setTradeMode(null); }
          }} />
      )}
    </div>
  );
}

function CenterPanel({ state, map, me, act, clockOffset, isHost, fx }: {
  state: GameState; map: MapDef; me: string; act: (a: GameAction) => Promise<boolean>; clockOffset: number; isHost: boolean; fx: FxView;
}) {
  const current = state.players[state.turn];
  const myPlayer = state.players.find((p) => p.id === me);
  const isMyTurn = current.id === me && state.phase !== 'over';
  const cur = map.currency;
  const [, tick] = useState(0);
  useEffect(() => {
    if (state.phase !== 'auction') return;
    const t = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(t);
  }, [state.phase]);

  const pending = state.pendingBuy !== null ? map.tiles[state.pendingBuy] : null;
  const ready = isMyTurn && !fx.busy;

  // Raccourcis clavier : Espace / Entrée = action principale, A = acheter, R = refuser
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if (document.querySelector('.modal-back')) return;
      const key = e.key.toLowerCase();
      if (key === ' ' || key === 'enter') {
        if (state.phase === 'roll') { e.preventDefault(); act({ type: 'roll' }); }
        else if (state.phase === 'end') { e.preventDefault(); act({ type: 'endTurn' }); }
      }
      if (state.phase === 'buy' && key === 'a') act({ type: 'buy' });
      if (state.phase === 'buy' && key === 'r') act({ type: 'decline' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, state.phase, act]);

  if (state.phase === 'over' && !fx.busy) {
    const w = state.players.find((p) => p.id === state.winner);
    return (
      <div className="center-panel">
        <div className="logo board-logo">Mono<span>KGB</span></div>
        <div className="winner">🏆 {w ? `${w.name} gagne la partie !` : 'Partie terminée'}</div>
        {isHost
          ? <div className="row center">
              <button className="btn primary" onClick={() => call('room:start')}>Rejouer</button>
              <button className="btn" onClick={() => socket.emit('room:backToLobby')}>Retour au salon</button>
            </div>
          : <p className="muted">L'hôte peut relancer une partie.</p>}
      </div>
    );
  }

  const auction = state.auction;
  const card = fx.card;

  return (
    <div className="center-panel">
      <div className="logo board-logo">Mono<span>KGB</span></div>
      {state.settings.jackpot && state.jackpot > 0 && <div className="pill gold">💰 Cagnotte : {state.jackpot} {cur}</div>}
      {state.settings.bankCorner && <div className="pill gold">🏦 Cagnotte de la Banque : {state.bankPot.toLocaleString('fr-FR')} {cur}</div>}

      <Dice dice={fx.dice} rolling={fx.rolling} double={!!fx.dice && fx.dice[0] === fx.dice[1]} />

      <div className={`turn-label ${isMyTurn ? 'mine' : ''}`} style={{ ['--c' as string]: current.color }}>
        <span className="avatar">{current.name.slice(0, 1).toUpperCase()}</span>
        {isMyTurn ? 'À vous de jouer !' : `Au tour de ${current.name}`}
      </div>

      {fx.banner && (
        <div key={fx.banner.id} className={`fx-banner ${fx.banner.tone}`} style={fx.banner.color ? { ['--c' as string]: fx.banner.color } : undefined}>
          <span className="fx-icon">{fx.banner.icon}</span>{fx.banner.text}
        </div>
      )}

      {card && (
        <div key={card.id} className={`drawn-card ${card.deck}`}>
          <div className="drawn-card-inner">
            <div className="drawn-card-back">{card.deck === 'chance' ? '❓' : '🎁'}</div>
            <div className="drawn-card-front">
              <div className="deck-title">{map.deckNames[card.deck]}</div>
              {card.text}
            </div>
          </div>
        </div>
      )}

      {myPlayer && myPlayer.money < 0 && !myPlayer.bankrupt && (
        <div className="debt">
          Vous êtes à découvert de {-myPlayer.money} {cur}. Vendez des maisons ou hypothéquez (cliquez sur vos propriétés).
          <button className="btn danger small" onClick={() => { if (confirm('Déclarer faillite ?')) act({ type: 'bankrupt' }); }}>Déclarer faillite</button>
        </div>
      )}

      {state.phase === 'auction' && auction && !fx.busy && (
        <AuctionPanel state={state} map={map} me={me} act={act} clockOffset={clockOffset} />
      )}

      {ready && (
        <div className="actions">
          {state.phase === 'roll' && current.inJail && (
            <>
              <button className="btn" onClick={() => act({ type: 'payJail' })}>Payer {state.settings.jailFine} {cur}</button>
              {current.jailFreeCards > 0 && <button className="btn" onClick={() => act({ type: 'useJailCard' })}>Utiliser une carte</button>}
              <button className="btn primary" onClick={() => act({ type: 'roll' })}>Tenter un double ({3 - current.jailTurns} essai{3 - current.jailTurns > 1 ? 's' : ''})</button>
            </>
          )}
          {state.phase === 'roll' && current.inBank && (
            <>
              {current.pardonCards > 0 && <button className="btn" onClick={() => act({ type: 'usePardon' })}>🕊️ Utiliser une carte Pardon</button>}
              <button className="btn primary" onClick={() => act({ type: 'roll' })}>
                🏦 {current.bankTurns >= 2 ? 'Dernier tour à la Banque : lancer et sortir' : `Tenter un double (${3 - current.bankTurns} essai${3 - current.bankTurns > 1 ? 's' : ''})`}
              </button>
            </>
          )}
          {state.phase === 'roll' && !current.inJail && !current.inBank && (
            <button className="btn primary big pulse" onClick={() => act({ type: 'roll' })}>
              🎲 {state.rolledDouble ? 'Double ! Relancer les dés' : 'Lancer les dés'} <kbd>Espace</kbd>
            </button>
          )}
          {state.phase === 'buy' && pending && 'price' in pending && (
            <div className="buy-offer">
              <div className="buy-title">{pending.name} <strong>{pending.price} {cur}</strong></div>
              <div className="row">
                <button className="btn primary grow" disabled={current.money < pending.price} onClick={() => act({ type: 'buy' })}>
                  Acheter <kbd>A</kbd>
                </button>
                <button className="btn grow" onClick={() => act({ type: 'decline' })}>
                  {state.settings.auctions ? 'Enchères' : 'Refuser'} <kbd>R</kbd>
                </button>
              </div>
            </div>
          )}
          {state.phase === 'end' && (
            <button className="btn primary big" onClick={() => act({ type: 'endTurn' })}>Finir le tour <kbd>Espace</kbd></button>
          )}
        </div>
      )}
      {!isMyTurn && !fx.busy && state.phase === 'buy' && pending && <p className="muted">{current.name} réfléchit à acheter {pending.name}…</p>}
    </div>
  );
}

function AuctionPanel({ state, map, me, act, clockOffset }: {
  state: GameState; map: MapDef; me: string; act: (a: GameAction) => Promise<boolean>; clockOffset: number;
}) {
  const a = state.auction!;
  const tile = map.tiles[a.tile];
  const remaining = Math.max(0, Math.ceil((a.endsAt - (Date.now() + clockOffset)) / 1000));
  const myPlayer = state.players.find((p) => p.id === me);
  const leader = state.players.find((p) => p.id === a.highestBidder);
  const canBid = myPlayer && !myPlayer.bankrupt;
  return (
    <div className="auction">
      <div className="auction-title">🔨 Enchère : <strong>{tile.name}</strong> {'price' in tile && <span className="muted">(prix {tile.price})</span>}</div>
      <div className="auction-bid">
        {leader ? <><span style={{ color: leader.color }}>{leader.name}</span> : {a.highestBid} {map.currency}</> : 'Aucune offre'}
        <span className={`timer ${remaining <= 3 ? 'hurry' : ''}`}>{remaining}s</span>
      </div>
      {canBid && (
        <div className="row center">
          {[1, 10, 50, 100].map((inc) => (
            <button key={inc} className="btn small" disabled={a.highestBid + inc > myPlayer.money}
              onClick={() => act({ type: 'bid', amount: a.highestBid + inc })}>+{inc}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function TradeSummary({ map, give, giveMoney, get, getMoney, youGive }: { map: MapDef; give: number[]; giveMoney: number; get: number[]; getMoney: number; youGive?: boolean }) {
  const list = (tiles: number[], money: number) => [
    ...tiles.map((i) => map.tiles[i].name),
    ...(money > 0 ? [`${money.toLocaleString('fr-FR')} ${map.currency}`] : []),
  ].join(', ') || 'rien';
  return (
    <div className="trade-summary small">
      <div>{youGive ? 'Vous donnez' : 'Il/elle donne'} : {list(give, giveMoney)}</div>
      <div>{youGive ? 'Vous recevez' : 'Contre'} : {list(get, getMoney)}</div>
    </div>
  );
}

const CONFETTI_COLORS = ['#f4c542', '#e0383e', '#3498db', '#2ecc71', '#9b59b6', '#ff6b9d'];

function Confetti() {
  return (
    <div className="confetti" aria-hidden>
      {Array.from({ length: 60 }, (_, i) => (
        <i key={i} style={{
          left: `${(i * 37) % 100}%`,
          background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          animationDelay: `${(i % 12) * 0.15}s`,
          animationDuration: `${2.4 + (i % 5) * 0.4}s`,
        }} />
      ))}
    </div>
  );
}

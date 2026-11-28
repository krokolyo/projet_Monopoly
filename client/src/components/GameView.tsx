import { useEffect, useState } from 'react';
import { getMap, isBuyable, netWorth, type GameAction, type GameState, type MapDef, type RoomView } from '@monokgb/shared';
import { call, socket } from '../net';
import Board from './Board';
import TileModal from './TileModal';
import TradeModal from './TradeModal';
import { Chat } from './Lobby';

interface Props {
  view: RoomView;
  me: string;
  onLeave: () => void;
  notify: (t: string) => void;
  clockOffset: number;
}

const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

export default function GameView({ view, me, onLeave, notify, clockOffset }: Props) {
  const state = view.game!;
  const map = getMap(state.mapId);
  const [tileOpen, setTileOpen] = useState<number | null>(null);
  const [tradeWith, setTradeWith] = useState<string | null>(null);
  const [tab, setTab] = useState<'log' | 'chat'>('log');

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
        <Board map={map} state={state} onTileClick={setTileOpen}>
          <CenterPanel state={state} map={map} me={me} act={act} clockOffset={clockOffset}
            isHost={view.hostId === me} />
        </Board>
      </div>

      <aside className="sidebar">
        <div className="sidebar-head">
          <h1 className="logo small">Mono<span>KGB</span></h1>
          <span className="muted small">Salon {view.code} · Tour {state.round}{state.settings.mode === 'rounds' ? `/${state.settings.maxRounds}` : ''}</span>
          <button className="btn small ghost" onClick={() => {
            if (state.phase === 'over' || myPlayer?.bankrupt || confirm('Quitter la partie ? Vous serez déclaré en faillite.')) onLeave();
          }}>Quitter</button>
        </div>

        <ul className="players">
          {state.players.map((p) => (
            <li key={p.id} className={`${p.id === current?.id ? 'current' : ''} ${p.bankrupt ? 'bankrupt' : ''}`}>
              <span className="token-dot" style={{ background: p.color }} />
              <div className="grow">
                <div className="pname">
                  {p.name}{p.id === me && ' (vous)'}
                  {!p.connected && !p.bankrupt && <span className="pill warn">déconnecté</span>}
                  {p.inJail && <span className="pill">prison</span>}
                  {p.jailFreeCards > 0 && <span className="pill" title="Cartes sortie de prison">🎟️×{p.jailFreeCards}</span>}
                </div>
                <div className="muted small">
                  {p.bankrupt ? 'Faillite' : <>Patrimoine {netWorth(state, map, p.id).toLocaleString('fr-FR')}</>}
                </div>
              </div>
              <span className={`money ${p.money < 0 ? 'neg' : ''}`}>{p.bankrupt ? '—' : `${p.money.toLocaleString('fr-FR')} ₭`}</span>
              {p.id !== me && !p.bankrupt && myPlayer && !myPlayer.bankrupt && state.phase !== 'over' && (
                <button className="btn small" title="Proposer un échange" onClick={() => setTradeWith(p.id)}>⇄</button>
              )}
            </li>
          ))}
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
                  <button className="btn small ghost" onClick={() => act({ type: 'rejectTrade', id: t.id })}>Refuser</button>
                </div>
              </div>
            ))}
            {outgoing.map((t) => (
              <div key={t.id} className="trade">
                <div>Proposé à <strong>{name(t.to)}</strong> :</div>
                <TradeSummary map={map} give={t.offerTiles} giveMoney={t.offerMoney} get={t.requestTiles} getMoney={t.requestMoney} youGive />
                <button className="btn small ghost" onClick={() => act({ type: 'rejectTrade', id: t.id })}>Annuler</button>
              </div>
            ))}
          </div>
        )}

        <MyProperties state={state} map={map} me={me} onOpen={setTileOpen} />

        <div className="tabs">
          <button className={tab === 'log' ? 'on' : ''} onClick={() => setTab('log')}>Journal</button>
          <button className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>Chat {view.chat.length > 0 && `(${view.chat.length})`}</button>
        </div>
        {tab === 'log'
          ? <div className="log">{[...state.log].reverse().map((l) => {
              const color = state.players.find((p) => p.id === l.playerId)?.color;
              return <div key={l.id} style={color ? { borderLeftColor: color } : undefined}>{l.text}</div>;
            })}</div>
          : <Chat view={view} />}
      </aside>

      {tileOpen !== null && (
        <TileModal index={tileOpen} state={state} map={map} me={me} isMyTurn={isMyTurn} act={act} onClose={() => setTileOpen(null)} />
      )}
      {tradeWith && (
        <TradeModal state={state} map={map} me={me} other={tradeWith} onClose={() => setTradeWith(null)}
          onSubmit={async (a) => { if (await act(a)) { setTradeWith(null); notify('Échange proposé'); } }} />
      )}
    </div>
  );
}

function CenterPanel({ state, map, me, act, clockOffset, isHost }: {
  state: GameState; map: MapDef; me: string; act: (a: GameAction) => Promise<boolean>; clockOffset: number; isHost: boolean;
}) {
  const current = state.players[state.turn];
  const myPlayer = state.players.find((p) => p.id === me);
  const isMyTurn = current.id === me && state.phase !== 'over';
  const [, tick] = useState(0);
  useEffect(() => {
    if (state.phase !== 'auction') return;
    const t = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(t);
  }, [state.phase]);

  if (state.phase === 'over') {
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

  const pending = state.pendingBuy !== null ? map.tiles[state.pendingBuy] : null;
  const auction = state.auction;

  return (
    <div className="center-panel">
      <div className="logo board-logo">Mono<span>KGB</span></div>
      {state.settings.jackpot && state.jackpot > 0 && <div className="pill">Cagnotte : {state.jackpot} ₭</div>}
      <div className="dice">
        {state.dice ? state.dice.map((d, i) => <span key={i}>{DICE[d]}</span>) : <span className="muted dice-empty">⚀ ⚀</span>}
      </div>
      <div className="turn-label">
        <span className="token-dot" style={{ background: current.color }} />
        {isMyTurn ? 'À vous de jouer !' : `Au tour de ${current.name}`}
      </div>

      {state.lastCard && (
        <div className={`drawn-card ${state.lastCard.deck}`}>
          <div className="deck-title">{state.lastCard.deck === 'chance' ? 'Chance' : 'Trésor'}</div>
          {state.lastCard.text}
        </div>
      )}

      {myPlayer && myPlayer.money < 0 && !myPlayer.bankrupt && (
        <div className="debt">
          Vous êtes à découvert de {-myPlayer.money} ₭. Vendez des maisons ou hypothéquez (cliquez sur vos propriétés).
          <button className="btn danger small" onClick={() => { if (confirm('Déclarer faillite ?')) act({ type: 'bankrupt' }); }}>Déclarer faillite</button>
        </div>
      )}

      {state.phase === 'auction' && auction && (
        <AuctionPanel state={state} map={map} me={me} act={act} clockOffset={clockOffset} />
      )}

      {isMyTurn && (
        <div className="actions">
          {state.phase === 'roll' && current.inJail && (
            <>
              <button className="btn" onClick={() => act({ type: 'payJail' })}>Payer {state.settings.jailFine} ₭</button>
              {current.jailFreeCards > 0 && <button className="btn" onClick={() => act({ type: 'useJailCard' })}>Utiliser une carte</button>}
              <button className="btn primary" onClick={() => act({ type: 'roll' })}>Tenter un double ({3 - current.jailTurns} essai{3 - current.jailTurns > 1 ? 's' : ''})</button>
            </>
          )}
          {state.phase === 'roll' && !current.inJail && (
            <button className="btn primary big" onClick={() => act({ type: 'roll' })}>
              {state.rolledDouble ? 'Double ! Relancer les dés' : 'Lancer les dés'}
            </button>
          )}
          {state.phase === 'buy' && pending && 'price' in pending && (
            <>
              <button className="btn primary" disabled={current.money < pending.price} onClick={() => act({ type: 'buy' })}>
                Acheter {pending.name} ({pending.price} ₭)
              </button>
              <button className="btn" onClick={() => act({ type: 'decline' })}>{state.settings.auctions ? 'Mettre aux enchères' : 'Ne pas acheter'}</button>
            </>
          )}
          {state.phase === 'end' && (
            <button className="btn primary big" onClick={() => act({ type: 'endTurn' })}>Finir le tour</button>
          )}
        </div>
      )}
      {!isMyTurn && state.phase === 'buy' && pending && <p className="muted">{current.name} réfléchit à acheter {pending.name}…</p>}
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
      <div className="auction-title">Enchère : <strong>{tile.name}</strong> {'price' in tile && <span className="muted">(prix {tile.price})</span>}</div>
      <div className="auction-bid">
        {leader ? <><span style={{ color: leader.color }}>{leader.name}</span> : {a.highestBid} ₭</> : 'Aucune offre'}
        <span className="timer">{remaining}s</span>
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
    ...(money > 0 ? [`${money} ₭`] : []),
  ].join(', ') || 'rien';
  return (
    <div className="trade-summary small">
      <div>{youGive ? 'Vous donnez' : 'Il/elle donne'} : {list(give, giveMoney)}</div>
      <div>{youGive ? 'Vous recevez' : 'Contre'} : {list(get, getMoney)}</div>
    </div>
  );
}

function MyProperties({ state, map, me, onOpen }: { state: GameState; map: MapDef; me: string; onOpen: (i: number) => void }) {
  const mine = map.tiles.map((t, i) => ({ t, i })).filter(({ t, i }) => isBuyable(t) && state.properties[i]?.owner === me);
  if (mine.length === 0) return null;
  const color = (t: (typeof mine)[number]['t']) => (t.type === 'street' ? map.groups.find((g) => g.id === t.group)?.color : '#999');
  return (
    <div className="my-props">
      <h3>Mes propriétés ({mine.length})</h3>
      <div className="prop-chips">
        {mine.map(({ t, i }) => (
          <button key={i} className={`chip ${state.properties[i].mortgaged ? 'mortgaged' : ''}`} style={{ borderColor: color(t) }} onClick={() => onOpen(i)}>
            {t.name}{state.properties[i].houses > 0 && ` ${state.properties[i].houses === 5 ? '🏨' : `🏠${state.properties[i].houses}`}`}
          </button>
        ))}
      </div>
    </div>
  );
}

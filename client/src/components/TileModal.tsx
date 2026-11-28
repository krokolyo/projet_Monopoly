import {
  computeRent, isBuyable, taxAmount, mortgageValue, ownsFullGroup, unmortgageCost,
  type GameAction, type GameState, type MapDef,
} from '@monokgb/shared';
import { flagCss, tileGroup } from '../flag';
import Buildings from './Buildings';

interface Props {
  index: number;
  state: GameState;
  map: MapDef;
  me: string;
  isMyTurn: boolean;
  act: (a: GameAction) => Promise<boolean>;
  onClose: () => void;
}

export default function TileModal({ index, state, map, me, isMyTurn, act, onClose }: Props) {
  const tile = map.tiles[index];
  const prop = state.properties[index];
  const owner = state.players.find((p) => p.id === prop?.owner);
  const mine = prop?.owner === me;
  const group = tileGroup(map, tile);
  const cur = map.currency;
  const flagBg = flagCss(group);
  const headBg = flagBg ?? group?.color ?? '#333';

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal tile-modal" onClick={(e) => e.stopPropagation()}>
        <div className={`tile-head ${flagBg ? 'flagged' : ''}`} style={{ background: headBg }}>
          <div className="tile-head-label">
            {group && <div className="small">{group.name}</div>}
            <h2>{tile.name}</h2>
          </div>
          {owner && <div className="tile-head-owner" style={{ background: owner.color }}>{owner.name}</div>}
          {prop && prop.houses > 0 && <div className="tile-head-buildings"><Buildings houses={prop.houses} /></div>}
        </div>
        <div className="tile-content">
          {tile.type === 'street' && (
            <table className="rents">
              <tbody>
                <tr><td>Loyer terrain nu</td><td>{tile.rents[0]}</td></tr>
                {state.settings.doubleRentOnSet && <tr><td>Groupe complet</td><td>{tile.rents[0] * 2}</td></tr>}
                {[1, 2, 3, 4].map((h) => <tr key={h} className={prop?.houses === h ? 'on' : ''}><td>{h} maison{h > 1 ? 's' : ''}</td><td>{tile.rents[h]}</td></tr>)}
                <tr className={prop?.houses === 5 ? 'on' : ''}><td>Hôtel</td><td>{tile.rents[5]}</td></tr>
                <tr><td>Coût d'une maison</td><td>{tile.houseCost}</td></tr>
              </tbody>
            </table>
          )}
          {tile.type === 'station' && (
            <table className="rents"><tbody>
              {[1, 2, 3, 4].map((n) => <tr key={n}><td>{n} gare{n > 1 ? 's' : ''}</td><td>{map.stationBaseRent * 2 ** (n - 1)}</td></tr>)}
            </tbody></table>
          )}
          {tile.type === 'utility' && <p>Loyer : 4× les dés avec un service, 10× avec deux.</p>}
          {tile.type === 'tax' && (tile.percent
            ? <p>Payez <strong>{tile.percent} %</strong> de votre solde en vous arrêtant ici{me && state.players.find((p) => p.id === me) ? ` (soit ${taxAmount(tile, state.players.find((p) => p.id === me)!.money)} ${cur} pour vous actuellement)` : ''}.</p>
            : <p>Payez {tile.amount} {cur} en vous arrêtant ici.</p>)}
          {(tile.type === 'chance' || tile.type === 'chest') && <p>Piochez une carte {map.deckNames[tile.type]}.</p>}
          {tile.type === 'gotojail' && <p>Allez directement en prison, sans passer par la case Départ.</p>}
          {tile.type === 'jail' && <p>Simple visite… ou séjour. Sortie : double, amende de {state.settings.jailFine} {cur} ou carte.</p>}
          {tile.type === 'go' && <p>Recevez {state.settings.goSalary} {cur} à chaque passage.</p>}
          {tile.type === 'parking' && state.settings.bankCorner && (
            <>
              <p><strong>🏦 Banque.</strong> En vous arrêtant ici, vous encaissez la cagnotte puis restez bloqué jusqu'à 3 tours (sortie par un double ou une carte Pardon).</p>
              <p>Pendant votre blocage, les loyers que vous devriez toucher vont dans la cagnotte.</p>
              <p>Cagnotte actuelle : <strong>{state.bankPot.toLocaleString('fr-FR')} {cur}</strong></p>
            </>
          )}
          {tile.type === 'parking' && !state.settings.bankCorner && <p>{state.settings.jackpot ? `Cagnotte actuelle : ${state.jackpot} ${cur}` : 'Une pause bien méritée.'}</p>}

          {isBuyable(tile) && (
            <div className="tile-meta">
              <div>Prix : <strong>{tile.price} {cur}</strong> · Hypothèque : {mortgageValue(tile)} {cur}</div>
              <div>Propriétaire : {owner ? <strong style={{ color: owner.color }}>{owner.name}</strong> : 'Banque'}
                {prop?.mortgaged && <span className="pill warn">hypothéquée</span>}</div>
              {owner && !prop.mortgaged && tile.type !== 'utility' && <div>Loyer actuel : <strong>{computeRent(state, map, index, 7)} {cur}</strong></div>}
            </div>
          )}

          {mine && isBuyable(tile) && (
            <div className="row wrap">
              {tile.type === 'street' && (
                <>
                  <button className="btn primary small" disabled={!isMyTurn || prop.houses >= 5 || !ownsFullGroup(state, map, me, tile.group)}
                    title={!isMyTurn ? 'Seulement pendant votre tour' : undefined}
                    onClick={() => act({ type: 'build', tile: index })}>
                    Construire ({tile.houseCost})
                  </button>
                  <button className="btn small" disabled={prop.houses === 0} onClick={() => act({ type: 'sell', tile: index })}>
                    Vendre (+{Math.floor(tile.houseCost / 2)})
                  </button>
                </>
              )}
              {!prop.mortgaged
                ? <button className="btn small" disabled={prop.houses > 0} onClick={() => act({ type: 'mortgage', tile: index })}>Hypothéquer (+{mortgageValue(tile)})</button>
                : <button className="btn small" onClick={() => act({ type: 'unmortgage', tile: index })}>Lever l'hypothèque (-{unmortgageCost(tile)})</button>}
            </div>
          )}
        </div>
        <button className="btn ghost close" onClick={onClose}>Fermer</button>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { groupTiles, isBuyable, type GameAction, type GameState, type MapDef } from '@monokgb/shared';

interface Props {
  state: GameState;
  map: MapDef;
  me: string;
  other: string;
  onClose: () => void;
  onSubmit: (a: GameAction) => void;
}

export default function TradeModal({ state, map, me, other, onClose, onSubmit }: Props) {
  const [offerTiles, setOfferTiles] = useState<number[]>([]);
  const [requestTiles, setRequestTiles] = useState<number[]>([]);
  const [offerMoney, setOfferMoney] = useState(0);
  const [requestMoney, setRequestMoney] = useState(0);
  const meP = state.players.find((p) => p.id === me)!;
  const otherP = state.players.find((p) => p.id === other)!;

  const tradeable = (pid: string) => map.tiles
    .map((t, i) => ({ t, i }))
    .filter(({ t, i }) => isBuyable(t) && state.properties[i]?.owner === pid)
    .map(({ t, i }) => ({
      t, i,
      blocked: t.type === 'street' && groupTiles(map, t.group).some((g) => state.properties[g].houses > 0),
    }));

  const toggle = (list: number[], set: (v: number[]) => void, i: number) =>
    set(list.includes(i) ? list.filter((x) => x !== i) : [...list, i]);

  const color = (i: number) => {
    const t = map.tiles[i];
    return t.type === 'street' ? map.groups.find((g) => g.id === t.group)?.color : '#999';
  };

  const column = (pid: string, selected: number[], set: (v: number[]) => void, money: number, setMoney: (v: number) => void, max: number) => (
    <div className="trade-col">
      {tradeable(pid).length === 0 && <p className="muted small">Aucune propriété</p>}
      {tradeable(pid).map(({ t, i, blocked }) => (
        <label key={i} className={`trade-item ${blocked ? 'blocked' : ''}`} title={blocked ? 'Vendez d\'abord les bâtiments du groupe' : undefined}>
          <input type="checkbox" disabled={blocked} checked={selected.includes(i)} onChange={() => toggle(selected, set, i)} />
          <span className="swatch-mini" style={{ background: color(i) }} />
          {t.name}{state.properties[i].mortgaged && ' (H)'}
        </label>
      ))}
      <label className="field">
        <span>Argent (max {Math.max(0, max)})</span>
        <input type="number" min={0} max={Math.max(0, max)} value={money} onChange={(e) => setMoney(Math.max(0, Math.floor(Number(e.target.value) || 0)))} />
      </label>
    </div>
  );

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal trade-modal" onClick={(e) => e.stopPropagation()}>
        <h2>Échange avec <span style={{ color: otherP.color }}>{otherP.name}</span></h2>
        <div className="trade-cols">
          <div>
            <h3>Vous donnez</h3>
            {column(me, offerTiles, setOfferTiles, offerMoney, setOfferMoney, meP.money)}
          </div>
          <div>
            <h3>Vous demandez</h3>
            {column(other, requestTiles, setRequestTiles, requestMoney, setRequestMoney, otherP.money)}
          </div>
        </div>
        <div className="row end">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary"
            disabled={!offerTiles.length && !requestTiles.length && !offerMoney && !requestMoney}
            onClick={() => onSubmit({ type: 'proposeTrade', to: other, offerTiles, requestTiles, offerMoney, requestMoney })}>
            Proposer
          </button>
        </div>
      </div>
    </div>
  );
}

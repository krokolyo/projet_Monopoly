import { useState } from 'react';
import { groupTiles, isBuyable, type GameAction, type GameState, type MapDef, type Trade } from '@monokgb/shared';
import { tileChipBackground } from '../flag';

export type TradeMode =
  | { kind: 'new'; other: string }
  /** Modifier sa propre proposition */
  | { kind: 'edit'; trade: Trade }
  /** Répondre à une proposition reçue par une contre-proposition */
  | { kind: 'counter'; trade: Trade };

interface Props {
  state: GameState;
  map: MapDef;
  me: string;
  mode: TradeMode;
  onClose: () => void;
  onSubmit: (a: GameAction) => void;
}

/** Valeurs de départ : en contre-proposition, les deux côtés de l'offre reçue sont inversés. */
function initialValues(mode: TradeMode) {
  if (mode.kind === 'edit') {
    const t = mode.trade;
    return { other: t.to, offerTiles: t.offerTiles, offerMoney: t.offerMoney, requestTiles: t.requestTiles, requestMoney: t.requestMoney };
  }
  if (mode.kind === 'counter') {
    const t = mode.trade;
    return { other: t.from, offerTiles: t.requestTiles, offerMoney: t.requestMoney, requestTiles: t.offerTiles, requestMoney: t.offerMoney };
  }
  return { other: mode.other, offerTiles: [], offerMoney: 0, requestTiles: [], requestMoney: 0 };
}

export default function TradeModal({ state, map, me, mode, onClose, onSubmit }: Props) {
  const init = initialValues(mode);
  const other = init.other;
  const [offerTiles, setOfferTiles] = useState<number[]>(init.offerTiles);
  const [requestTiles, setRequestTiles] = useState<number[]>(init.requestTiles);
  const [offerMoney, setOfferMoney] = useState(init.offerMoney);
  const [requestMoney, setRequestMoney] = useState(init.requestMoney);
  const meP = state.players.find((p) => p.id === me)!;
  const otherP = state.players.find((p) => p.id === other)!;
  const cur = map.currency;

  const tradeable = (pid: string) => map.tiles
    .map((t, i) => ({ t, i }))
    .filter(({ t, i }) => isBuyable(t) && state.properties[i]?.owner === pid)
    .map(({ t, i }) => ({
      t, i,
      blocked: t.type === 'street' && groupTiles(map, t.group).some((g) => state.properties[g].houses > 0),
    }));

  const toggle = (list: number[], set: (v: number[]) => void, i: number) =>
    set(list.includes(i) ? list.filter((x) => x !== i) : [...list, i]);

  const offerMax = Math.max(0, meP.money);
  const requestMax = Math.max(0, otherP.money);
  const tooMuch = offerMoney > offerMax || requestMoney > requestMax;
  const empty = !offerTiles.length && !requestTiles.length && !offerMoney && !requestMoney;

  const column = (pid: string, selected: number[], set: (v: number[]) => void, money: number, setMoney: (v: number) => void, max: number) => (
    <div className="trade-col">
      {tradeable(pid).length === 0 && <p className="muted small">Aucune propriété</p>}
      {tradeable(pid).map(({ t, i, blocked }) => (
        <label key={i} className={`trade-item ${blocked ? 'blocked' : ''} ${selected.includes(i) ? 'on' : ''}`} title={blocked ? 'Vendez d\'abord les bâtiments du groupe' : undefined}>
          <input type="checkbox" disabled={blocked} checked={selected.includes(i)} onChange={() => toggle(selected, set, i)} />
          <span className="swatch-mini" style={{ background: tileChipBackground(map, map.tiles[i]) }} />
          {t.name}{state.properties[i].mortgaged && ' (H)'}
        </label>
      ))}
      <MoneyInput label={`Argent (max ${max.toLocaleString('fr-FR')} ${cur})`} value={money} max={max} currency={cur} onChange={setMoney} />
    </div>
  );

  const title = mode.kind === 'edit' ? 'Modifier la proposition à' : mode.kind === 'counter' ? 'Contre-proposition à' : 'Échange avec';

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal trade-modal" onClick={(e) => e.stopPropagation()}>
        <h2>{title} <span style={{ color: otherP.color }}>{otherP.name}</span></h2>
        <div className="trade-cols">
          <div>
            <h3>Vous donnez</h3>
            {column(me, offerTiles, setOfferTiles, offerMoney, setOfferMoney, offerMax)}
          </div>
          <div>
            <h3>Vous demandez</h3>
            {column(other, requestTiles, setRequestTiles, requestMoney, setRequestMoney, requestMax)}
          </div>
        </div>
        <div className="row end">
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={empty || tooMuch}
            onClick={() => onSubmit({
              type: 'proposeTrade', to: other, offerTiles, requestTiles, offerMoney, requestMoney,
              ...(mode.kind !== 'new' ? { replaces: mode.trade.id } : {}),
            })}>
            {mode.kind === 'new' ? 'Proposer' : 'Envoyer la nouvelle proposition'}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Saisie d'un montant : le champ peut être vidé (pas de « 0 » collé devant la saisie),
 * seuls les chiffres sont acceptés, et le dépassement du maximum est signalé.
 */
function MoneyInput({ label, value, max, currency, onChange }: { label: string; value: number; max: number; currency: string; onChange: (v: number) => void }) {
  const [text, setText] = useState(value ? String(value) : '');
  const set = (t: string) => {
    const digits = t.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 7);
    setText(digits);
    onChange(digits ? Number(digits) : 0);
  };
  const over = value > max;
  return (
    <label className="field money-field">
      <span>{label}</span>
      <div className="row money-input">
        <input inputMode="numeric" placeholder="0" value={text} className={over ? 'invalid' : ''}
          onChange={(e) => set(e.target.value)} onFocus={(e) => e.target.select()} />
        <span className="muted">{currency}</span>
        {[50, 100].map((inc) => (
          <button key={inc} type="button" className="btn small" onClick={() => set(String(Math.min(max, value + inc)))}>+{inc}</button>
        ))}
        <button type="button" className="btn small" onClick={() => set(String(max))}>Max</button>
        {value > 0 && <button type="button" className="btn small ghost" onClick={() => set('')}>✕</button>}
      </div>
      {over && <span className="field-error">Dépasse le solde disponible</span>}
    </label>
  );
}

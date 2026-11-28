import type { CSSProperties, ReactNode } from 'react';
import {
  CORNER_RATIO, groupTiles, ownsFullGroup, tileCenter, tileGridPosition,
  type GameState, type MapDef, type PlayerState, type Tile,
} from '@monokgb/shared';
import { flagCss, tileGroup } from '../flag';
import type { FxView } from '../useGameFx';
import Buildings from './Buildings';

interface Props {
  map: MapDef;
  state?: GameState;
  /** État affiché (animé). Sans lui, les positions du serveur sont utilisées. */
  fx?: FxView;
  me?: string;
  /** Joueur dont les propriétés sont mises en avant (survol de la liste des joueurs) */
  highlight?: string | null;
  /** Règle du coin Banque (aperçu du salon, sans partie en cours) */
  bankCorner?: boolean;
  /** Case sélectionnée (éditeur) */
  selected?: number | null;
  onTileClick?: (i: number) => void;
  children?: ReactNode;
}

const ICONS: Partial<Record<Tile['type'], string>> = {
  go: '🏁', jail: '🔒', parking: '🌴', gotojail: '🚔', chance: '❓', chest: '🎁', tax: '🧾', station: '✈️', utility: '⚡',
};

/** Les gares deviennent des aéroports quand leur nom l'indique ou qu'elles sont rattachées à un pays. */
const isAirport = (t: Tile) => t.type === 'station' && (!!t.group || /a[ée]roport|airport|hydravion/i.test(t.name));

export default function Board({ map, state, fx, me, highlight, selected, onTileClick, children, bankCorner }: Props) {
  const n = map.tiles.length;
  const g = n / 4 + 1;
  const players = state?.players.filter((p) => !p.bankrupt) ?? [];
  const jail = n / 4;
  const bank = state?.settings.bankCorner ?? bankCorner ? n / 2 : -1;
  const playerOf = (pid: string | null | undefined) => state?.players.find((p) => p.id === pid);

  return (
    <div className="board" style={{
      gridTemplateColumns: `${CORNER_RATIO}fr repeat(${g - 2}, 1fr) ${CORNER_RATIO}fr`,
      gridTemplateRows: `${CORNER_RATIO}fr repeat(${g - 2}, 1fr) ${CORNER_RATIO}fr`,
      ['--cells' as string]: g,
    }}>
      {map.tiles.map((t, i) => {
        const { row, col, side } = tileGridPosition(i, n);
        const corner = i % (n / 4) === 0;
        const prop = state?.properties[i];
        const owner = playerOf(prop?.owner);
        const group = tileGroup(map, t);
        // Seuls les terrains portent le drapeau : les aéroports ont leur propre visuel
        const flagBg = t.type === 'street' ? flagCss(group) : null;
        const airport = isAirport(t);
        const monopoly = !!(state && owner && t.type === 'street' && ownsFullGroup(state, map, owner.id, t.group)
          && groupTiles(map, t.group).length > 1);
        const flash = fx?.flashes[i];
        const dim = highlight ? owner?.id !== highlight : false;
        const classes = [
          'tile', `side-${side}`, t.type,
          corner && 'corner',
          airport && 'airport',
          i === bank && 'bank',
          flagBg && 'flagged',
          owner && 'owned',
          owner && owner.id === me && 'mine',
          monopoly && 'monopoly',
          prop?.mortgaged && 'mortgaged',
          highlight && !dim && 'lit',
          dim && 'dimmed',
          selected === i && 'selected',
          flash && `flash-${flash.kind}`,
        ].filter(Boolean).join(' ');
        const style: CSSProperties = { gridRow: row, gridColumn: col };
        if (owner) (style as Record<string, string>)['--owner'] = owner.color;
        if (flash?.color) (style as Record<string, string>)['--flash'] = flash.color;
        if (flagBg) (style as Record<string, string>)['--flag-bg'] = flagBg;
        const isJail = i === jail && t.type === 'jail';
        const isBank = i === bank;

        return (
          <button key={flash ? `${i}-${flash.id}` : i} type="button" className={classes} style={style}
            onClick={() => onTileClick?.(i)} title={tileTitle(t, owner)}>
            {t.type === 'street' && !flagBg && <span className="band" style={{ background: group?.color ?? '#888' }} />}
            {isJail ? <JailCorner name={t.name} row={row} col={col} />
              : isBank ? <BankCorner pot={state?.bankPot ?? 0} currency={map.currency} />
              : (
              <span className="tile-body">
                {flagBg && <span className="tile-flag" style={{ background: flagBg }} title={group?.name} />}
                {airport ? <AirportLogo />
                  : t.type !== 'street' && <span className="tile-icon">{t.type === 'station' ? '🚆' : ICONS[t.type]}</span>}
                <span className="tile-name">{t.name}</span>
                {'price' in t && !owner && <span className="tile-price">{t.price}{map.currency}</span>}
                {t.type === 'tax' && <span className="tile-price">{t.percent ? `−${t.percent} %` : `−${t.amount}${map.currency}`}</span>}
              </span>
            )}
            {prop && prop.houses > 0 && <Buildings houses={prop.houses} />}
            {owner && <span className="owner-frame" />}
            {owner && (
              <span className="owner-badge" title={`Propriété de ${owner.name}`}>
                {monopoly ? '★' : owner.name.slice(0, 1).toUpperCase()}
              </span>
            )}
          </button>
        );
      })}

      <div className="board-center" style={{ gridRow: `2 / ${g}`, gridColumn: `2 / ${g}` }}>
        {children ?? <div className="logo board-logo">Mono<span>KGB</span></div>}
      </div>

      {state && <Tokens players={players} total={n} jail={jail} fx={fx} current={state.phase !== 'over' ? state.players[state.turn]?.id : undefined} />}
    </div>
  );
}

function tileTitle(t: Tile, owner?: PlayerState) {
  return owner ? `${t.name} — ${owner.name}` : t.name;
}

/** Logo d'aéroport (pictogramme avion, style signalétique). */
function AirportLogo() {
  return (
    <span className="airport-logo" aria-hidden>
      <svg viewBox="0 0 24 24">
        <path fill="currentColor" d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
      </svg>
    </span>
  );
}

/** Coin Banque : coffre-fort et cagnotte en cours. */
function BankCorner({ pot, currency }: { pot: number; currency: string }) {
  return (
    <span className="tile-body bank-body">
      <span className="tile-icon">🏦</span>
      <span className="tile-name">Banque</span>
      <span className={`bank-pot ${pot > 0 ? 'full' : ''}`}>{pot.toLocaleString('fr-FR')} {currency}</span>
    </span>
  );
}

/**
 * Case Prison coupée en deux : la cellule (vers le centre du plateau) et la bande « Simple visite »
 * le long des bords extérieurs.
 */
function JailCorner({ name, row, col }: { name: string; row: number; col: number }) {
  const cell: CSSProperties = { [row === 1 ? 'bottom' : 'top']: 0, [col === 1 ? 'right' : 'left']: 0 };
  const visit: CSSProperties = { [row === 1 ? 'top' : 'bottom']: '3%' };
  return (
    <>
      <span className="jail-visit" style={visit}>Simple visite</span>
      <span className="jail-cell" style={cell}>
        <span className="jail-bars" />
        <span className="jail-label">🔒 {name}</span>
      </span>
    </>
  );
}

/** Position d'un pion : centre de sa case, ou zone « cellule » / « visite » sur la case Prison. */
function tokenSpot(pos: number, total: number, jail: number, jailed: boolean, k: number, count: number) {
  const { x, y } = tileCenter(pos, total);
  if (pos === jail) {
    const g = total / 4 + 1;
    const w = (CORNER_RATIO / (2 * CORNER_RATIO + g - 2)) * 100; // largeur du coin en %
    const dx = x < 50 ? 1 : -1;
    const dy = y < 50 ? 1 : -1;
    if (jailed) {
      const a = (k / count) * Math.PI * 2;
      const r = count > 1 ? w * 0.12 : 0;
      return { x: x + dx * w * 0.19 + Math.cos(a) * r, y: y + dy * w * 0.19 + Math.sin(a) * r };
    }
    // Simple visite : les pions s'alignent le long des deux bords extérieurs
    const ox = x - dx * w * 0.33;
    const oy = y - dy * w * 0.33;
    const step = Math.ceil(k / 2) * w * 0.22;
    return k % 2 === 0 ? { x: ox + dx * step, y: oy } : { x: ox, y: oy + dy * step };
  }
  // Plusieurs pions sur une case : disposition en petit cercle
  const spread = count > 1 ? 1.6 : 0;
  const angle = (k / count) * Math.PI * 2 - Math.PI / 2;
  return { x: x + Math.cos(angle) * spread, y: y + Math.sin(angle) * spread };
}

/** Pions en surimpression, positionnés au centre des cases pour pouvoir glisser d'une case à l'autre. */
function Tokens({ players, total, jail, fx, current }: { players: PlayerState[]; total: number; jail: number; fx?: FxView; current?: string }) {
  const pos = (p: PlayerState) => fx?.positions[p.id] ?? p.position;
  // Regroupement par zone : sur la Prison, prisonniers et visiteurs sont séparés
  const jailed = (p: PlayerState) => fx?.jailed[p.id] ?? p.inJail;
  const banked = (p: PlayerState) => fx?.banked[p.id] ?? p.inBank;
  const zone = (p: PlayerState) => (pos(p) === jail ? `${jail}-${jailed(p) ? 'cell' : 'visit'}` : String(pos(p)));
  const byZone = new Map<string, PlayerState[]>();
  for (const p of players) byZone.set(zone(p), [...(byZone.get(zone(p)) ?? []), p]);

  return (
    <div className="token-layer" aria-hidden>
      {players.map((p) => {
        const here = byZone.get(zone(p))!;
        const { x, y } = tokenSpot(pos(p), total, jail, jailed(p), here.indexOf(p), here.length);
        const style = {
          left: `${x}%`,
          top: `${y}%`,
          ['--c' as string]: p.color,
        } as CSSProperties;
        const floats = fx?.floats.filter((f) => f.playerId === p.id) ?? [];
        return (
          <div key={p.id} className={`token ${p.id === current ? 'current' : ''} ${jailed(p) ? 'jailed' : ''} ${banked(p) ? 'banked' : ''} ${fx?.teleport[p.id] ? 'teleport' : ''}`} style={style}>
            <span key={fx?.hops[p.id] ?? 0} className="token-inner">{p.name.slice(0, 1).toUpperCase()}</span>
            {floats.map((f) => (
              <span key={f.id} className={`money-float ${f.amount > 0 ? 'pos' : 'neg'}`}>
                {f.amount > 0 ? '+' : '−'}{Math.abs(f.amount)}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

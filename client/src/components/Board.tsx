import type { ReactNode } from 'react';
import { tileGridPosition, type GameState, type MapDef, type Tile } from '@monokgb/shared';

interface Props {
  map: MapDef;
  state?: GameState;
  onTileClick?: (i: number) => void;
  children?: ReactNode;
}

const ICONS: Partial<Record<Tile['type'], string>> = {
  go: '➜', jail: '🔒', parking: '🅿️', gotojail: '👮', chance: '❓', chest: '💰', tax: '💸', station: '🚉', utility: '⚡',
};

export default function Board({ map, state, onTileClick, children }: Props) {
  const n = map.tiles.length;
  const g = n / 4 + 1;
  const groupColor = (id: string) => map.groups.find((x) => x.id === id)?.color ?? '#888';
  const colorOf = (pid: string | null | undefined) => state?.players.find((p) => p.id === pid)?.color;

  return (
    <div className="board" style={{
      gridTemplateColumns: `1.6fr repeat(${g - 2}, 1fr) 1.6fr`,
      gridTemplateRows: `1.6fr repeat(${g - 2}, 1fr) 1.6fr`,
      ['--cells' as string]: g,
    }}>
      {map.tiles.map((t, i) => {
        const { row, col, side } = tileGridPosition(i, n);
        const corner = i % (n / 4) === 0;
        const prop = state?.properties[i];
        const ownerColor = colorOf(prop?.owner);
        const here = state?.players.filter((p) => !p.bankrupt && p.position === i) ?? [];
        const current = state && state.players[state.turn]?.position === i && state.phase !== 'over';
        return (
          <button key={i} type="button"
            className={`tile side-${side} ${corner ? 'corner' : ''} ${t.type} ${prop?.mortgaged ? 'mortgaged' : ''} ${current ? 'active' : ''}`}
            style={{ gridRow: row, gridColumn: col, ...(ownerColor ? { ['--owner' as string]: ownerColor } : {}) }}
            onClick={() => onTileClick?.(i)} title={t.name}>
            {t.type === 'street' && <span className="band" style={{ background: groupColor(t.group) }} />}
            <span className="tile-body">
              {t.type !== 'street' && <span className="tile-icon">{ICONS[t.type]}</span>}
              <span className="tile-name">{t.name}</span>
              {'price' in t && !prop?.owner && <span className="tile-price">{t.price}</span>}
              {t.type === 'tax' && <span className="tile-price">-{t.amount}</span>}
              {prop && prop.houses > 0 && (
                <span className="houses">{prop.houses === 5 ? '🏨' : '🏠'.repeat(prop.houses)}</span>
              )}
            </span>
            {ownerColor && <span className="owner-mark" />}
            {here.length > 0 && (
              <span className="tokens">
                {here.map((p) => (
                  <span key={p.id} className={`token ${p.inJail ? 'jailed' : ''}`} style={{ background: p.color }} title={p.name}>
                    {p.name.slice(0, 1).toUpperCase()}
                  </span>
                ))}
              </span>
            )}
          </button>
        );
      })}
      <div className="board-center" style={{ gridRow: `2 / ${g}`, gridColumn: `2 / ${g}` }}>
        {children ?? <div className="logo board-logo">Mono<span>KGB</span></div>}
      </div>
    </div>
  );
}

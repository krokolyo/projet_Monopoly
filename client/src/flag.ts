import type { ColorGroup, Flag, MapDef, Tile } from '@monokgb/shared';

/** Bandes à bords nets : une couleur répétée donne une bande plus large. */
function stripes(direction: string, colors: string[]): string {
  const step = 100 / colors.length;
  const stops = colors.map((c, i) => `${c} ${(i * step).toFixed(2)}% ${((i + 1) * step).toFixed(2)}%`);
  return `linear-gradient(${direction}, ${stops.join(', ')})`;
}

const bar = (dir: 'right' | 'bottom', color: string, from: number, to: number) =>
  `linear-gradient(to ${dir}, transparent ${from}%, ${color} ${from}% ${to}%, transparent ${to}%)`;

/** Valeur CSS `background` reproduisant un drapeau simplifié. */
export function flagBackground(flag: Flag): string {
  const [a, b = a, c] = flag.colors;
  switch (flag.pattern) {
    case 'h': return stripes('to bottom', flag.colors);
    case 'v': return stripes('to right', flag.colors);
    case 'nordic': {
      const layers = [];
      if (c) layers.push(bar('right', c, 32, 40), bar('bottom', c, 45, 55));
      layers.push(bar('right', b, 27, 45), bar('bottom', b, 38, 62));
      return [...layers, a].join(', ');
    }
    case 'cross': {
      const layers = [bar('right', b, 43, 57), bar('bottom', b, 40, 60)];
      if (c) layers.push(bar('right', c, 37, 63), bar('bottom', c, 32, 68));
      return [...layers, a].join(', ');
    }
    case 'disc':
      return `radial-gradient(circle closest-side, ${b} 0 58%, transparent 61%), ${a}`;
    case 'diamond': {
      const disc = c ? `radial-gradient(circle closest-side, ${c} 0 42%, transparent 45%), ` : '';
      return `${disc}linear-gradient(to bottom right, ${a} 0 27%, transparent 27% 73%, ${a} 73%), `
        + `linear-gradient(to bottom left, ${a} 0 27%, transparent 27% 73%, ${a} 73%), ${b}`;
    }
    case 'canton': {
      const rest = flag.colors.slice(1);
      return `linear-gradient(${a}, ${a}) left top / 42% 54% no-repeat, ${rest.length ? stripes('to bottom', rest) : a}`;
    }
    case 'triangle': {
      const rest = flag.colors.slice(1);
      return `linear-gradient(to top right, ${a} 50%, transparent 50%) left top / 36% 50% no-repeat, `
        + `linear-gradient(to bottom right, ${a} 50%, transparent 50%) left bottom / 36% 50% no-repeat, `
        + `${rest.length ? stripes('to bottom', rest) : a}`;
    }
  }
}

/**
 * Fond CSS d'un groupe : drapeau réel (image de l'API) par-dessus le drapeau CSS de secours,
 * qui reste visible si l'image ne charge pas (hors ligne).
 */
export function flagCss(g: ColorGroup | undefined): string | null {
  if (!g) return null;
  const fallback = g.flag ? flagBackground(g.flag) : g.color;
  if (g.flagImage) return `url("${g.flagImage}") center / cover no-repeat, ${fallback}`;
  return g.flag ? fallback : null;
}

/** Fond d'une puce/pastille représentant un groupe (drapeau ou couleur unie). */
export function groupBackground(g: ColorGroup | undefined): string {
  if (!g) return '#8b8fa3';
  return flagCss(g) ?? g.color;
}

/** Groupe d'une case : terrain, ou aéroport rattaché à un pays voisin. */
export function tileGroup(map: MapDef, t: Tile): ColorGroup | undefined {
  const id = t.type === 'street' ? t.group : t.type === 'station' ? t.group : undefined;
  return id ? map.groups.find((g) => g.id === id) : undefined;
}

/** Fond de puce pour une case achetable quelconque. */
export function tileChipBackground(map: MapDef, t: Tile): string {
  if (t.type === 'street') return groupBackground(tileGroup(map, t));
  return t.type === 'station' ? '#5d6275' : '#7a6a3c';
}

import type { ColorGroup, MapDef, Tile } from './types';

// ---------- Helpers de construction ----------

const round = (x: number) => (x < 20 ? Math.round(x) : Math.round(x / 5) * 5);

/** Génère une grille de loyers à partir du prix d'achat (nu, 1-4 maisons, hôtel). */
export function rentTable(price: number): number[] {
  const base = Math.max(2, Math.round(price * 0.08 - 2));
  const h1 = round(base * 5);
  const h2 = round(base * 15);
  const h3 = round(h2 * 2.8);
  const h4 = round(h3 * 1.2);
  const hotel = round(h4 * 1.2);
  return [base, h1, h2, h3, h4, hotel];
}

function houseCostFor(price: number): number {
  if (price <= 100) return 50;
  if (price <= 200) return 100;
  if (price <= 300) return 150;
  if (price <= 400) return 200;
  return 250;
}

const st = (name: string, group: string, price: number): Tile => ({
  type: 'street', name, group, price, rents: rentTable(price), houseCost: houseCostFor(price),
});
const gare = (name: string, price = 200): Tile => ({ type: 'station', name, price });
const util = (name: string, price = 150): Tile => ({ type: 'utility', name, price });
const tax = (name: string, amount: number): Tile => ({ type: 'tax', name, amount });
const chance = (): Tile => ({ type: 'chance', name: 'Chance' });
const chest = (): Tile => ({ type: 'chest', name: 'Trésor' });

function corners(tiles: Tile[][]): Tile[] {
  const [s1, s2, s3, s4] = tiles;
  return [
    { type: 'go', name: 'Départ' }, ...s1,
    { type: 'jail', name: 'Prison' }, ...s2,
    { type: 'parking', name: 'Parc Gratuit' }, ...s3,
    { type: 'gotojail', name: 'Allez en prison' }, ...s4,
  ];
}

function makeMap(def: Omit<MapDef, 'tiles'> & { sides: Tile[][] }): MapDef {
  const { sides, ...rest } = def;
  const tiles = corners(sides);
  const per = sides[0].length;
  if (sides.some((s) => s.length !== per)) throw new Error(`Map ${def.id}: côtés de tailles différentes`);
  const groupIds = new Set(def.groups.map((g) => g.id));
  for (const t of tiles) {
    if (t.type === 'street' && !groupIds.has(t.group)) throw new Error(`Map ${def.id}: groupe inconnu ${t.group}`);
  }
  return { ...rest, tiles };
}

// ---------- Maps ----------

const metropoleGroups: ColorGroup[] = [
  { id: 'brun', name: 'Faubourg', color: '#8d5a3b' },
  { id: 'ciel', name: 'Port', color: '#7cc8f0' },
  { id: 'rose', name: 'Arts', color: '#d6559b' },
  { id: 'orange', name: 'Halles', color: '#f39a2b' },
  { id: 'rouge', name: 'Parc', color: '#e0383e' },
  { id: 'jaune', name: 'Finance', color: '#f4d03f' },
  { id: 'vert', name: 'Ambassades', color: '#2fa35a' },
  { id: 'bleu', name: 'Sommets', color: '#2f5fd0' },
];

export const METROPOLE = makeMap({
  id: 'metropole',
  name: 'Métropole',
  description: 'Le plateau standard de 40 cases. Idéal de 3 à 6 joueurs.',
  minPlayers: 2,
  maxPlayers: 6,
  stationBaseRent: 25,
  groups: metropoleGroups,
  sides: [
    [st('Rue des Tanneurs', 'brun', 60), chest(), st('Allée des Vignes', 'brun', 60), tax('Impôt sur le revenu', 200),
      gare('Gare Centrale'), st('Quai des Brumes', 'ciel', 100), chance(), st('Rue du Port', 'ciel', 100), st('Place de la Marine', 'ciel', 120)],
    [st('Boulevard des Arts', 'rose', 140), util('Centrale Électrique'), st('Rue des Ateliers', 'rose', 140), st('Avenue du Théâtre', 'rose', 160),
      gare('Terminal Fluvial'), st('Rue du Marché', 'orange', 180), chest(), st('Place des Halles', 'orange', 180), st('Cours des Épices', 'orange', 200)],
    [st('Avenue du Parc', 'rouge', 220), chance(), st('Rue des Tilleuls', 'rouge', 220), st('Square des Ormes', 'rouge', 240),
      gare('Aéroport'), st('Rue de la Bourse', 'jaune', 260), st('Place du Change', 'jaune', 260), util("Réseau d'Eau"), st('Avenue des Banquiers', 'jaune', 280)],
    [st('Boulevard Impérial', 'vert', 300), st('Avenue des Ambassades', 'vert', 300), chest(), st('Place du Sénat', 'vert', 320),
      gare('Téléphérique'), chance(), st('Avenue des Sommets', 'bleu', 350), tax('Taxe de luxe', 100), st('Place de la Couronne', 'bleu', 400)],
  ],
});

export const COTE_EXPRESS = makeMap({
  id: 'cote-express',
  name: 'Côte Express',
  description: 'Petit plateau de 32 cases pour des parties rapides à 2-4 joueurs.',
  minPlayers: 2,
  maxPlayers: 4,
  stationBaseRent: 40,
  groups: [
    { id: 'a', name: 'Pêcheurs', color: '#8d5a3b' },
    { id: 'b', name: 'Mouettes', color: '#7cc8f0' },
    { id: 'c', name: 'Dunes', color: '#d6559b' },
    { id: 'd', name: 'Plage', color: '#f39a2b' },
    { id: 'e', name: 'Corniche', color: '#e0383e' },
    { id: 'f', name: 'Marina', color: '#f4d03f' },
    { id: 'g', name: 'Falaises', color: '#2fa35a' },
    { id: 'h', name: 'Cap', color: '#2f5fd0' },
  ],
  sides: [
    [st('Chemin des Pêcheurs', 'a', 60), chest(), st('Ruelle du Phare', 'a', 80), gare('Gare Maritime'),
      st('Rue des Mouettes', 'b', 100), chance(), st('Marché aux Poissons', 'b', 120)],
    [st('Rue des Dunes', 'c', 140), util('Éolienne'), st('Promenade des Pins', 'c', 150), st('Avenue des Salines', 'c', 160),
      tax('Taxe de séjour', 100), st('Rue du Casino', 'd', 180), st('Boulevard de la Plage', 'd', 200)],
    [st('Corniche des Rochers', 'e', 220), chance(), st('Rue des Villas', 'e', 230), st('Place du Belvédère', 'e', 250),
      gare('Hydravion'), st('Marina des Voiles', 'f', 280), st('Quai des Yachts', 'f', 300)],
    [st('Domaine des Falaises', 'g', 320), chest(), st('Allée des Palmiers', 'g', 340), tax('Taxe de luxe', 150),
      chance(), st('Cap Doré', 'h', 380), st('Île Privée', 'h', 420)],
  ],
});

export const GALAXIE = makeMap({
  id: 'galaxie',
  name: 'Galaxie',
  description: 'Grand plateau de 48 cases et 10 secteurs pour 5 à 8 joueurs.',
  minPlayers: 4,
  maxPlayers: 8,
  stationBaseRent: 25,
  groups: [
    { id: 'ast', name: 'Astéroïdes', color: '#8d7b6a' },
    { id: 'lune', name: 'Lunes', color: '#9fb4c7' },
    { id: 'mars', name: 'Mars', color: '#c8553d' },
    { id: 'glace', name: 'Glaces', color: '#6fd3e8' },
    { id: 'neb', name: 'Nébuleuse', color: '#e27bd6' },
    { id: 'sol', name: 'Solaire', color: '#f39a2b' },
    { id: 'quant', name: 'Quantique', color: '#57d68d' },
    { id: 'noir', name: 'Abysses', color: '#5b4b8a' },
    { id: 'imp', name: 'Impérial', color: '#f4d03f' },
    { id: 'nova', name: 'Nova', color: '#2f5fd0' },
  ],
  sides: [
    [st('Cratère Rouillé', 'ast', 60), chest(), st('Dépôt Minier', 'ast', 70), st('Colonie Ferraille', 'ast', 80),
      tax('Taxe orbitale', 200), gare('Spatioport Alpha'), st('Base Séléné', 'lune', 100), chance(),
      st('Dôme Tranquillité', 'lune', 110), st('Avant-poste Phobos', 'lune', 120), chance()],
    [st('Canyon Rubis', 'mars', 140), st('Cité des Dunes', 'mars', 150), util('Réacteur à Fusion'), st("Plaine d'Oxyde", 'mars', 160),
      gare('Spatioport Bêta'), st('Anneaux de Glace', 'glace', 180), chest(), st('Station Cryo', 'glace', 190),
      st('Port des Comètes', 'glace', 200), st('Nébuleuse Rose', 'neb', 220), st('Jardin Stellaire', 'neb', 230)],
    [st('Forge Solaire', 'sol', 240), chance(), st('Avenue du Plasma', 'sol', 250), st("Cœur d'Étoile", 'sol', 260),
      gare('Hyperportail'), st('Récif Quantique', 'quant', 280), st('Archipel Orbital', 'quant', 290), util("Collecteur d'Hydrogène"),
      st('Spire Ionique', 'quant', 300), st('Trou de Ver', 'noir', 320), st('Horizon Noir', 'noir', 330)],
    [st('Citadelle Impériale', 'imp', 350), st('Palais des Pulsars', 'imp', 360), chest(), st('Tour Zénith', 'imp', 380),
      gare('Portail Omega'), chance(), chest(), st('Diamant Galactique', 'nova', 420), st('Sanctuaire Nova', 'nova', 450),
      tax('Taxe impériale', 200), st('Trône Cosmique', 'nova', 500)],
  ],
});

export const MAPS: Record<string, MapDef> = {
  [METROPOLE.id]: METROPOLE,
  [COTE_EXPRESS.id]: COTE_EXPRESS,
  [GALAXIE.id]: GALAXIE,
};

export function getMap(id: string): MapDef {
  return MAPS[id] ?? METROPOLE;
}

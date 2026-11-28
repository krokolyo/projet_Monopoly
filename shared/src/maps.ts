import type { ColorGroup, DeckId, Flag, FlagPattern, GameSettings, MapDef, Tile } from './types';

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

export function houseCostFor(price: number): number {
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
/** Aéroport rattaché (visuellement) au pays d'une case voisine. */
const airport = (name: string, group: string): Tile => ({ type: 'station', name, price: 200, group });
const util = (name: string, price = 150): Tile => ({ type: 'utility', name, price });
/** Taxe proportionnelle au solde du joueur (en %). */
const tax = (name: string, percent: number): Tile => ({ type: 'tax', name, amount: 0, percent });
const chance = (): Tile => ({ type: 'chance', name: 'Chance' });
const chest = (): Tile => ({ type: 'chest', name: 'Trésor' });

export interface CornerNames { go: string; jail: string; parking: string; gotojail: string }

export const DEFAULT_CORNERS: CornerNames = { go: 'Départ', jail: 'Prison', parking: 'Parc Gratuit', gotojail: 'Allez en prison' };
export const DEFAULT_DECK_NAMES: Record<DeckId, string> = { chance: 'Chance', chest: 'Trésor' };
export const DEFAULT_CURRENCY = '₭';

function corners(sides: Tile[][], names: CornerNames = DEFAULT_CORNERS): Tile[] {
  const [s1, s2, s3, s4] = sides;
  return [
    { type: 'go', name: names.go }, ...s1,
    { type: 'jail', name: names.jail }, ...s2,
    { type: 'parking', name: names.parking }, ...s3,
    { type: 'gotojail', name: names.gotojail }, ...s4,
  ];
}

type MapInput = Omit<MapDef, 'tiles' | 'currency' | 'deckNames'> & {
  sides: Tile[][];
  currency?: string;
  deckNames?: Record<DeckId, string>;
  corners?: CornerNames;
};

function makeMap(def: MapInput): MapDef {
  const { sides, corners: cornerNames, ...rest } = def;
  const tiles = corners(sides, cornerNames);
  const per = sides[0].length;
  if (sides.some((s) => s.length !== per)) throw new Error(`Map ${def.id}: côtés de tailles différentes`);
  const groupIds = new Set(def.groups.map((g) => g.id));
  for (const t of tiles) {
    if (t.type === 'street' && !groupIds.has(t.group)) throw new Error(`Map ${def.id}: groupe inconnu ${t.group}`);
  }
  return { currency: DEFAULT_CURRENCY, deckNames: DEFAULT_DECK_NAMES, ...rest, tiles };
}

// ---------- Drapeaux ----------

const flag = (pattern: FlagPattern, ...colors: string[]): Flag => ({ pattern, colors });

export const FLAGS = {
  france: flag('v', '#0055A4', '#FFFFFF', '#EF4135'),
  italie: flag('v', '#009246', '#FFFFFF', '#CE2B37'),
  allemagne: flag('h', '#000000', '#DD0000', '#FFCE00'),
  espagne: flag('h', '#AA151B', '#F1BF00', '#F1BF00', '#AA151B'),
  portugal: flag('v', '#006600', '#006600', '#FF0000', '#FF0000', '#FF0000'),
  royaumeUni: flag('cross', '#012169', '#C8102E', '#FFFFFF'),
  grece: flag('canton', '#0D5EAF', '#0D5EAF', '#FFFFFF', '#0D5EAF', '#FFFFFF', '#0D5EAF', '#FFFFFF', '#0D5EAF', '#FFFFFF', '#0D5EAF'),
  belgique: flag('v', '#000000', '#FDDA24', '#EF3340'),
  paysBas: flag('h', '#AE1C28', '#FFFFFF', '#21468B'),
  suisse: flag('cross', '#DA291C', '#FFFFFF'),
  suede: flag('nordic', '#006AA7', '#FECC00'),
  norvege: flag('nordic', '#BA0C2F', '#FFFFFF', '#00205B'),
  irlande: flag('v', '#169B62', '#FFFFFF', '#FF883E'),
  // Régions françaises
  bretagne: flag('canton', '#FFFFFF', '#111111', '#FFFFFF', '#111111', '#FFFFFF', '#111111', '#FFFFFF', '#111111', '#FFFFFF', '#111111'),
  normandie: flag('nordic', '#E30613', '#FFD200'),
  alsace: flag('h', '#E30613', '#FFFFFF'),
  corse: flag('disc', '#FFFFFF', '#1A1A1A'),
  provence: flag('v', '#FCDD09', '#DA121A', '#FCDD09', '#DA121A', '#FCDD09', '#DA121A', '#FCDD09', '#DA121A', '#FCDD09'),
  occitanie: flag('cross', '#D52B1E', '#FFCD00'),
  paysBasque: flag('cross', '#D52B1E', '#FFFFFF', '#009B48'),
  paris: flag('v', '#1B3F8B', '#E2001A'),
  // Amériques
  perou: flag('v', '#D91023', '#FFFFFF', '#D91023'),
  colombie: flag('h', '#FCD116', '#FCD116', '#003893', '#CE1126'),
  chili: flag('canton', '#0039A6', '#FFFFFF', '#D52B1E'),
  argentine: flag('h', '#74ACDF', '#FFFFFF', '#74ACDF'),
  mexique: flag('v', '#006847', '#FFFFFF', '#CE1126'),
  bresil: flag('diamond', '#009C3B', '#FFDF00', '#002776'),
  canada: flag('v', '#D80621', '#FFFFFF', '#FFFFFF', '#D80621'),
  usa: flag('canton', '#3C3B6E', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234', '#FFFFFF', '#B22234'),
  // Monde
  inde: flag('h', '#FF9933', '#FFFFFF', '#138808'),
  egypte: flag('h', '#CE1126', '#FFFFFF', '#000000'),
  maroc: flag('disc', '#C1272D', '#006233'),
  emirats: flag('triangle', '#FF0000', '#00732F', '#FFFFFF', '#000000'),
  japon: flag('disc', '#FFFFFF', '#BC002D'),
  chine: flag('canton', '#FFDE00', '#EE1C25'),
} satisfies Record<string, Flag>;

/** Drapeaux réels : API flagcdn.com (codes ISO 3166, ex. « fr », « gb-sct »). */
export const countryFlagUrl = (code: string) => `https://flagcdn.com/${code.toLowerCase()}.svg`;
export const FLAG_CODES_URL = 'https://flagcdn.com/fr/codes.json';
const WM = 'https://upload.wikimedia.org/wikipedia/commons/';
/** Hôtes autorisés pour les images de drapeaux (validés côté serveur). */
export const FLAG_IMAGE_HOSTS = ['https://flagcdn.com/', WM];

/** Régions françaises (absentes de flagcdn) : fichiers de Wikimedia Commons. */
export const REGION_FLAGS = {
  bretagne: `${WM}2/29/Flag_of_Brittany_%28Gwenn_ha_du%29.svg`,
  normandie: `${WM}b/be/Nordic_cross_flag_of_Normandy.svg`,
  alsace: `${WM}c/c7/Flag_of_Alsace.svg`,
  corse: `${WM}7/7c/Flag_of_Corsica.svg`,
  provence: `${WM}6/6f/Flag_of_Provence.svg`,
  occitanie: `${WM}4/45/Flag_of_Occitania.svg`,
  paysBasque: `${WM}2/2d/Flag_of_the_Basque_Country.svg`,
  paris: `${WM}9/9b/Flag_of_Paris.svg`,
};

const NEUTRAL = new Set(['#FFFFFF', '#000000', '#111111', '#1A1A1A']);
/**
 * Groupe-pays : drapeau réel (code ISO ou URL), avec le drapeau CSS en secours hors ligne.
 * La couleur principale (puces, listes) est la première couleur vive du drapeau.
 */
const country = (id: string, name: string, image: string, f: Flag, color?: string): ColorGroup => ({
  id, name, flag: f, flagImage: image.startsWith('https://') ? image : countryFlagUrl(image),
  color: color ?? f.colors.find((c) => !NEUTRAL.has(c.toUpperCase())) ?? f.colors[0],
});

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
    [st('Rue des Tanneurs', 'brun', 60), chest(), st('Allée des Vignes', 'brun', 60), tax('Impôt sur le revenu', 10),
      gare('Gare Centrale'), st('Quai des Brumes', 'ciel', 100), chance(), st('Rue du Port', 'ciel', 100), st('Place de la Marine', 'ciel', 120)],
    [st('Boulevard des Arts', 'rose', 140), util('Centrale Électrique'), st('Rue des Ateliers', 'rose', 140), st('Avenue du Théâtre', 'rose', 160),
      gare('Terminal Fluvial'), st('Rue du Marché', 'orange', 180), chest(), st('Place des Halles', 'orange', 180), st('Cours des Épices', 'orange', 200)],
    [st('Avenue du Parc', 'rouge', 220), chance(), st('Rue des Tilleuls', 'rouge', 220), st('Square des Ormes', 'rouge', 240),
      gare('Aéroport'), st('Rue de la Bourse', 'jaune', 260), st('Place du Change', 'jaune', 260), util("Réseau d'Eau"), st('Avenue des Banquiers', 'jaune', 280)],
    [st('Boulevard Impérial', 'vert', 300), st('Avenue des Ambassades', 'vert', 300), chest(), st('Place du Sénat', 'vert', 320),
      gare('Téléphérique'), chance(), st('Avenue des Sommets', 'bleu', 350), tax('Taxe de luxe', 7), st('Place de la Couronne', 'bleu', 400)],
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
      tax('Taxe de séjour', 6), st('Rue du Casino', 'd', 180), st('Boulevard de la Plage', 'd', 200)],
    [st('Corniche des Rochers', 'e', 220), chance(), st('Rue des Villas', 'e', 230), st('Place du Belvédère', 'e', 250),
      gare('Hydravion'), st('Marina des Voiles', 'f', 280), st('Quai des Yachts', 'f', 300)],
    [st('Domaine des Falaises', 'g', 320), chest(), st('Allée des Palmiers', 'g', 340), tax('Taxe de luxe', 7),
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
      tax('Taxe orbitale', 10), gare('Spatioport Alpha'), st('Base Séléné', 'lune', 100), chance(),
      st('Dôme Tranquillité', 'lune', 110), st('Avant-poste Phobos', 'lune', 120), chance()],
    [st('Canyon Rubis', 'mars', 140), st('Cité des Dunes', 'mars', 150), util('Réacteur à Fusion'), st("Plaine d'Oxyde", 'mars', 160),
      gare('Spatioport Bêta'), st('Anneaux de Glace', 'glace', 180), chest(), st('Station Cryo', 'glace', 190),
      st('Port des Comètes', 'glace', 200), st('Nébuleuse Rose', 'neb', 220), st('Jardin Stellaire', 'neb', 230)],
    [st('Forge Solaire', 'sol', 240), chance(), st('Avenue du Plasma', 'sol', 250), st("Cœur d'Étoile", 'sol', 260),
      gare('Hyperportail'), st('Récif Quantique', 'quant', 280), st('Archipel Orbital', 'quant', 290), util("Collecteur d'Hydrogène"),
      st('Spire Ionique', 'quant', 300), st('Trou de Ver', 'noir', 320), st('Horizon Noir', 'noir', 330)],
    [st('Citadelle Impériale', 'imp', 350), st('Palais des Pulsars', 'imp', 360), chest(), st('Tour Zénith', 'imp', 380),
      gare('Portail Omega'), chance(), chest(), st('Diamant Galactique', 'nova', 420), st('Sanctuaire Nova', 'nova', 450),
      tax('Taxe impériale', 10), st('Trône Cosmique', 'nova', 500)],
  ],
});

// ---------- Plateaux du monde ----------

export const FRANCE = makeMap({
  id: 'france',
  name: 'France',
  description: 'Petit plateau de 32 cases : les régions et leurs drapeaux. Parties rapides à 2-4 joueurs.',
  minPlayers: 2,
  maxPlayers: 4,
  stationBaseRent: 40,
  currency: '€',
  groups: [
    country('bzh', 'Bretagne', REGION_FLAGS.bretagne, FLAGS.bretagne, '#cfcfcf'),
    country('nor', 'Normandie', REGION_FLAGS.normandie, FLAGS.normandie),
    country('als', 'Alsace', REGION_FLAGS.alsace, FLAGS.alsace),
    country('cor', 'Corse', REGION_FLAGS.corse, FLAGS.corse, '#9aa3ad'),
    country('pro', 'Provence', REGION_FLAGS.provence, FLAGS.provence),
    country('occ', 'Occitanie', REGION_FLAGS.occitanie, FLAGS.occitanie),
    country('bas', 'Pays basque', REGION_FLAGS.paysBasque, FLAGS.paysBasque),
    country('idf', 'Paris', REGION_FLAGS.paris, FLAGS.paris),
  ],
  sides: [
    [st('Brest', 'bzh', 60), chest(), st('Rennes', 'bzh', 80), airport('Aéroport Caen (CFR)', 'nor'),
      st('Caen', 'nor', 100), chance(), st('Rouen', 'nor', 120)],
    [st('Mulhouse', 'als', 140), util('Barrage hydroélectrique'), st('Colmar', 'als', 150), st('Strasbourg', 'als', 160),
      tax('Taxe foncière', 8), st('Bastia', 'cor', 180), st('Ajaccio', 'cor', 200)],
    [st('Avignon', 'pro', 220), chance(), st('Marseille', 'pro', 230), st('Nice', 'pro', 250),
      airport('Aéroport Toulouse (TLS)', 'occ'), st('Montpellier', 'occ', 280), st('Toulouse', 'occ', 300)],
    [st('Bayonne', 'bas', 320), chest(), st('Biarritz', 'bas', 340), tax('Impôt sur la fortune', 12),
      chance(), st('Montmartre', 'idf', 380), st('Champs-Élysées', 'idf', 420)],
  ],
});

export const EUROPE = makeMap({
  id: 'europe',
  name: 'Europe',
  description: 'Le plateau standard de 40 cases : les grandes villes européennes. Idéal de 3 à 6 joueurs.',
  minPlayers: 2,
  maxPlayers: 6,
  stationBaseRent: 25,
  currency: '€',
  groups: [
    country('pt', 'Portugal', 'pt', FLAGS.portugal),
    country('gr', 'Grèce', 'gr', FLAGS.grece),
    country('be', 'Belgique', 'be', FLAGS.belgique),
    country('es', 'Espagne', 'es', FLAGS.espagne),
    country('it', 'Italie', 'it', FLAGS.italie),
    country('de', 'Allemagne', 'de', FLAGS.allemagne),
    country('uk', 'Royaume-Uni', 'gb', FLAGS.royaumeUni),
    country('fr', 'France', 'fr', FLAGS.france),
  ],
  sides: [
    [st('Porto', 'pt', 60), chest(), st('Lisbonne', 'pt', 60), tax('Impôt sur le revenu', 10),
      airport('Aéroport Athènes (ATH)', 'gr'), st('Thessalonique', 'gr', 100), chance(), st('Santorin', 'gr', 100), st('Athènes', 'gr', 120)],
    [st('Gand', 'be', 140), util('Parc éolien'), st('Anvers', 'be', 140), st('Bruxelles', 'be', 160),
      airport('Aéroport Madrid (MAD)', 'es'), st('Séville', 'es', 180), chest(), st('Barcelone', 'es', 180), st('Madrid', 'es', 200)],
    [st('Florence', 'it', 220), chance(), st('Milan', 'it', 220), st('Rome', 'it', 240),
      airport('Aéroport Berlin (BER)', 'de'), st('Hambourg', 'de', 260), st('Munich', 'de', 260), util('Réseau fibre'), st('Berlin', 'de', 280)],
    [st('Édimbourg', 'uk', 300), st('Manchester', 'uk', 300), chest(), st('Londres', 'uk', 320),
      airport('Aéroport Londres (LHR)', 'uk'), chance(), st('Lyon', 'fr', 350), tax('Taxe de luxe', 7), st('Paris', 'fr', 400)],
  ],
});

export const AMERIQUES = makeMap({
  id: 'ameriques',
  name: 'Amériques',
  description: 'Plateau de 40 cases, de Lima à New York. Idéal de 3 à 6 joueurs.',
  minPlayers: 2,
  maxPlayers: 6,
  stationBaseRent: 25,
  currency: '$',
  groups: [
    country('pe', 'Pérou', 'pe', FLAGS.perou),
    country('co', 'Colombie', 'co', FLAGS.colombie),
    country('cl', 'Chili', 'cl', FLAGS.chili),
    country('ar', 'Argentine', 'ar', FLAGS.argentine),
    country('mx', 'Mexique', 'mx', FLAGS.mexique),
    country('br', 'Brésil', 'br', FLAGS.bresil),
    country('ca', 'Canada', 'ca', FLAGS.canada),
    country('us', 'États-Unis', 'us', FLAGS.usa),
  ],
  sides: [
    [st('Cuzco', 'pe', 60), chest(), st('Lima', 'pe', 60), tax('Impôt fédéral', 10),
      airport('Aéroport Bogota (BOG)', 'co'), st('Medellín', 'co', 100), chance(), st('Carthagène', 'co', 100), st('Bogota', 'co', 120)],
    [st('Valparaíso', 'cl', 140), util("Barrage d'Itaipu"), st('Concepción', 'cl', 140), st('Santiago', 'cl', 160),
      airport('Aéroport Buenos Aires (EZE)', 'ar'), st('Córdoba', 'ar', 180), chest(), st('Mendoza', 'ar', 180), st('Buenos Aires', 'ar', 200)],
    [st('Guadalajara', 'mx', 220), chance(), st('Cancún', 'mx', 220), st('Mexico', 'mx', 240),
      airport('Aéroport São Paulo (GRU)', 'br'), st('Salvador', 'br', 260), st('São Paulo', 'br', 260), util('Chutes du Niagara'), st('Rio de Janeiro', 'br', 280)],
    [st('Montréal', 'ca', 300), st('Vancouver', 'ca', 300), chest(), st('Toronto', 'ca', 320),
      airport('Aéroport Toronto (YYZ)', 'ca'), chance(), st('Los Angeles', 'us', 350), tax('Taxe de luxe', 7), st('New York', 'us', 400)],
  ],
});

export const MONDE = makeMap({
  id: 'monde',
  name: 'Monde',
  description: 'Grand plateau de 48 cases et 10 pays pour 5 à 8 joueurs : un tour du monde.',
  minPlayers: 4,
  maxPlayers: 8,
  stationBaseRent: 25,
  currency: '₭',
  deckNames: { chance: 'Voyage', chest: 'Trésor' },
  groups: [
    country('in', 'Inde', 'in', FLAGS.inde),
    country('eg', 'Égypte', 'eg', FLAGS.egypte),
    country('ma', 'Maroc', 'ma', FLAGS.maroc),
    country('br', 'Brésil', 'br', FLAGS.bresil),
    country('ae', 'Émirats', 'ae', FLAGS.emirats),
    country('it', 'Italie', 'it', FLAGS.italie),
    country('jp', 'Japon', 'jp', FLAGS.japon),
    country('cn', 'Chine', 'cn', FLAGS.chine),
    country('fr', 'France', 'fr', FLAGS.france),
    country('us', 'États-Unis', 'us', FLAGS.usa),
  ],
  sides: [
    [st('Jaipur', 'in', 60), chest(), st('Bombay', 'in', 70), st('New Delhi', 'in', 80),
      tax('Taxe carbone', 10), airport('Aéroport Le Caire (CAI)', 'eg'), st('Louxor', 'eg', 100), chance(),
      st('Alexandrie', 'eg', 110), st('Le Caire', 'eg', 120), chance()],
    [st('Fès', 'ma', 140), st('Marrakech', 'ma', 150), util('Ferme solaire'), st('Casablanca', 'ma', 160),
      airport('Aéroport Rio (GIG)', 'br'), st('Salvador', 'br', 180), chest(), st('Brasília', 'br', 190),
      st('Rio de Janeiro', 'br', 200), st('Abu Dhabi', 'ae', 220), st('Dubaï', 'ae', 230)],
    [st('Venise', 'it', 240), chance(), st('Milan', 'it', 250), st('Rome', 'it', 260),
      airport('Aéroport Tokyo (HND)', 'jp'), st('Osaka', 'jp', 280), st('Kyoto', 'jp', 290), util('Câble sous-marin'),
      st('Tokyo', 'jp', 300), st('Shanghai', 'cn', 320), st('Pékin', 'cn', 330)],
    [st('Nice', 'fr', 350), st('Lyon', 'fr', 360), chest(), st('Paris', 'fr', 380),
      airport('Aéroport Paris (CDG)', 'fr'), chance(), chest(), st('Los Angeles', 'us', 420), st('San Francisco', 'us', 450),
      tax('Droits de douane', 8), st('New York', 'us', 500)],
  ],
});

/** Plateaux proposés, dans l'ordre d'affichage. */
export const MAPS: Record<string, MapDef> = {
  [FRANCE.id]: FRANCE,
  [EUROPE.id]: EUROPE,
  [AMERIQUES.id]: AMERIQUES,
  [MONDE.id]: MONDE,
  [METROPOLE.id]: METROPOLE,
  [COTE_EXPRESS.id]: COTE_EXPRESS,
  [GALAXIE.id]: GALAXIE,
};

export const CUSTOM_MAP_ID = 'custom';

export function getMap(id: string): MapDef {
  return MAPS[id] ?? EUROPE;
}

/** Plateau effectif d'une partie : personnalisé ou prédéfini. */
export function resolveMap(settings: Pick<GameSettings, 'mapId' | 'customMap'>): MapDef {
  if (settings.mapId === CUSTOM_MAP_ID && settings.customMap) return settings.customMap;
  return getMap(settings.mapId);
}

// ---------- Validation et outils de l'éditeur ----------

export const MAP_SIZES = [24, 28, 32, 36, 40, 44, 48, 52, 56];
export const MAX_GROUPS = 14;
export const FLAG_PATTERNS: { id: FlagPattern; label: string }[] = [
  { id: 'h', label: 'Bandes horizontales' },
  { id: 'v', label: 'Bandes verticales' },
  { id: 'nordic', label: 'Croix scandinave' },
  { id: 'cross', label: 'Croix centrée' },
  { id: 'disc', label: 'Disque' },
  { id: 'diamond', label: 'Losange' },
  { id: 'canton', label: 'Canton + bandes' },
  { id: 'triangle', label: 'Triangle + bandes' },
];

export const EDITABLE_TILE_TYPES: { type: Tile['type']; label: string }[] = [
  { type: 'street', label: 'Terrain' },
  { type: 'station', label: 'Gare / aéroport' },
  { type: 'utility', label: 'Service public' },
  { type: 'tax', label: 'Taxe' },
  { type: 'chance', label: 'Carte (paquet 1)' },
  { type: 'chest', label: 'Carte (paquet 2)' },
];

const CORNER_ORDER = ['go', 'jail', 'parking', 'gotojail'] as const;
const HEX = /^#[0-9a-fA-F]{6}$/;

const str = (v: unknown, max: number, def: string) => {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  return s || def;
};
const int = (v: unknown, min: number, max: number, def: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
};

function sanitizeFlag(raw: unknown): Flag | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const f = raw as Partial<Flag>;
  if (!FLAG_PATTERNS.some((p) => p.id === f.pattern)) return undefined;
  const colors = Array.isArray(f.colors) ? f.colors.filter((c): c is string => typeof c === 'string' && HEX.test(c)).slice(0, 15) : [];
  if (colors.length === 0) return undefined;
  return { pattern: f.pattern as FlagPattern, colors };
}

function sanitizeFlagImage(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || raw.length > 300) return undefined;
  if (!FLAG_IMAGE_HOSTS.some((h) => raw.startsWith(h))) return undefined;
  // Pas de caractères qui permettraient de sortir de url("...") en CSS
  if (/["'()\\\s<>]/.test(raw.replace(/%28|%29/g, ''))) return undefined;
  return raw;
}

/**
 * Valide et normalise un plateau venant de l'éditeur ou d'un fichier JSON.
 * Les valeurs hors bornes sont corrigées ; les erreurs bloquantes sont listées dans `errors`.
 */
export function validateMap(raw: unknown): { map: MapDef | null; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!raw || typeof raw !== 'object') return { map: null, errors: ['Fichier de plateau invalide'], warnings };
  const r = raw as Partial<MapDef> & { tiles?: unknown[]; groups?: unknown[] };

  const rawTiles = Array.isArray(r.tiles) ? r.tiles : [];
  const n = rawTiles.length;
  if (n < MAP_SIZES[0] || n > MAP_SIZES[MAP_SIZES.length - 1] || n % 4 !== 0) {
    return { map: null, errors: [`Le plateau doit avoir entre ${MAP_SIZES[0]} et ${MAP_SIZES[MAP_SIZES.length - 1]} cases, multiple de 4 (reçu : ${n})`], warnings };
  }

  const groups: ColorGroup[] = [];
  for (const g of (Array.isArray(r.groups) ? r.groups : []).slice(0, MAX_GROUPS)) {
    if (!g || typeof g !== 'object') continue;
    const x = g as Partial<ColorGroup>;
    const id = str(x.id, 20, '').replace(/[^\w-]/g, '');
    if (!id || groups.some((o) => o.id === id)) continue;
    const fl = sanitizeFlag(x.flag);
    const img = sanitizeFlagImage(x.flagImage);
    groups.push({
      id,
      name: str(x.name, 24, id),
      color: typeof x.color === 'string' && HEX.test(x.color) ? x.color : (fl?.colors[0] ?? '#888888'),
      ...(img ? { flagImage: img } : {}),
      ...(fl ? { flag: fl } : {}),
    });
  }
  const groupIds = new Set(groups.map((g) => g.id));

  const side = n / 4;
  const tiles: Tile[] = rawTiles.map((rt, i): Tile => {
    const t = (rt && typeof rt === 'object' ? rt : {}) as Record<string, unknown>;
    if (i % side === 0) {
      const type = CORNER_ORDER[i / side];
      return { type, name: str(t.name, 28, DEFAULT_CORNERS[type]) } as Tile;
    }
    const type = t.type as Tile['type'];
    const name = (def: string) => str(t.name, 28, def);
    switch (type) {
      case 'street': {
        const group = String(t.group ?? '');
        if (!groupIds.has(group)) errors.push(`Case ${i} (${name('?')}) : groupe inconnu « ${group} »`);
        const price = int(t.price, 1, 2000, 100);
        const rents = Array.isArray(t.rents) && t.rents.length === 6 && t.rents.every((x) => Number.isFinite(Number(x)) && Number(x) >= 0)
          ? t.rents.map((x) => int(x, 0, 50000, 0))
          : rentTable(price);
        return { type, name: name('Terrain'), group, price, rents, houseCost: int(t.houseCost, 1, 2000, houseCostFor(price)) };
      }
      case 'station': {
        const group = typeof t.group === 'string' && groupIds.has(t.group) ? t.group : undefined;
        return { type, name: name('Gare'), price: int(t.price, 1, 2000, 200), ...(group ? { group } : {}) };
      }
      case 'utility': return { type, name: name('Service public'), price: int(t.price, 1, 2000, 150) };
      case 'tax': {
        const percent = int(t.percent, 0, 50, 0);
        return { type, name: name('Taxe'), amount: int(t.amount, 0, 5000, percent ? 0 : 100), ...(percent ? { percent } : {}) };
      }
      case 'chance': return { type, name: name('Chance') };
      case 'chest': return { type, name: name('Trésor') };
      default:
        errors.push(`Case ${i} : type « ${String(type)} » non autorisé hors des coins`);
        return { type: 'chance', name: 'Chance' };
    }
  });

  for (const g of groups) {
    const count = tiles.filter((t) => t.type === 'street' && t.group === g.id).length;
    if (count === 0) warnings.push(`Le groupe « ${g.name} » n'a aucun terrain`);
  }
  if (!tiles.some((t) => t.type === 'street')) warnings.push('Aucun terrain constructible sur le plateau');

  const deckNames = (r.deckNames ?? {}) as Partial<Record<DeckId, unknown>>;
  const map: MapDef = {
    id: CUSTOM_MAP_ID,
    name: str(r.name, 30, 'Plateau personnalisé'),
    description: str(r.description, 140, `Plateau personnalisé de ${n} cases.`),
    minPlayers: 2,
    maxPlayers: 8,
    groups,
    tiles,
    stationBaseRent: int(r.stationBaseRent, 1, 500, 25),
    currency: str(r.currency, 3, DEFAULT_CURRENCY),
    deckNames: { chance: str(deckNames.chance, 16, 'Chance'), chest: str(deckNames.chest, 16, 'Trésor') },
    custom: true,
  };
  return { map: errors.length ? null : map, errors, warnings };
}

/** Case remplie par défaut lors de l'agrandissement d'un plateau. */
export function defaultFillerTile(index: number, groupId?: string): Tile {
  if (!groupId) return index % 2 ? { type: 'chance', name: 'Chance' } : { type: 'chest', name: 'Trésor' };
  const price = 60 + index * 9;
  return st(`Terrain ${index}`, groupId, Math.round(price / 10) * 10);
}

/** Redimensionne un plateau : chaque côté est tronqué ou complété, les coins sont conservés. */
export function resizeMap(map: MapDef, size: number): MapDef {
  const oldSide = map.tiles.length / 4;
  const newSide = size / 4;
  const tiles: Tile[] = [];
  for (let k = 0; k < 4; k++) {
    tiles.push(map.tiles[k * oldSide]);
    const inner = map.tiles.slice(k * oldSide + 1, (k + 1) * oldSide);
    for (let j = 0; j < newSide - 1; j++) {
      const idx = k * newSide + 1 + j;
      tiles.push(inner[j] ?? defaultFillerTile(idx));
    }
  }
  return { ...map, tiles };
}

/** Plateau de départ de l'éditeur. */
export function blankMap(): MapDef {
  return { ...structuredClone(EUROPE), id: CUSTOM_MAP_ID, name: 'Mon plateau', description: 'Plateau personnalisé.', custom: true, minPlayers: 2, maxPlayers: 8 };
}

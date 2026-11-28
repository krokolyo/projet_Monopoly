import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EDITABLE_TILE_TYPES, FLAG_CODES_URL, FLAG_IMAGE_HOSTS, FLAG_PATTERNS, MAPS, MAP_SIZES, MAX_GROUPS,
  blankMap, countryFlagUrl, houseCostFor, rentTable, resizeMap, validateMap,
  type ColorGroup, type FlagPattern, type MapDef, type Tile,
} from '@monokgb/shared';
import { downloadJson, readJsonFile, savedMaps } from '../net';
import { flagBackground, groupBackground } from '../flag';
import Board from './Board';

interface Props {
  initial?: MapDef;
  onClose: () => void;
  /** Proposé dans un salon : envoie le plateau à la partie */
  onUse?: (map: MapDef) => void;
  notify: (t: string) => void;
}

type Tab = 'general' | 'groups' | 'tile';

const priceOf = (t: Tile) => ('price' in t ? t.price : undefined);

function convertTile(t: Tile, type: Tile['type'], groups: ColorGroup[]): Tile {
  const name = t.name;
  const price = priceOf(t);
  switch (type) {
    case 'street': {
      const p = price ?? 100;
      return { type, name, group: groups[0]?.id ?? '', price: p, rents: rentTable(p), houseCost: houseCostFor(p) };
    }
    case 'station': return { type, name, price: price ?? 200 };
    case 'utility': return { type, name, price: price ?? 150 };
    case 'tax': return { type, name, amount: 0, percent: 10 };
    case 'chance': return { type, name };
    case 'chest': return { type, name };
    default: return t;
  }
}

export default function MapEditor({ initial, onClose, onUse, notify }: Props) {
  const [map, setMap] = useState<MapDef>(() => structuredClone(initial ?? savedMaps.list()[0] ?? blankMap()));
  const [sel, setSel] = useState<number | null>(1);
  const [tab, setTab] = useState<Tab>('general');
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(savedMaps.list);
  const fileRef = useRef<HTMLInputElement>(null);

  const check = useMemo(() => validateMap(map), [map]);
  const n = map.tiles.length;
  const side = n / 4;

  const update = (fn: (m: MapDef) => MapDef) => { setMap((m) => fn(structuredClone(m))); setDirty(true); };
  const setTile = (i: number, t: Tile) => update((m) => { m.tiles[i] = t; return m; });
  const load = (m: MapDef) => {
    if (dirty && !confirm('Remplacer le plateau en cours ? Les modifications non enregistrées seront perdues.')) return;
    setMap(structuredClone({ ...m, id: 'custom', custom: true, minPlayers: 2, maxPlayers: 8 }));
    setSel(1); setDirty(false);
  };

  const save = () => {
    if (!check.map) { notify('Corrigez les erreurs avant d\'enregistrer'); return; }
    savedMaps.save(check.map);
    setSaved(savedMaps.list());
    setDirty(false);
    notify(`« ${check.map.name} » enregistré dans ce navigateur`);
  };

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      const res = validateMap(await readJsonFile(f));
      if (!res.map) { notify(res.errors[0] ?? 'Plateau invalide'); return; }
      load(res.map);
      notify(`Plateau « ${res.map.name} » importé`);
    } catch {
      notify('Fichier JSON illisible');
    }
  };

  const close = () => {
    if (dirty && !confirm('Fermer l\'éditeur sans enregistrer ?')) return;
    onClose();
  };

  const tile = sel !== null ? map.tiles[sel] : null;
  const counts = {
    street: map.tiles.filter((t) => t.type === 'street').length,
    station: map.tiles.filter((t) => t.type === 'station').length,
    cards: map.tiles.filter((t) => t.type === 'chance' || t.type === 'chest').length,
  };

  return (
    <div className="editor">
      <header className="editor-top">
        <h1 className="logo small">Mono<span>KGB</span></h1>
        <span className="muted">Éditeur de plateau</span>
        <div className="grow" />
        <button className="btn small" onClick={() => fileRef.current?.click()}>Importer JSON</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden
          onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ''; }} />
        <button className="btn small" disabled={!check.map} onClick={() => check.map && downloadJson(`${check.map.name.replace(/[^\w-]+/g, '_')}.json`, check.map)}>Exporter JSON</button>
        <button className="btn small" disabled={!check.map} onClick={save}>Enregistrer{dirty ? ' •' : ''}</button>
        {onUse && <button className="btn primary small" disabled={!check.map} onClick={() => check.map && onUse(check.map)}>Utiliser dans le salon</button>}
        <button className="btn small ghost" onClick={close}>Fermer</button>
      </header>

      <div className="editor-grid">
        <section className="editor-board">
          <Board map={map} selected={sel} onTileClick={(i) => { setSel(i); setTab('tile'); }}>
            <div className="editor-center">
              <div className="logo board-logo">Mono<span>KGB</span></div>
              <strong>{map.name}</strong>
              <span className="muted small">{n} cases · {counts.street} terrains · {map.groups.length} groupes · {counts.station} gares · {counts.cards} cartes</span>
              <span className="muted small">Cliquez sur une case pour la modifier</span>
            </div>
          </Board>
        </section>

        <section className="card editor-panel">
          <div className="tabs">
            <button className={tab === 'general' ? 'on' : ''} onClick={() => setTab('general')}>Général</button>
            <button className={tab === 'groups' ? 'on' : ''} onClick={() => setTab('groups')}>Groupes ({map.groups.length})</button>
            <button className={tab === 'tile' ? 'on' : ''} onClick={() => setTab('tile')}>Case {sel !== null ? `n°${sel}` : ''}</button>
          </div>

          {tab === 'general' && (
            <div className="editor-section">
              <label className="field"><span>Nom du plateau</span>
                <input value={map.name} maxLength={30} onChange={(e) => update((m) => ({ ...m, name: e.target.value }))} />
              </label>
              <label className="field"><span>Description</span>
                <input value={map.description} maxLength={140} onChange={(e) => update((m) => ({ ...m, description: e.target.value }))} />
              </label>
              <div className="two-cols">
                <label className="field"><span>Taille</span>
                  <select value={n} onChange={(e) => {
                    const size = Number(e.target.value);
                    if (size < n && !confirm('Réduire le plateau supprime les dernières cases de chaque côté. Continuer ?')) return;
                    update((m) => resizeMap(m, size));
                    setSel(1);
                  }}>
                    {MAP_SIZES.map((s) => <option key={s} value={s}>{s} cases ({s / 4 - 1} par côté)</option>)}
                  </select>
                </label>
                <label className="field"><span>Devise</span>
                  <input value={map.currency} maxLength={3} onChange={(e) => update((m) => ({ ...m, currency: e.target.value }))} />
                </label>
                <label className="field"><span>Nom du paquet 1</span>
                  <input value={map.deckNames.chance} maxLength={16} onChange={(e) => update((m) => ({ ...m, deckNames: { ...m.deckNames, chance: e.target.value } }))} />
                </label>
                <label className="field"><span>Nom du paquet 2</span>
                  <input value={map.deckNames.chest} maxLength={16} onChange={(e) => update((m) => ({ ...m, deckNames: { ...m.deckNames, chest: e.target.value } }))} />
                </label>
                <label className="field"><span>Loyer de base des gares</span>
                  <input type="number" min={1} max={500} value={map.stationBaseRent}
                    onChange={(e) => update((m) => ({ ...m, stationBaseRent: Number(e.target.value) || 1 }))} />
                </label>
              </div>

              <h3>Partir d'un modèle</h3>
              <div className="template-list">
                {Object.values(MAPS).map((m) => (
                  <button key={m.id} className="btn small" onClick={() => load(m)}>{m.name} <span className="muted">{m.tiles.length}</span></button>
                ))}
              </div>

              {saved.length > 0 && (
                <>
                  <h3>Mes plateaux</h3>
                  <ul className="saved-maps">
                    {saved.map((m) => (
                      <li key={m.name}>
                        <span className="grow">{m.name} <span className="muted small">· {m.tiles.length} cases</span></span>
                        <button className="btn small" onClick={() => load(m)}>Ouvrir</button>
                        <button className="btn small ghost" onClick={() => {
                          if (!confirm(`Supprimer « ${m.name} » ?`)) return;
                          savedMaps.remove(m.name); setSaved(savedMaps.list());
                        }}>✕</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          {tab === 'groups' && <GroupsEditor map={map} update={update} notify={notify} />}

          {tab === 'tile' && tile && sel !== null && (
            <div className="editor-section">
              <div className="row">
                <button className="btn small" onClick={() => setSel((sel - 1 + n) % n)}>← Précédente</button>
                <span className="grow center muted small">Case {sel} / {n - 1}{sel % side === 0 ? ' · coin' : ''}</span>
                <button className="btn small" onClick={() => setSel((sel + 1) % n)}>Suivante →</button>
              </div>

              {sel % side === 0 ? (
                <p className="muted small">Les coins (Départ, Prison, Parc, Allez en prison) gardent leur rôle ; seul leur nom est modifiable.</p>
              ) : (
                <label className="field"><span>Type</span>
                  <select value={tile.type} onChange={(e) => setTile(sel, convertTile(tile, e.target.value as Tile['type'], map.groups))}>
                    {EDITABLE_TILE_TYPES.map((t) => (
                      <option key={t.type} value={t.type}>
                        {t.type === 'chance' ? `Carte « ${map.deckNames.chance} »` : t.type === 'chest' ? `Carte « ${map.deckNames.chest} »` : t.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="field"><span>Nom</span>
                <input value={tile.name} maxLength={28} onChange={(e) => setTile(sel, { ...tile, name: e.target.value })} />
              </label>

              {tile.type === 'street' && (
                <>
                  <label className="field"><span>Groupe</span>
                    <select value={tile.group} onChange={(e) => setTile(sel, { ...tile, group: e.target.value })}>
                      {!map.groups.some((g) => g.id === tile.group) && <option value={tile.group}>— choisir —</option>}
                      {map.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                    </select>
                  </label>
                  <div className="two-cols">
                    <label className="field"><span>Prix</span>
                      <input type="number" min={1} max={2000} step={10} value={tile.price} onChange={(e) => {
                        const price = Math.max(1, Math.min(2000, Number(e.target.value) || 1));
                        setTile(sel, { ...tile, price, rents: rentTable(price), houseCost: houseCostFor(price) });
                      }} />
                    </label>
                    <label className="field"><span>Coût d'une maison</span>
                      <input type="number" min={1} max={2000} step={10} value={tile.houseCost}
                        onChange={(e) => setTile(sel, { ...tile, houseCost: Math.max(1, Number(e.target.value) || 1) })} />
                    </label>
                  </div>
                  <div className="rent-preview">
                    {['Nu', '1 🏠', '2 🏠', '3 🏠', '4 🏠', '🏨'].map((l, k) => (
                      <div key={k}><span className="muted small">{l}</span>
                        <input type="number" min={0} value={tile.rents[k]} onChange={(e) => {
                          const rents = [...tile.rents]; rents[k] = Math.max(0, Number(e.target.value) || 0);
                          setTile(sel, { ...tile, rents });
                        }} />
                      </div>
                    ))}
                  </div>
                  <p className="muted small">Les loyers sont recalculés automatiquement quand vous changez le prix.</p>
                </>
              )}
              {tile.type === 'station' && (
                <label className="field"><span>Pays / groupe associé (drapeau affiché sur l'aéroport)</span>
                  <select value={tile.group ?? ''} onChange={(e) => {
                    const { group: _g, ...rest } = tile;
                    setTile(sel, e.target.value ? { ...rest, group: e.target.value } : rest);
                  }}>
                    <option value="">— aucun —</option>
                    {map.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </label>
              )}
              {(tile.type === 'station' || tile.type === 'utility') && (
                <label className="field"><span>Prix</span>
                  <input type="number" min={1} max={2000} step={10} value={tile.price}
                    onChange={(e) => setTile(sel, { ...tile, price: Math.max(1, Math.min(2000, Number(e.target.value) || 1)) })} />
                </label>
              )}
              {tile.type === 'tax' && (
                <div className="two-cols">
                  <label className="field"><span>Calcul</span>
                    <select value={tile.percent ? 'percent' : 'fixed'} onChange={(e) => {
                      const { percent: _p, ...rest } = tile;
                      setTile(sel, e.target.value === 'percent' ? { ...rest, amount: 0, percent: 10 } : { ...rest, amount: 100 });
                    }}>
                      <option value="percent">% du solde du joueur</option>
                      <option value="fixed">Montant fixe</option>
                    </select>
                  </label>
                  {tile.percent
                    ? <label className="field"><span>Pourcentage (1-50)</span>
                        <input type="number" min={1} max={50} value={tile.percent}
                          onChange={(e) => setTile(sel, { ...tile, percent: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} />
                      </label>
                    : <label className="field"><span>Montant</span>
                        <input type="number" min={0} max={5000} step={10} value={tile.amount}
                          onChange={(e) => setTile(sel, { ...tile, amount: Math.max(0, Math.min(5000, Number(e.target.value) || 0)) })} />
                      </label>}
                </div>
              )}
            </div>
          )}

          {(check.errors.length > 0 || check.warnings.length > 0) && (
            <div className="editor-issues">
              {check.errors.slice(0, 5).map((e) => <div key={e} className="issue error">⛔ {e}</div>)}
              {check.warnings.slice(0, 5).map((w) => <div key={w} className="issue warn">⚠️ {w}</div>)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** Liste des pays de l'API flagcdn (noms en français), chargée une seule fois. */
let countriesCache: Promise<[string, string][]> | null = null;
function loadCountries(): Promise<[string, string][]> {
  countriesCache ??= fetch(FLAG_CODES_URL)
    .then((r) => r.json() as Promise<Record<string, string>>)
    .then((o) => Object.entries(o).sort((a, b) => a[1].localeCompare(b[1], 'fr')))
    .catch(() => { countriesCache = null; return []; });
  return countriesCache;
}

const codeFromUrl = (url?: string) => url?.match(/^https:\/\/flagcdn\.com\/([a-z-]+)\.svg$/)?.[1] ?? '';

function GroupsEditor({ map, update, notify }: { map: MapDef; update: (fn: (m: MapDef) => MapDef) => void; notify: (t: string) => void }) {
  const setGroup = (k: number, g: ColorGroup) => update((m) => { m.groups[k] = g; return m; });
  const [countries, setCountries] = useState<[string, string][]>([]);
  useEffect(() => { loadCountries().then(setCountries); }, []);
  const setImage = (k: number, g: ColorGroup, url: string) => {
    const { flagImage: _i, ...rest } = g;
    setGroup(k, url ? { ...rest, flagImage: url } : rest);
  };
  const usage = (id: string) => map.tiles.filter((t) => t.type === 'street' && t.group === id).length;

  return (
    <div className="editor-section">
      <p className="muted small">Un groupe rassemble les terrains d'un même pays / région. Choisissez un drapeau réel (API flagcdn) : ses cases en prendront l'image. Le drapeau dessiné sert de secours hors ligne.</p>
      <ul className="group-list">
        {map.groups.map((g, k) => (
          <li key={g.id}>
            <div className="row">
              <span className="flag-preview" style={{ background: groupBackground(g) }} />
              <input className="grow" value={g.name} maxLength={24} onChange={(e) => setGroup(k, { ...g, name: e.target.value })} />
              <input type="color" value={g.color} title="Couleur principale" onChange={(e) => setGroup(k, { ...g, color: e.target.value })} />
              <span className="muted small" title="Nombre de terrains">{usage(g.id)} 🏷️</span>
              <button className="btn small ghost" title="Supprimer le groupe" onClick={() => {
                if (usage(g.id) > 0) { notify('Ce groupe est utilisé par des terrains : changez-les de groupe avant de le supprimer'); return; }
                update((m) => ({ ...m, groups: m.groups.filter((x) => x.id !== g.id) }));
              }}>✕</button>
            </div>
            <div className="row wrap flag-row">
              <select className="grow" value={codeFromUrl(g.flagImage)} onChange={(e) => setImage(k, g, e.target.value ? countryFlagUrl(e.target.value) : '')}>
                <option value="">{g.flagImage && !codeFromUrl(g.flagImage) ? 'Image personnalisée' : '— drapeau réel : aucun —'}</option>
                {countries.length === 0 && codeFromUrl(g.flagImage) && <option value={codeFromUrl(g.flagImage)}>{codeFromUrl(g.flagImage).toUpperCase()}</option>}
                {countries.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
              {g.flagImage && <span className="flag-big" style={{ background: `url("${g.flagImage}") center / cover` }} />}
            </div>
            <details className="flag-more">
              <summary className="muted small">Image Wikimedia / drapeau dessiné (secours)</summary>
              <input className="grow" placeholder="https://upload.wikimedia.org/wikipedia/commons/…svg" defaultValue={g.flagImage && !codeFromUrl(g.flagImage) ? g.flagImage : ''}
                onBlur={(e) => {
                  const url = e.target.value.trim();
                  if (!url) return;
                  if (!FLAG_IMAGE_HOSTS.some((h) => url.startsWith(h))) { notify('Seules les images de flagcdn.com et upload.wikimedia.org sont acceptées'); return; }
                  setImage(k, g, url);
                }} />
            <div className="row wrap flag-row">
              <label className="toggle small">
                <input type="checkbox" checked={!!g.flag} onChange={(e) => setGroup(k, e.target.checked
                  ? { ...g, flag: { pattern: 'v', colors: [g.color, '#FFFFFF', '#222222'] } }
                  : (({ flag: _f, ...rest }) => rest)(g))} />
                Drapeau
              </label>
              {g.flag && (
                <>
                  <select value={g.flag.pattern} onChange={(e) => setGroup(k, { ...g, flag: { ...g.flag!, pattern: e.target.value as FlagPattern } })}>
                    {FLAG_PATTERNS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                  {g.flag.colors.map((c, ci) => (
                    <input key={ci} type="color" value={c} onChange={(e) => {
                      const colors = [...g.flag!.colors]; colors[ci] = e.target.value;
                      setGroup(k, { ...g, flag: { ...g.flag!, colors } });
                    }} />
                  ))}
                  <button className="btn small" disabled={g.flag.colors.length >= 13}
                    onClick={() => setGroup(k, { ...g, flag: { ...g.flag!, colors: [...g.flag!.colors, '#FFFFFF'] } })}>+</button>
                  <button className="btn small" disabled={g.flag.colors.length <= 1}
                    onClick={() => setGroup(k, { ...g, flag: { ...g.flag!, colors: g.flag!.colors.slice(0, -1) } })}>−</button>
                  <span className="flag-big" style={{ background: flagBackground(g.flag) }} />
                </>
              )}
            </div>
            </details>
          </li>
        ))}
      </ul>
      <button className="btn" disabled={map.groups.length >= MAX_GROUPS} onClick={() => update((m) => ({
        ...m, groups: [...m.groups, { id: `g${Date.now().toString(36)}`, name: `Groupe ${m.groups.length + 1}`, color: '#3498db' }],
      }))}>+ Ajouter un groupe</button>
    </div>
  );
}

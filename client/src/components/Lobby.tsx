import { useState } from 'react';
import {
  CUSTOM_EFFECT_KINDS, CUSTOM_MAP_ID, MAPS, PLAYER_COLORS, buildEffect, resolveMap,
  type Card, type CardEffect, type DeckId, type GameSettings, type MapDef, type RoomView,
} from '@monokgb/shared';
import { call, savedMaps, socket } from '../net';
import Board from './Board';
import MapEditor from './MapEditor';

interface Props {
  view: RoomView;
  me: string;
  onLeave: () => void;
  notify: (t: string) => void;
}

export default function Lobby({ view, me, onLeave, notify }: Props) {
  const isHost = view.hostId === me;
  const s = view.settings;
  const map = resolveMap(s);
  const set = (patch: Partial<GameSettings>) => socket.emit('room:settings', patch);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(savedMaps.list);
  const useMap = (m: MapDef) => { set({ customMap: m }); notify(`Plateau « ${m.name} » sélectionné`); };
  const onMapSelect = (value: string) => {
    if (value.startsWith('saved:')) {
      const m = saved.find((x) => x.name === value.slice(6));
      if (m) useMap(m);
    } else set({ mapId: value });
  };
  const link = `${window.location.origin}${window.location.pathname}?r=${view.code}`;

  const start = async () => {
    const res = await call('room:start');
    if (!res.ok) notify(res.error ?? 'Impossible de lancer');
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); notify('Lien copié !'); } catch { notify(link); }
  };

  const usedColors = new Set(view.players.filter((p) => p.id !== me).map((p) => p.color));

  return (
    <div className="lobby">
      <div className="lobby-top">
        <h1 className="logo small">Mono<span>KGB</span></h1>
        <div className="room-code">
          Salon <strong>{view.code}</strong>
          <button className="btn small" onClick={copy}>Copier le lien d'invitation</button>
        </div>
        <button className="btn ghost" onClick={onLeave}>Quitter</button>
      </div>

      <div className="lobby-grid">
        <section className="card">
          <h2>Joueurs ({view.players.length}/{s.maxPlayers})</h2>
          <ul className="player-list">
            {view.players.map((p) => (
              <li key={p.id} className={p.connected ? '' : 'offline'}>
                <span className="token-dot" style={{ background: p.color }} />
                <span className="grow">{p.name}{p.id === me && ' (vous)'}</span>
                {p.id === view.hostId && <span className="pill">Hôte</span>}
                {isHost && p.id !== me && <button className="btn small ghost" onClick={() => socket.emit('room:kick', p.id)}>Exclure</button>}
              </li>
            ))}
          </ul>
          <div className="color-picker">
            <span className="muted">Votre couleur :</span>
            {PLAYER_COLORS.map((c) => (
              <button key={c} className="swatch" disabled={usedColors.has(c)} style={{ background: c }}
                aria-label={`Couleur ${c}`} onClick={() => socket.emit('room:color', c)} />
            ))}
          </div>
          {isHost
            ? <button className="btn primary big" disabled={view.players.length < 2} onClick={start}>
                {view.players.length < 2 ? 'En attente de joueurs…' : 'Lancer la partie'}
              </button>
            : <p className="muted center">En attente du lancement par l'hôte…</p>}

          <Chat view={view} />
        </section>

        <section className="card">
          <h2>Paramètres {!isHost && <span className="muted small">(choisis par l'hôte)</span>}</h2>
          <fieldset disabled={!isHost} className="settings">
            <label className="field">
              <span>Plateau</span>
              <select value={s.mapId} onChange={(e) => onMapSelect(e.target.value)} onFocus={() => setSaved(savedMaps.list())}>
                <optgroup label="Plateaux">
                  {Object.values(MAPS).map((m) => (
                    <option key={m.id} value={m.id}>{m.name} — {m.tiles.length} cases ({m.minPlayers}-{m.maxPlayers} joueurs)</option>
                  ))}
                </optgroup>
                {s.mapId === CUSTOM_MAP_ID && s.customMap && (
                  <optgroup label="Plateau personnalisé">
                    <option value={CUSTOM_MAP_ID}>{s.customMap.name} — {s.customMap.tiles.length} cases</option>
                  </optgroup>
                )}
                {isHost && saved.length > 0 && (
                  <optgroup label="Mes plateaux (ce navigateur)">
                    {saved.map((m) => <option key={m.name} value={`saved:${m.name}`}>{m.name} — {m.tiles.length} cases</option>)}
                  </optgroup>
                )}
              </select>
            </label>
            <p className="muted small">{map.description} · Devise : {map.currency}</p>
            {isHost && (
              <button type="button" className="btn small" onClick={() => setEditing(true)}>🛠️ Éditeur de plateau</button>
            )}

            <label className="field">
              <span>Mode de jeu</span>
              <select value={s.mode} onChange={(e) => set({ mode: e.target.value as GameSettings['mode'] })}>
                <option value="classic">Classique — le dernier survivant gagne</option>
                <option value="rounds">Tours limités — le plus riche gagne</option>
              </select>
            </label>
            {s.mode === 'rounds' && (
              <NumberField label="Nombre de tours" value={s.maxRounds} min={5} max={200} onChange={(v) => set({ maxRounds: v })} />
            )}

            <div className="two-cols">
              <NumberField label="Joueurs max" value={s.maxPlayers} min={2} max={8} onChange={(v) => set({ maxPlayers: v })} />
              <NumberField label="Argent de départ" value={s.startingCash} min={100} max={100000} step={100} onChange={(v) => set({ startingCash: v })} />
              <NumberField label="Salaire case Départ" value={s.goSalary} min={0} max={10000} step={50} onChange={(v) => set({ goSalary: v })} />
              <NumberField label="Amende de prison" value={s.jailFine} min={0} max={10000} step={10} onChange={(v) => set({ jailFine: v })} />
            </div>

            <Toggle label="Loyer doublé sur groupe complet" checked={s.doubleRentOnSet} onChange={(v) => set({ doubleRentOnSet: v })} />
            <Toggle label="Enchères si un terrain est refusé" checked={s.auctions} onChange={(v) => set({ auctions: v })} />
            <Toggle label={s.bankCorner ? 'Cagnotte des taxes et amendes (versée à la Banque)' : 'Cagnotte du Parc Gratuit (taxes et amendes)'} checked={s.jackpot} onChange={(v) => set({ jackpot: v })} />
            <Toggle label="🏦 Coin Banque (remplace le Parc Gratuit)" checked={s.bankCorner} onChange={(v) => set({ bankCorner: v })} />
            {s.bankCorner && (
              <p className="muted small rule-help">
                Qui s'arrête à la Banque encaisse sa cagnotte, puis y reste bloqué jusqu'à 3 tours (sortie par un double ou une carte Pardon).
                Pendant ce temps, les loyers qu'il devrait toucher partent dans la cagnotte, pour le prochain qui s'y arrête.
              </p>
            )}
            <Toggle label="Pas de loyer perçu en prison" checked={s.noRentInJail} onChange={(v) => set({ noRentInJail: v })} />
            <Toggle label="Construction équilibrée" checked={s.evenBuild} onChange={(v) => set({ evenBuild: v })} />
            <Toggle label="Salon public (visible sur l'accueil)" checked={s.isPublic} onChange={(v) => set({ isPublic: v })} />
          </fieldset>

          <CustomCards settings={s} isHost={isHost} tileCount={map.tiles.length} deckNames={map.deckNames} onChange={(cards) => set({ customCards: cards })}
            onOnlyCustom={(v) => set({ onlyCustomCards: v })} />
        </section>

        <section className="card board-preview">
          <h2>Aperçu : {map.name}</h2>
          <Board map={map} bankCorner={s.bankCorner} />
        </section>
      </div>
      {editing && (
        <div className="editor-overlay">
          <MapEditor initial={s.mapId === CUSTOM_MAP_ID && s.customMap ? s.customMap : undefined} notify={notify}
            onClose={() => { setEditing(false); setSaved(savedMaps.list()); }}
            onUse={(m) => { useMap(m); setEditing(false); setSaved(savedMaps.list()); }} />
        </div>
      )}
    </div>
  );
}

function NumberField({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={min} max={max} step={step} value={draft ?? value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== null) { onChange(Number(draft)); setDraft(null); } }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function describeEffect(e: CardEffect): string {
  switch (e.kind) {
    case 'money': return e.amount >= 0 ? `+${e.amount}` : `${e.amount}`;
    case 'moveBy': return `${e.steps >= 0 ? '+' : ''}${e.steps} cases`;
    case 'moveTo': return `→ case ${e.target}`;
    case 'collectEach': return `+${e.amount} / joueur`;
    case 'payEach': return `-${e.amount} / joueur`;
    case 'jail': return 'Prison';
    case 'jailFree': return 'Sortie de prison';
    case 'pardon': return 'Pardon (Banque)';
    case 'nearest': return 'Gare la plus proche';
    case 'repairs': return `Réparations`;
  }
}

function CustomCards({ settings, isHost, tileCount, deckNames, onChange, onOnlyCustom }: {
  settings: GameSettings; isHost: boolean; tileCount: number; deckNames: Record<DeckId, string>;
  onChange: (c: Card[]) => void; onOnlyCustom: (v: boolean) => void;
}) {
  const [deck, setDeck] = useState<DeckId>('chance');
  const [text, setText] = useState('');
  const [kind, setKind] = useState<CardEffect['kind']>('money');
  const [amount, setAmount] = useState(100);
  const meta = CUSTOM_EFFECT_KINDS.find((k) => k.kind === kind)!;

  const add = () => {
    if (!text.trim()) return;
    const card: Card = { id: `new-${Date.now()}`, deck, text: text.trim(), custom: true, effect: buildEffect(kind, amount) };
    onChange([...settings.customCards, card]);
    setText('');
  };

  return (
    <div className="custom-cards">
      <h3>Cartes personnalisées ({settings.customCards.length})</h3>
      {settings.customCards.length > 0 && (
        <ul className="card-list">
          {settings.customCards.map((c, i) => (
            <li key={c.id}>
              <span className={`deck-tag ${c.deck}`}>{deckNames[c.deck]}</span>
              <span className="grow">{c.text}</span>
              <span className="muted small">{describeEffect(c.effect)}</span>
              {isHost && <button className="btn small ghost" onClick={() => onChange(settings.customCards.filter((_, k) => k !== i))}>✕</button>}
            </li>
          ))}
        </ul>
      )}
      {isHost && (
        <div className="card-editor">
          <div className="row">
            <select value={deck} onChange={(e) => setDeck(e.target.value as DeckId)}>
              <option value="chance">{deckNames.chance}</option>
              <option value="chest">{deckNames.chest}</option>
            </select>
            <input className="grow" value={text} maxLength={140} placeholder="Texte de la carte (ex : Votre voisin vous rembourse : recevez 30)"
              onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          </div>
          <div className="row">
            <select value={kind} onChange={(e) => setKind(e.target.value as CardEffect['kind'])}>
              {CUSTOM_EFFECT_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
            </select>
            {meta.needsAmount && (
              <input type="number" className="amount" value={amount}
                min={kind === 'moveTo' ? 0 : undefined} max={kind === 'moveTo' ? tileCount - 1 : undefined}
                onChange={(e) => setAmount(Number(e.target.value))} />
            )}
            <button className="btn" onClick={add} disabled={!text.trim()}>Ajouter</button>
          </div>
          <p className="muted small">Montant négatif = payer. Pour « Aller à la case », 0 = Départ.</p>
          <Toggle label="Utiliser uniquement les cartes personnalisées" checked={settings.onlyCustomCards} onChange={onOnlyCustom} />
        </div>
      )}
    </div>
  );
}

export function Chat({ view }: { view: RoomView }) {
  const [text, setText] = useState('');
  const send = () => {
    if (!text.trim()) return;
    socket.emit('chat', text);
    setText('');
  };
  return (
    <div className="chat">
      <div className="chat-messages">
        {view.chat.length === 0 && <p className="muted small">Pas encore de messages.</p>}
        {[...view.chat].reverse().map((m) => {
          const color = view.players.find((p) => p.id === m.playerId)?.color;
          return <div key={m.id}><strong style={{ color }}>{m.name}</strong> {m.text}</div>;
        })}
      </div>
      <div className="row">
        <input className="grow" value={text} maxLength={300} placeholder="Message…" onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button className="btn" onClick={send}>Envoyer</button>
      </div>
    </div>
  );
}

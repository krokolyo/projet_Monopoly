import { useEffect, useState } from 'react';
import type { PublicRoomInfo } from '@monokgb/shared';
import { call, storage, type AckRes } from '../net';

interface Props {
  onJoined: (res: AckRes) => boolean;
  notify: (t: string) => void;
  onOpenEditor: () => void;
}

export default function Home({ onJoined, notify, onOpenEditor }: Props) {
  const [name, setName] = useState(storage.getName());
  const [code, setCode] = useState(() => new URL(window.location.href).searchParams.get('r') ?? '');
  const [rooms, setRooms] = useState<PublicRoomInfo[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const res = await call('rooms:list');
      if (alive && res.ok) setRooms(res.rooms as PublicRoomInfo[]);
    };
    load();
    const t = setInterval(load, 4000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const ensureName = () => {
    const n = name.trim();
    if (!n) { notify('Choisissez un pseudo'); return null; }
    storage.setName(n);
    return n;
  };

  const create = async () => {
    const n = ensureName();
    if (!n) return;
    setBusy(true);
    onJoined(await call('room:create', { name: n }));
    setBusy(false);
  };

  const join = async (c: string) => {
    const n = ensureName();
    if (!n || !c.trim()) return;
    setBusy(true);
    onJoined(await call('room:join', { code: c.trim().toUpperCase(), name: n }));
    setBusy(false);
  };

  return (
    <div className="home">
      <header className="home-hero">
        <h1 className="logo">Mono<span>KGB</span></h1>
        <p className="tagline">Achetez, construisez, négociez… et ruinez vos amis. De 2 à 8 joueurs, directement dans le navigateur.</p>
      </header>

      <div className="home-grid">
        <section className="card">
          <h2>Jouer</h2>
          <label className="field">
            <span>Pseudo</span>
            <input value={name} maxLength={20} placeholder="Votre pseudo" onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn primary big" disabled={busy} onClick={create}>Créer un salon</button>
          <div className="divider">ou rejoindre avec un code</div>
          <div className="row">
            <input value={code} maxLength={5} placeholder="CODE" className="code-input"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && join(code)} />
            <button className="btn" disabled={busy || !code} onClick={() => join(code)}>Rejoindre</button>
          </div>
          <div className="divider">ou</div>
          <button className="btn big" onClick={onOpenEditor}>🛠️ Créer mon propre plateau</button>
        </section>

        <section className="card">
          <h2>Salons publics</h2>
          {rooms.length === 0 && <p className="muted">Aucun salon public pour le moment. Créez le vôtre !</p>}
          <ul className="room-list">
            {rooms.map((r) => (
              <li key={r.code}>
                <div>
                  <strong>{r.hostName}</strong>
                  <span className="muted"> · {r.mapName} · {r.players}/{r.maxPlayers}</span>
                </div>
                {r.started
                  ? <span className="pill">En cours</span>
                  : <button className="btn small" disabled={busy || r.players >= r.maxPlayers} onClick={() => join(r.code)}>Rejoindre</button>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

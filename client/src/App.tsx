import { useCallback, useEffect, useState } from 'react';
import type { RoomView } from '@monokgb/shared';
import { call, socket, storage, type AckRes } from './net';
import Home from './components/Home';
import Lobby from './components/Lobby';
import GameView from './components/GameView';
import MapEditor from './components/MapEditor';

export interface Toast { id: number; text: string }

let toastId = 0;

export default function App() {
  const [view, setView] = useState<RoomView | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [connected, setConnected] = useState(socket.connected);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [clockOffset, setClockOffset] = useState(0);
  const [editor, setEditor] = useState(false);

  const notify = useCallback((text: string) => {
    const id = ++toastId;
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const onJoined = useCallback((res: AckRes) => {
    if (!res.ok) { notify(res.error ?? 'Erreur'); return false; }
    storage.setSession({ code: res.code as string, token: res.token as string, playerId: res.playerId as string });
    setMe(res.playerId as string);
    const url = new URL(window.location.href);
    url.searchParams.set('r', res.code as string);
    window.history.replaceState(null, '', url);
    return true;
  }, [notify]);

  useEffect(() => {
    const tryRejoin = async () => {
      const s = storage.getSession();
      if (!s) return;
      const res = await call('room:rejoin', { code: s.code, token: s.token });
      if (res.ok) onJoined(res);
      else { storage.setSession(null); setView(null); setMe(null); }
    };
    const onConnect = () => { setConnected(true); tryRejoin(); };
    const onDisconnect = () => setConnected(false);
    const onState = (v: RoomView) => { setView(v); setClockOffset(v.serverTime - Date.now()); };
    const onKicked = () => { storage.setSession(null); setView(null); setMe(null); notify("Vous avez été exclu du salon."); };
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('room:state', onState);
    socket.on('room:kicked', onKicked);
    if (socket.connected) onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('room:state', onState);
      socket.off('room:kicked', onKicked);
    };
  }, [onJoined, notify]);

  const leave = () => {
    socket.emit('room:leave');
    storage.setSession(null);
    setView(null);
    setMe(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('r');
    window.history.replaceState(null, '', url);
  };

  const inRoom = view && me && view.players.some((p) => p.id === me);

  return (
    <div className="app">
      {!connected && <div className="banner">Connexion au serveur…</div>}
      {!inRoom && editor && <MapEditor notify={notify} onClose={() => setEditor(false)} />}
      {!inRoom && !editor && <Home onJoined={onJoined} notify={notify} onOpenEditor={() => setEditor(true)} />}
      {inRoom && !view.game && <Lobby view={view} me={me} onLeave={leave} notify={notify} />}
      {inRoom && view.game && <GameView view={view} me={me} onLeave={leave} notify={notify} clockOffset={clockOffset} />}
      <div className="toasts">
        {toasts.map((t) => <div key={t.id} className="toast">{t.text}</div>)}
      </div>
    </div>
  );
}

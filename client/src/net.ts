import { io } from 'socket.io-client';
import type { MapDef } from '@monokgb/shared';

export const socket = io({ autoConnect: true, transports: ['websocket', 'polling'] });

export interface AckRes { ok: boolean; error?: string; [k: string]: unknown }

export function call(event: string, payload?: unknown): Promise<AckRes> {
  return new Promise((resolve) => {
    const done = (res: AckRes) => resolve(res ?? { ok: false, error: 'Pas de réponse' });
    if (payload === undefined) socket.timeout(8000).emit(event, (err: unknown, res: AckRes) => done(err ? { ok: false, error: 'Serveur injoignable' } : res));
    else socket.timeout(8000).emit(event, payload, (err: unknown, res: AckRes) => done(err ? { ok: false, error: 'Serveur injoignable' } : res));
  });
}

// ---------- Session locale ----------

const SESSION_KEY = 'monokgb.session';
const NAME_KEY = 'monokgb.name';

export interface Session { code: string; token: string; playerId: string }

export const storage = {
  getSession(): Session | null {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null'); } catch { return null; }
  },
  setSession(s: Session | null) {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  },
  getName(): string { return localStorage.getItem(NAME_KEY) ?? ''; },
  setName(n: string) { localStorage.setItem(NAME_KEY, n); },
};

// ---------- Plateaux personnalisés (navigateur) ----------

const MAPS_KEY = 'monokgb.maps';

export const savedMaps = {
  list(): MapDef[] {
    try {
      const raw = JSON.parse(localStorage.getItem(MAPS_KEY) ?? '[]');
      return Array.isArray(raw) ? raw : [];
    } catch { return []; }
  },
  /** Enregistre (ou remplace, à nom identique) un plateau. */
  save(map: MapDef) {
    const list = savedMaps.list().filter((m) => m.name !== map.name);
    localStorage.setItem(MAPS_KEY, JSON.stringify([map, ...list].slice(0, 30)));
  },
  remove(name: string) {
    localStorage.setItem(MAPS_KEY, JSON.stringify(savedMaps.list().filter((m) => m.name !== name)));
  },
};

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readJsonFile(file: File): Promise<unknown> {
  return file.text().then((t) => JSON.parse(t));
}

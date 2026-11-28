import { io } from 'socket.io-client';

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

import { useEffect, useRef, useState } from 'react';
import type { DeckId, GameFx, GameState, LogEntry } from '@monokgb/shared';

/**
 * Rejoue côté client les effets visuels émis par le moteur (`LogEntry.fx`) :
 * dés qui roulent, pions qui avancent case par case, bannières, flashs de cases,
 * montants flottants et révélation des cartes.
 *
 * L'état serveur arrive instantanément ; ce hook expose un état « affiché » qui le rattrape
 * au rythme des animations. Si les mises à jour s'accumulent, elles sont appliquées sans animation.
 */

export type BannerTone = 'good' | 'bad' | 'info' | 'gold';
export interface Banner { id: number; icon: string; text: string; tone: BannerTone; color?: string }
export interface MoneyFloat { id: number; playerId: string; amount: number; born: number }
export type FlashKind = 'buy' | 'rent' | 'build' | 'sell' | 'mortgage' | 'auction' | 'bank';
export interface Flash { id: number; kind: FlashKind; color?: string }
export interface DrawnCard { id: number; deck: DeckId; text: string; playerId: string }

export interface FxView {
  positions: Record<string, number>;
  /** Incrémenté à chaque pas d'un pion (relance l'animation de saut) */
  hops: Record<string, number>;
  teleport: Record<string, boolean>;
  money: Record<string, number>;
  /** Statuts affichés (en prison / bloqué à la Banque), synchronisés avec l'animation des pions */
  jailed: Record<string, boolean>;
  banked: Record<string, boolean>;
  dice: [number, number] | null;
  rolling: boolean;
  banner: Banner | null;
  floats: MoneyFloat[];
  flashes: Record<number, Flash>;
  card: DrawnCard | null;
  confetti: boolean;
  /** Vrai pendant les animations bloquantes (dés, déplacement) */
  busy: boolean;
}

interface Batch { entries: LogEntry[]; state: GameState }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let uid = 0;

const reduceMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function snapshot(state: GameState): Pick<FxView, 'positions' | 'money' | 'jailed' | 'banked'> {
  return {
    positions: Object.fromEntries(state.players.map((p) => [p.id, p.position])),
    money: Object.fromEntries(state.players.map((p) => [p.id, p.money])),
    jailed: Object.fromEntries(state.players.map((p) => [p.id, p.inJail])),
    banked: Object.fromEntries(state.players.map((p) => [p.id, p.inBank])),
  };
}

export function useGameFx(state: GameState, me: string, tileTotal: number): FxView {
  const [view, setView] = useState<FxView>(() => ({
    ...snapshot(state), hops: {}, teleport: {}, dice: state.dice, rolling: false, banner: null, floats: [], flashes: {},
    card: state.lastCard ? { id: 0, ...state.lastCard } : null, confetti: state.phase === 'over', busy: false,
  }));
  const lastSeen = useRef(state.log.at(-1)?.id ?? 0);
  const queue = useRef<Batch[]>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const stateRef = useRef(state);
  stateRef.current = state;
  /** Joueurs envoyés en prison dont le pion n'y est pas encore arrivé */
  const jailPending = useRef(new Set<string>());

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    const latest = state.log.at(-1)?.id ?? 0;
    if (latest < lastSeen.current) {
      // Nouvelle partie (« Rejouer ») : le journal repart de zéro
      queue.current = [];
      lastSeen.current = latest;
      setView((v) => ({ ...v, ...snapshot(state), dice: state.dice, card: null, confetti: false, banner: null, floats: [], flashes: {}, busy: false, rolling: false }));
      return;
    }
    const fresh = state.log.filter((l) => l.id > lastSeen.current);
    lastSeen.current = state.log.at(-1)?.id ?? lastSeen.current;
    queue.current.push({ entries: fresh, state });
    if (!running.current) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const patch = (p: Partial<FxView> | ((v: FxView) => Partial<FxView>)) => {
    if (!alive.current) return;
    setView((v) => ({ ...v, ...(typeof p === 'function' ? p(v) : p) }));
  };

  const showBanner = (b: Omit<Banner, 'id'>, ms = 2200) => {
    const id = ++uid;
    patch({ banner: { id, ...b } });
    setTimeout(() => patch((v) => (v.banner?.id === id ? { banner: null } : {})), ms);
  };

  const flash = (tile: number, kind: FlashKind, color?: string) => {
    const id = ++uid;
    patch((v) => ({ flashes: { ...v.flashes, [tile]: { id, kind, color } } }));
    setTimeout(() => patch((v) => {
      if (v.flashes[tile]?.id !== id) return {};
      const { [tile]: _, ...rest } = v.flashes;
      return { flashes: rest };
    }), 1400);
  };

  const colorOf = (pid?: string) => stateRef.current.players.find((p) => p.id === pid)?.color;
  const nameOf = (pid?: string) => stateRef.current.players.find((p) => p.id === pid)?.name ?? '';

  async function playFx(e: LogEntry, fast: boolean) {
    const fx = e.fx as GameFx;
    const pid = e.playerId ?? '';
    const mine = pid === me;
    switch (fx.kind) {
      case 'dice': {
        if (fast) { patch({ dice: fx.dice }); return; }
        patch({ rolling: true, busy: true });
        await sleep(650);
        patch({ rolling: false, dice: fx.dice });
        if (fx.double) showBanner({ icon: '🎲', text: `Double ${fx.dice[0]} !`, tone: 'gold' }, 1400);
        await sleep(250);
        return;
      }
      case 'move': {
        const total = tileTotal;
        if (fast || fx.steps === 0) {
          patch((v) => ({ positions: { ...v.positions, [pid]: fx.to }, teleport: { ...v.teleport, [pid]: true }, hops: { ...v.hops, [pid]: (v.hops[pid] ?? 0) + 1 } }));
          if (!fast) await sleep(450);
          // Le pion arrive en prison : c'est seulement maintenant qu'il prend l'apparence « prisonnier »
          const jailed = jailPending.current.delete(pid);
          patch((v) => ({ teleport: { ...v.teleport, [pid]: false }, ...(jailed ? { jailed: { ...v.jailed, [pid]: true } } : {}) }));
          return;
        }
        patch({ busy: true });
        const count = Math.abs(fx.steps);
        const dir = Math.sign(fx.steps);
        const delay = count > 14 ? 70 : 150;
        let pos = fx.from;
        for (let k = 0; k < count; k++) {
          pos = ((pos + dir) % total + total) % total;
          const p = pos;
          patch((v) => ({ positions: { ...v.positions, [pid]: p }, hops: { ...v.hops, [pid]: (v.hops[pid] ?? 0) + 1 } }));
          await sleep(delay);
        }
        await sleep(120);
        return;
      }
      case 'card':
        patch({ card: { id: e.id, deck: fx.deck, text: fx.text, playerId: pid } });
        if (!fast) await sleep(1100);
        return;
      case 'buy':
        flash(fx.tile, 'buy', colorOf(pid));
        if (!fast) showBanner({ icon: '🏷️', text: e.text, tone: 'info', color: colorOf(pid) });
        return;
      case 'rent':
        flash(fx.tile, 'rent', colorOf(fx.to));
        if (!fast) showBanner({ icon: '💸', text: e.text, tone: mine ? 'bad' : fx.to === me ? 'good' : 'info' });
        return;
      case 'tax':
        if (!fast) showBanner({ icon: '🧾', text: e.text, tone: mine ? 'bad' : 'info' });
        return;
      case 'go':
        if (!fast) showBanner({ icon: '🏁', text: e.text, tone: mine ? 'good' : 'info' }, 1600);
        return;
      case 'jail':
        jailPending.current.add(pid);
        if (!fast) showBanner({ icon: '🚔', text: `${nameOf(pid)} part en prison !`, tone: mine ? 'bad' : 'info' });
        return;
      case 'jailOut':
        patch((v) => ({ jailed: { ...v.jailed, [pid]: false } }));
        if (!fast) showBanner({ icon: '🔓', text: e.text, tone: 'info' }, 1600);
        return;
      case 'bank':
        patch((v) => ({ banked: { ...v.banked, [pid]: true } }));
        if (!fast) showBanner({ icon: '🏦', text: e.text, tone: fx.amount > 0 ? 'gold' : mine ? 'bad' : 'info' }, 2600);
        return;
      case 'bankOut':
        patch((v) => ({ banked: { ...v.banked, [pid]: false } }));
        if (!fast) showBanner({ icon: '🔓', text: e.text, tone: 'info' }, 1600);
        return;
      case 'bankRent':
        flash(fx.tile, 'bank');
        if (!fast) showBanner({ icon: '🏦', text: e.text, tone: 'gold' }, 2400);
        return;
      case 'jackpot':
        if (!fast) showBanner({ icon: '💰', text: e.text, tone: 'gold' });
        return;
      case 'build':
        flash(fx.tile, 'build', colorOf(pid));
        if (!fast) showBanner({ icon: fx.houses === 5 ? '🏨' : '🏠', text: e.text, tone: 'info' }, 1600);
        return;
      case 'sell':
        flash(fx.tile, 'sell');
        return;
      case 'mortgage':
        flash(fx.tile, 'mortgage');
        return;
      case 'auction':
        flash(fx.tile, 'auction');
        if (!fast) showBanner({ icon: '🔨', text: e.text, tone: 'gold' });
        return;
      case 'trade':
        if (!fast) showBanner({ icon: '🤝', text: e.text, tone: 'info' });
        return;
      case 'bankrupt':
        if (!fast) showBanner({ icon: '💥', text: e.text, tone: 'bad' }, 2800);
        return;
      case 'win':
        patch({ confetti: true });
        showBanner({ icon: '🏆', text: e.text, tone: 'gold' }, 5000);
        return;
    }
  }

  async function run() {
    running.current = true;
    while (queue.current.length && alive.current) {
      const batch = queue.current.shift()!;
      const fast = reduceMotion() || queue.current.length > 2;
      for (const e of batch.entries) {
        if (!e.fx || !alive.current) continue;
        await playFx(e, fast);
      }
      // Fin du lot : on aligne l'affichage sur l'état serveur et on montre les variations d'argent.
      const target = snapshot(batch.state);
      jailPending.current.clear();
      patch((v) => {
        const floats = [...v.floats];
        for (const [pid, m] of Object.entries(target.money)) {
          const before = v.money[pid];
          if (before !== undefined && before !== m) floats.push({ id: ++uid, playerId: pid, amount: m - before, born: Date.now() });
        }
        return {
          positions: target.positions, money: target.money, jailed: target.jailed, banked: target.banked,
          floats, busy: false, dice: batch.state.dice ?? v.dice,
          card: batch.state.lastCard ? v.card : null,
          confetti: batch.state.phase === 'over' ? v.confetti : false,
        };
      });
      setTimeout(() => patch((v) => ({ floats: v.floats.filter((f) => Date.now() - f.born < 1500) })), 1600);
    }
    running.current = false;
  }

  return view;
}

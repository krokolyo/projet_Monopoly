import type { Card, CardEffect, DeckId } from './types';

const c = (deck: DeckId, n: number, text: string, effect: CardEffect): Card => ({ id: `${deck}-${n}`, deck, text, effect });

export const DEFAULT_CARDS: Card[] = [
  c('chance', 1, 'Avancez jusqu\'à la case Départ.', { kind: 'moveTo', target: 0 }),
  c('chance', 2, 'Reculez de 3 cases.', { kind: 'moveBy', steps: -3 }),
  c('chance', 3, 'Allez directement en prison.', { kind: 'jail' }),
  c('chance', 4, 'Vous êtes libéré de prison. Gardez cette carte.', { kind: 'jailFree' }),
  c('chance', 5, 'Avancez jusqu\'à la gare la plus proche.', { kind: 'nearest', tileType: 'station' }),
  c('chance', 6, 'Avancez jusqu\'au service public le plus proche.', { kind: 'nearest', tileType: 'utility' }),
  c('chance', 7, 'Votre crypto s\'envole : recevez 150.', { kind: 'money', amount: 150 }),
  c('chance', 8, 'Excès de vitesse : payez 15.', { kind: 'money', amount: -15 }),
  c('chance', 9, 'Élu président du club : versez 50 à chaque joueur.', { kind: 'payEach', amount: 50 }),
  c('chance', 10, 'Rénovation : payez 25 par maison et 100 par hôtel.', { kind: 'repairs', perHouse: 25, perHotel: 100 }),
  c('chance', 11, 'La banque vous verse un dividende de 50.', { kind: 'money', amount: 50 }),
  c('chance', 12, 'Avancez de 2 cases.', { kind: 'moveBy', steps: 2 }),

  c('chest', 1, 'Erreur de la banque en votre faveur : recevez 200.', { kind: 'money', amount: 200 }),
  c('chest', 2, 'Frais médicaux : payez 50.', { kind: 'money', amount: -50 }),
  c('chest', 3, 'Vous héritez de 100.', { kind: 'money', amount: 100 }),
  c('chest', 4, 'C\'est votre anniversaire : chaque joueur vous donne 10.', { kind: 'collectEach', amount: 10 }),
  c('chest', 5, 'Vous êtes libéré de prison. Gardez cette carte.', { kind: 'jailFree' }),
  c('chest', 6, 'Allez directement en prison.', { kind: 'jail' }),
  c('chest', 7, 'Avancez jusqu\'à la case Départ.', { kind: 'moveTo', target: 0 }),
  c('chest', 8, 'Remboursement d\'impôts : recevez 20.', { kind: 'money', amount: 20 }),
  c('chest', 9, 'Prime d\'assurance : payez 50.', { kind: 'money', amount: -50 }),
  c('chest', 10, 'Vous gagnez un tournoi d\'e-sport : recevez 100.', { kind: 'money', amount: 100 }),
  c('chest', 11, 'Travaux de voirie : payez 40 par maison et 115 par hôtel.', { kind: 'repairs', perHouse: 40, perHotel: 115 }),
  c('chest', 12, 'Vide-grenier réussi : recevez 50.', { kind: 'money', amount: 50 }),
];

/** Cartes ajoutées aux paquets quand la règle du coin Banque est active. */
export const BANK_CARDS: Card[] = [
  c('chance', 13, 'Pardon bancaire : vous pouvez quitter la Banque. Gardez cette carte.', { kind: 'pardon' }),
  c('chest', 13, 'Votre banquier vous gracie : sortie de la Banque. Gardez cette carte.', { kind: 'pardon' }),
];

/** Effets proposés dans l'éditeur de cartes personnalisées. */
export const CUSTOM_EFFECT_KINDS: { kind: CardEffect['kind']; label: string; needsAmount: boolean }[] = [
  { kind: 'money', label: 'Gagner / payer de l\'argent', needsAmount: true },
  { kind: 'moveBy', label: 'Avancer / reculer de N cases', needsAmount: true },
  { kind: 'moveTo', label: 'Aller à la case n°', needsAmount: true },
  { kind: 'collectEach', label: 'Chaque joueur vous donne', needsAmount: true },
  { kind: 'payEach', label: 'Payer chaque joueur', needsAmount: true },
  { kind: 'jail', label: 'Aller en prison', needsAmount: false },
  { kind: 'jailFree', label: 'Carte sortie de prison', needsAmount: false },
  { kind: 'pardon', label: 'Carte Pardon (sortie de la Banque)', needsAmount: false },
  { kind: 'nearest', label: 'Aller à la gare la plus proche', needsAmount: false },
];

export function buildEffect(kind: CardEffect['kind'], amount: number): CardEffect {
  switch (kind) {
    case 'money': return { kind, amount };
    case 'moveBy': return { kind, steps: amount };
    case 'moveTo': return { kind, target: Math.max(0, Math.floor(amount)) };
    case 'collectEach': return { kind, amount: Math.abs(amount) };
    case 'payEach': return { kind, amount: Math.abs(amount) };
    case 'jail': return { kind };
    case 'jailFree': return { kind };
    case 'pardon': return { kind };
    case 'nearest': return { kind, tileType: 'station' };
    case 'repairs': return { kind, perHouse: Math.abs(amount), perHotel: Math.abs(amount) * 4 };
  }
}

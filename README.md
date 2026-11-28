# MonoKGB

Jeu de plateau immobilier multijoueur en ligne (2 à 8 joueurs), jouable dans le navigateur.
Achetez des terrains, construisez, négociez avec les autres joueurs et ruinez vos adversaires.

## Lancer le projet

Prérequis : [Node.js](https://nodejs.org) 20 ou plus.

```bash
npm install
npm run dev        # serveur (port 3001) + client Vite (http://localhost:5173)
```

En production :

```bash
npm run build      # compile le client dans client/dist
npm start          # le serveur sert le jeu sur http://localhost:3001 (variable PORT pour changer)
```

Pour jouer à plusieurs, partagez le lien d'invitation du salon (les autres joueurs doivent pouvoir joindre votre serveur).

## Fonctionnalités

- **Salons** publics ou privés avec code à 5 lettres et lien d'invitation, 2 à 8 joueurs, chat, choix de couleur, exclusion par l'hôte
- **3 plateaux** : Côte Express (32 cases, 2-4 joueurs), Métropole (40 cases), Galaxie (48 cases, 5-8 joueurs)
- **2 modes** : Classique (dernier survivant) et Tours limités (le plus riche gagne)
- **Règles réglables** : argent de départ, salaire, amende de prison, loyer doublé sur groupe complet, enchères, cagnotte du parc, pas de loyer en prison, construction équilibrée
- **Cartes personnalisées** : l'hôte crée ses propres cartes Chance/Trésor (argent, déplacement, prison…), en plus ou à la place des cartes par défaut
- Achat, loyers, maisons/hôtels, hypothèques, prison, doubles, enchères en temps réel, échanges entre joueurs, dettes et faillite
- Reconnexion automatique (2 minutes de grâce en partie)

## Structure

```
shared/   types, plateaux (maps.ts), cartes, calculs de règles partagés client/serveur
server/   Node + Express + Socket.IO
  src/game.ts    moteur de règles (toute la logique de jeu, côté serveur)
  src/rooms.ts   salons et paramètres
  src/index.ts   serveur HTTP/WebSocket
  src/sim.ts     simulation de centaines de parties de bots (npm run sim)
client/   React + Vite
```

Le serveur fait autorité : le client envoie des actions (`roll`, `buy`, `build`…), le moteur les valide et diffuse le nouvel état à tous.

## Ajouter un plateau

Dans `shared/src/maps.ts`, créez une map avec `makeMap` : 4 côtés de même longueur (les coins sont ajoutés automatiquement), puis ajoutez-la à `MAPS`. Les loyers sont calculés à partir du prix (`rentTable`). Le plateau s'affiche automatiquement quelle que soit sa taille.

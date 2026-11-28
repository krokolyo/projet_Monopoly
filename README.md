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
- **Plateaux du monde** avec les vrais drapeaux (API [flagcdn](https://flagcdn.com) pour les pays, Wikimedia Commons pour les régions françaises ; drapeau dessiné en CSS en secours hors ligne) : France (32 cases, régions), Europe (40), Amériques (40), Monde (48, 5-8 joueurs) — plus les classiques Côte Express, Métropole et Galaxie
- **Éditeur de plateau** : taille de 24 à 56 cases, groupes avec drapeau (8 motifs), édition de chaque case, devise et noms des paquets, import/export JSON, sauvegarde dans le navigateur, utilisable directement dans un salon
- **Feedback visuel** : dés animés, pions qui avancent case par case, bannières d'événements, cartes qui se retournent, gains/pertes flottants, flashs sur les cases achetées/louées/construites, confettis de victoire
- **Propriétés bien visibles** : cadre et badge à la couleur du propriétaire, ★ sur groupe complet, hachures si hypothéquée, survol d'un joueur = ses cases en surbrillance, vraies maisons et hôtels dessinés sur les cases
- **Aéroports** nommés d'après une ville voisine (ex. Paris → CDG), avec leur propre visuel (logo d'aéroport)
- **Case Prison** divisée en « Simple visite » et cellule : les pions se placent dans la bonne zone
- **Échanges** modifiables par leur auteur, contre-propositions possibles
- **Impôts proportionnels** : les cases taxe prélèvent un % du solde du joueur (ou un montant fixe, au choix dans l'éditeur)
- **Coin Banque** (règle facultative, remplace le Parc Gratuit) : on y encaisse la cagnotte puis on reste bloqué jusqu'à 3 tours (sortie par un double ou une carte Pardon) ; pendant ce temps, les loyers que l'on devrait toucher alimentent la cagnotte
- Raccourcis : `Espace` lancer / finir le tour, `A` acheter, `R` refuser
- **2 modes** : Classique (dernier survivant) et Tours limités (le plus riche gagne)
- **Règles réglables** : argent de départ, salaire, amende de prison, loyer doublé sur groupe complet, enchères, cagnotte du parc, pas de loyer en prison, construction équilibrée
- **Cartes personnalisées** : l'hôte crée ses propres cartes Chance/Trésor (argent, déplacement, prison…), en plus ou à la place des cartes par défaut
- Achat, loyers, maisons/hôtels, hypothèques, prison, doubles, enchères en temps réel, échanges entre joueurs, dettes et faillite
- Reconnexion automatique (2 minutes de grâce en partie)

## Structure

```
shared/   types, plateaux (maps.ts), cartes, calculs de règles partagés client/serveur
server/   Node + Express + Socket.IO
  src/game.ts    moteur de règles (toute la logique de jeu, côté serveur) ; chaque entrée du journal porte un effet `fx` typé
  src/rooms.ts   salons et paramètres
  src/index.ts   serveur HTTP/WebSocket
  src/sim.ts     simulation de centaines de parties de bots (npm run sim)
client/   React + Vite
  src/useGameFx.ts   rejoue les effets `fx` (animations) à partir de l'état serveur
  src/flag.ts        rendu CSS des drapeaux
```

Le serveur fait autorité : le client envoie des actions (`roll`, `buy`, `build`…), le moteur les valide et diffuse le nouvel état à tous.

## Ajouter un plateau

Le plus simple : l'**éditeur de plateau** (accueil → « Créer mon propre plateau », ou bouton dans le salon pour l'hôte). Le JSON exporté peut être réimporté ou partagé.

Pour un plateau intégré au jeu : dans `shared/src/maps.ts`, créez une map avec `makeMap` : 4 côtés de même longueur (les coins sont ajoutés automatiquement), puis ajoutez-la à `MAPS`. Un groupe peut porter un drapeau (`flag: { pattern, colors }`, voir `FLAGS`). Les loyers sont calculés à partir du prix (`rentTable`). Le plateau s'affiche automatiquement quelle que soit sa taille ; la case Départ est en haut à gauche et le parcours tourne dans le sens horaire.

Les plateaux personnalisés sont validés côté serveur par `validateMap` (taille multiple de 4 entre 24 et 56, coins fixes, bornes sur les prix et les noms).

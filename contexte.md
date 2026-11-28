Contexte du Projet : MonoKGB
1. Vue d'ensemble et Identité
Nom du projet : MonoKGB (Projet / Marque originale, sans rapport avec l'agence soviétique).
Concept : Jeu de plateau multijoueur en ligne sur navigateur, inspiré des mécaniques modernes et fluides de Richup.io et du Monopoly classique.
Identité visuelle / Thème : Interface moderne, réactive, épurée et accessible directement via navigateur (Desktop & Mobile responsive), capable d'accueillir différents thèmes visuels selon la map choisie.
Objectif : Créer une expérience multijoueur fluide, hautement personnalisable, sans téléchargement, permettant des parties rapides ou longues entre amis ou avec des bots.
2. Fonctionnalités Clés (Cahier des Charges)
A. Gestion des Joueurs et des Salons (Lobbies)
Capacité : De 2 à 8 joueurs simultanés par partie.
Types de joueurs : Joueurs humains (via lien d'invitation / code de salle) et Bots (IA avec différents niveaux de difficulté pour combler les places ou jouer en solo).
Système de Lobby :
Création de salle publique ou privée (avec mot de passe ou lien direct).
Choix du pion/avatar et de la couleur.
Chat textuel en temps réel dans le lobby et en jeu (avec journal d'événements de la partie).
Paramétrage complet des règles par l'hôte avant le lancement.
B. Plateaux (Maps) & Tailles Dynamiques
Le système de plateau ne doit pas être codé en dur mais piloté par des données (Data-Driven / JSON) pour permettre une extensibilité maximale :
Tailles variables :
Petit plateau (ex: 24 à 32 cases) : Idéal pour 2-4 joueurs ou des parties rapides.
Plateau standard (40 cases) : Classique pour 4-6 joueurs.
Grand plateau (48 à 56 cases) : Conçu pour 6-8 joueurs afin d'éviter la saturation et prolonger la stratégie.
Maps multiples : Plusieurs environnements prédéfinis (ex: Classique, Monde, Futuriste, Ville Moderne, etc.) avec leurs propres noms de cases, devises et visuels.
C. Modes de Jeu & Règles Personnalisables
À l'instar de Richup.io, l'hôte doit pouvoir activer/désactiver des règles avancées :
Modes de jeu :
Classique : Dernier joueur non en faillite gagne.
Partie Rapide (Blitz) : Distribution aléatoire de quelques propriétés au départ, limite de temps ou de tours.
Survie / Mort Subite : Augmentation progressive des loyers après un certain nombre de tours.
Règles modulables (Toggles) :
Argent au Parc Gratuit (cagnotte des taxes).
Double salaire sur la case Départ.
Enchères obligatoires si un joueur refuse d'acheter une propriété.
Pas de loyer perçu en prison.
Échanges/Négociations libres entre joueurs (argent, propriétés, cartes "Sortie de prison").
Vente/Hypothèque instantanée.
D. Système de Cartes Personnalisées
Types de paquets : Cartes "Chance" et "Caisse de Communauté" (renommables et adaptables selon la map choisie).
Éditeur / Importation : Possibilité pour l'hôte de créer ses propres cartes (texte + effet mécanique parmi une liste d'actions prédéfinies : gain/perte d'argent, déplacement, aller en prison, réparation par bâtiment, carte conservable, etc.) et de sauvegarder/importer son deck en JSON.
3. Architecture Technique Recommandée
Stack Suggérée (Moderne, Performante & Temps Réel)
Langage global : TypeScript (strict) sur l'ensemble du projet pour partager les types entre le client et le serveur.
Frontend :
Framework : React (avec Vite) ou Next.js.
Styling : Tailwind CSS (pour une UI rapide, moderne et responsive).
Rendu du plateau : DOM/CSS Grid (très flexible pour les cartes et animations UI) ou Canvas / PixiJS (si animations complexes). Recommandation : CSS Grid / Flexbox + Framer Motion pour la clarté du texte et l'accessibilité sur navigateur.
Gestion d'état : Zustand.
Backend & Temps Réel :
Runtime : Node.js.
Communication temps réel : Socket.io ou Colyseus (framework dédié aux jeux multijoueurs avec gestion d'état synchronisé).
Architecture Server-Authoritative : Toute la logique du jeu (lancers de dés, transactions, vérification des règles, tour par tour) s'exécute côté serveur pour éviter toute triche et garantir la synchronisation entre les 8 joueurs.
Persistance (Optionnelle dans un premier temps) :
Stockage en mémoire (RAM / Redis) pour les parties actives.
Base de données légère (PostgreSQL / SQLite / Supabase) uniquement si besoin de sauvegarder les maps/decks personnalisés créés par la communauté.
4. Structure des Données (Modèles Clés)
L'agent devra structurer les données autour d'un schéma JSON clair pour les plateaux :
```json
{
  "mapId": "classic_standard",
  "name": "Plateau Classique",
  "size": 40,
  "currency": "$",
  "startingMoney": 1500,
  "tiles": [
    {
      "index": 0,
      "type": "START",
      "name": "Départ",
      "reward": 200
    },
    {
      "index": 1,
      "type": "PROPERTY",
      "group": "brown",
      "name": "Boulevard de Belleville",
      "price": 60,
      "rent": [2, 10, 30, 90, 160, 250],
      "houseCost": 50
    }
  ],
  "decks": {
    "chance": [
      {
        "id": "c1",
        "title": "Gain inattendu",
        "description": "La banque vous verse un dividende. Recevez 150$.",
        "action": { "type": "ADD_MONEY", "amount": 150 }
      }
    ]
  }
}
```
5. Plan de Développement (Phases / MVP)
L'agent Claude devra procéder de manière itérative :
Phase 1 : Architecture & Moteur de jeu (Core Engine)
Initialiser le monorepo (Client + Serveur TypeScript).
Créer le moteur de règles pur (machine à états : `WAITING`, `ROLL_DICE`, `MOVING`, `ACTION_REQUIRED`, `AUCTION`, `TRADE`, `END_TURN`, `GAME_OVER`).
Implémenter le schéma JSON des plateaux (commencer avec une map de 32 ou 40 cases).
Phase 2 : Multijoueur & Lobby
Mettre en place Socket.io pour la création de salles (2 à 8 joueurs).
Synchroniser l'état du plateau en temps réel avec reconnexion automatique en cas de rafraîchissement de page.
Phase 3 : Interface Utilisateur (UI/UX)
Plateau central dynamique s'adaptant automatiquement au nombre de cases (calcul dynamique des côtés du carré).
Panneau latéral des joueurs (solde, propriétés possédées, statut prison).
Modales d'achat, d'enchères, d'échanges (Trade) et de gestion de propriétés (hypothèque, construction).
Phase 4 : Personnalisation & Modes de jeu
Ajout du sélecteur de taille de map et de modes de jeu.
Création de l'interface d'édition de cartes personnalisées.
Ajout de bots simples pour tester et jouer en sous-nombre.
6. Directives pour l'Agent (Claude)
Qualité du code : Code modulaire, typé avec TypeScript, séparation stricte entre la logique métier (moteur de jeu) et l'affichage (composants React).
Expérience Utilisateur (UX) : Privilégier la fluidité (animations rapides, raccourcis clavier, indicateurs visuels clairs sur le tour en cours et les cases achetable/hypothécaire).
Extensibilité : Ne jamais coder en dur la taille du plateau (40 cases) ; toujours calculer la géométrie du plateau en fonction de `map.tiles.length` (divisible par 4 pour un plateau carré).
Communication : Toujours proposer des étapes claires, valider l'architecture avant de générer de gros blocs de code, et documenter les structures de données.
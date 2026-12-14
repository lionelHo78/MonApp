# Architecture et fonctionnement technique

## Vue d'ensemble

L'application est séparée en deux parties :

| Composant | Responsabilité |
|---|---|
| Frontend `apps/liste-courses/` | Interface, état local, cache hors-ligne, client API et WebSocket |
| Serveur `server/` | Authentification, règles d'accès, persistance SQLite, diffusion temps réel |

Le frontend est un site statique sans compilation, composé de modules ES natifs. Le serveur est une application Node.js qui expose une API REST et un point WebSocket. En local, il peut aussi servir le frontend.

```text
Navigateur (GitHub Pages)
├── index.html
├── config.js ──► URL de l'API
├── app.js ─────► état, routage, vues
├── api.js ─────► HTTP + session + cache + file d'attente
├── realtime.js ► WebSocket
├── offline.js ─► localStorage
└── sw.js ──────► coque PWA

                 HTTPS / WSS
                      │
Serveur (Render, Fly, VPS, Docker…)
├── Express : /api/*
├── WebSocket : /ws
├── SQLite : app.sqlite
└── JWT HS256 + scrypt
```

## Frontend

### Modules

| Module | Rôle |
|---|---|
| `config.js` | `apiBaseUrl` et `buildVersion`, remplacés au déploiement |
| `app.js` | État global, routage par hash, rendu des vues, actions |
| `api.js` | Requêtes, session, gestion des erreurs, cache de secours, file des mutations |
| `offline.js` | Lecture/écriture du cache et de la file dans `localStorage` |
| `realtime.js` | Connexion WebSocket, abonnement au foyer, reconnexion exponentielle |
| `ui.js` | Création de nœuds DOM, icônes SVG, toasts, modales, dates |
| `sw.js` | Cache de la coque applicative, stratégie réseau puis cache |
| `manifest.webmanifest` | Installation PWA |

### Routage

Le routage utilise le hash pour rester compatible avec GitHub Pages :

| Route | Vue |
|---|---|
| `#/login` | Connexion |
| `#/register` | Création de compte |
| `#/invite/:token` | Aperçu et acceptation d'une invitation |
| `#/app` | Redirection vers la dernière liste |
| `#/app/list/:id` | Liste courante |
| `#/app/stats` | Statistiques |
| `#/app/members` | Membres et invitations |
| `#/app/settings` | Réglages |

### État et rendu

`app.js` maintient un état unique (session, foyer, listes, articles, statistiques, filtres, statut réseau). Un appel à `render()` reconstruit la vue concernée avec des nœuds DOM créés par `ui.js`. Les champs actifs conservent leur identifiant, leur valeur et leur sélection de texte entre deux rendus.

### Mode hors-ligne

- Les réponses `GET` sont mises en cache dans `localStorage`, par utilisateur et par chemin : `mes.cache.v1.<userId>.<path>`.
- Les écritures qui échouent pour raison réseau sont placées dans une file `mes.outbox.v1`.
- Chaque création envoie un identifiant généré par le client (`id`) : le serveur le réutilise, ce qui rend le rejeu idempotent.
- La file est rejouée au retour en ligne, à l'ouverture de l'application, après une reconnexion WebSocket ou manuellement depuis les réglages.
- Le service worker conserve la coque (HTML, CSS, JS) pour démarrer sans réseau.

Clés locales principales :

| Clé | Contenu |
|---|---|
| `mes.session.v1` | Jeton et profil |
| `mes.household.v1` | Foyer sélectionné |
| `mes.pendingInvite.v1` | Invitation en attente |
| `mes.lastList.v1.<householdId>` | Dernière liste ouverte par foyer |
| `mes.outbox.v1` | Mutations en attente |
| `mes.cache.v1.*` | Cache des réponses |

### Temps réel

`realtime.js` ouvre `ws(s)://<api>/ws?token=<jwt>` puis envoie `{ type: "subscribe", householdId }`. Le serveur répond `subscribed` et diffuse ensuite les changements du foyer. Le client regroupe les événements (debounce) et recharge la vue courante. Une reconnexion avec délai croissant est prévue ; un rafraîchissement périodique sert de secours si le WebSocket est indisponible.

## Serveur

### Technologies

- **Express 5** pour l'API REST et les fichiers statiques optionnels.
- **better-sqlite3** pour une base locale synchrone et transactionnelle.
- **ws** pour le WebSocket.
- **scrypt** (module `crypto`) pour les mots de passe, **JWT HS256** pour les jetons.
- Aucun ORM ni service externe.

### Modèle de données

| Table | Contenu |
|---|---|
| `users` | Comptes (e-mail unique, nom, empreinte du mot de passe) |
| `households` | Foyers |
| `memberships` | Appartenance et rôle (`owner`, `admin`, `member`) |
| `invitations` | Liens d'invitation, rôle, expiration, acceptation |
| `lists` | Listes (nom, magasin, statut actif/archivé) |
| `items` | Articles (catégorie, quantité, achat, position) |
| `purchases` | Journal durable des achats pour les statistiques |
| `activity` | Historique des actions du foyer |

Les clés étrangères sont activées, le mode WAL est utilisé et les suppressions de foyer ou de liste se propagent en cascade.

### Sécurité

- Mots de passe hachés avec scrypt et sel aléatoire ; comparaison à temps constant.
- Jetons JWT signés HS256, durée de validité configurable (30 jours par défaut).
- Contrôle d'accès à chaque route : appartenance au foyer et rôle minimum.
- Limitation de débit sur l'inscription, la connexion et le changement de mot de passe.
- CORS restreint aux origines configurées ; WebSocket vérifie aussi l'origine.
- Les invitations peuvent être nominatives et expirent.
- En production, `JWT_SECRET` est obligatoire et aucune valeur par défaut n'est acceptée.

### API et temps réel

Le détail des routes est documenté dans [`server/README.md`](../../server/README.md). Les réponses suivent une convention JSON en camelCase ; les dates sont des chaînes ISO 8601.

Les changements sont publiés sur un bus interne avec `{ householdId, listId, type }`. Le WebSocket les renomme en `change` avec `changeType` pour ne pas masquer le type d'enveloppe.

## Limites connues

- Le propriétaire ne peut pas transférer la propriété du foyer (seule la suppression est possible).
- Il n'y a pas d'envoi d'e-mail : les invitations se partagent par lien.
- La réorganisation manuelle des articles existe côté API mais pas encore dans l'interface.
- Le serveur est mono-instance : SQLite et le WebSocket supposent un seul processus.
- Un Codespace GitHub n'est pas un hébergement permanent.

# Serveur — Ma Liste

API REST et synchronisation temps réel pour l'application de courses `apps/liste-courses`.

- **Stack :** Node.js ≥ 22.9, Express 5, `better-sqlite3`, `ws`.
- **Base :** SQLite (un seul fichier, aucune base externe à installer).
- **Auth :** e-mail + mot de passe (scrypt), jetons JWT HS256.
- **Temps réel :** WebSocket `/ws`, diffusion des changements par foyer.
- **Frontend :** peut être servi par ce serveur (mode local) ou par GitHub Pages.

## Démarrage rapide

```bash
cd server
npm install
npm start
```

Le serveur écoute sur `http://localhost:3000`, sert le frontend et crée la base dans `server/data/app.sqlite` (si lancé depuis `server/`). Le secret JWT est généré automatiquement en développement.

Mode développement avec rechargement :

```bash
npm run dev
```

## Configuration

Copier `.env.example` en `.env` et adapter les valeurs. Toutes les variables sont optionnelles en développement.

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `HOST` | `0.0.0.0` | Interface d'écoute |
| `DATA_DIR` | `./data` | Dossier de la base SQLite et du secret JWT |
| `JWT_SECRET` | généré | **Obligatoire en production** (`NODE_ENV=production`) |
| `TOKEN_TTL_SECONDS` | 30 jours | Durée de validité des jetons |
| `CORS_ORIGINS` | origines connues | Origines autorisées, séparées par des virgules |
| `PUBLIC_APP_URL` | URL GitHub Pages | Base des liens d'invitation |
| `INVITATION_TTL_DAYS` | `7` | Durée de validité d'une invitation |
| `SERVE_FRONTEND` | `true` | Sert `apps/liste-courses` depuis le serveur |
| `FRONTEND_DIR` | `../apps/liste-courses` | Chemin du frontend à servir |

En production, définir au minimum :

```bash
NODE_ENV=production
JWT_SECRET=<chaîne aléatoire de 48 octets>
DATA_DIR=/data
CORS_ORIGINS=https://lionelho78.github.io
PUBLIC_APP_URL=https://lionelho78.github.io/mesApplications/liste-courses
```

## API

Toutes les routes sont préfixées par `/api`. Les réponses d'erreur ont la forme `{ "error": { "code", "message" } }`.

### Authentification

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Créer un compte (`displayName`, `email`, `password`) |
| `POST` | `/api/auth/login` | Se connecter (`email`, `password`) |
| `GET` | `/api/auth/me` | Profil et foyers de l'utilisateur connecté |
| `PATCH` | `/api/auth/me` | Modifier le nom affiché |
| `POST` | `/api/auth/me/password` | Changer le mot de passe |

### Foyers et membres

| Méthode | Route | Rôle minimum |
|---|---|---|
| `GET` | `/api/households` | membre |
| `POST` | `/api/households` | connecté |
| `PATCH` | `/api/households/:id` | admin |
| `DELETE` | `/api/households/:id` | propriétaire |
| `GET` | `/api/households/:id/members` | membre |
| `PATCH` | `/api/households/:id/members/:userId` | propriétaire |
| `DELETE` | `/api/households/:id/members/:userId` | admin (voir règles) |
| `GET` | `/api/households/:id/invitations` | admin |
| `POST` | `/api/households/:id/invitations` | admin |
| `DELETE` | `/api/households/:id/invitations/:invitationId` | admin |
| `GET` | `/api/households/:id/activity` | membre |
| `GET` | `/api/households/:id/stats` | membre |

### Invitations

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/api/invitations/:token` | Aperçu public (foyer, rôle, validité) |
| `POST` | `/api/invitations/:token/accept` | Rejoindre le foyer (connecté) |

### Listes et articles

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/api/households/:id/lists` | Listes du foyer (`?status=active\|archived`) |
| `POST` | `/api/households/:id/lists` | Créer une liste |
| `GET` | `/api/lists/:id` | Liste + articles + rôle |
| `PATCH` | `/api/lists/:id` | Renommer / changer de magasin |
| `DELETE` | `/api/lists/:id` | Supprimer |
| `POST` | `/api/lists/:id/archive` | Archiver |
| `POST` | `/api/lists/:id/reopen` | Rouvrir |
| `POST` | `/api/lists/:id/duplicate` | Dupliquer |
| `POST` | `/api/lists/:id/clear-done` | Supprimer les articles achetés |
| `GET` | `/api/lists/:id/items` | Articles |
| `POST` | `/api/lists/:id/items` | Ajouter un article |
| `PATCH` | `/api/items/:id` | Modifier / cocher un article |
| `DELETE` | `/api/items/:id` | Supprimer un article |
| `POST` | `/api/lists/:id/items/reorder` | Réordonner |

Les créations acceptent un `id` généré par le client : il garantit l'idempotence lorsqu'une modification hors-ligne est rejouée.

## Temps réel

Connexion : `ws(s)://<serveur>/ws?token=<jwt>`.

Le client envoie ensuite :

```json
{ "type": "subscribe", "householdId": "…" }
```

Le serveur répond `{ "type": "subscribed", "householdId": "…" }` puis diffuse à tous les membres du foyer :

```json
{ "type": "change", "changeType": "item.updated", "householdId": "…", "listId": "…" }
```

L'application cliente recharge alors les données concernées.

## Rôles

- **owner** : propriétaire unique du foyer, peut tout faire, y compris supprimer le foyer et nommer des admins.
- **admin** : gère les listes, les articles et les invitations, peut retirer des membres.
- **member** : consulte et modifie les listes ; ne peut pas inviter ni changer les rôles.

Un membre peut quitter un foyer de lui-même. Un propriétaire ne peut pas être retiré : il doit d'abord supprimer le foyer ou transférer la propriété (non implémenté).

## Tests

```bash
npm test
```

Les tests d'intégration couvrent l'inscription, les foyers, les listes, les articles, les invitations, l'isolation entre foyers, l'archivage et le temps réel.

## Déploiement

Le serveur est portable : Codespaces, Render, Fly.io, VPS, Docker…

### GitHub Codespaces — pour tester uniquement

Un Codespace **n'est pas un hébergement 24/7** :

- il s'arrête après une période d'inactivité ;
- son URL publique change lorsqu'il est recréé.

Pour une démonstration :

1. `cd server && npm start`
2. Rendre le port `3000` public (onglet **Ports**).
3. Renseigner l'URL du port dans la variable de dépôt `API_BASE_URL` (GitHub → Settings → Secrets and variables → Actions → Variables), puis relancer le workflow Pages.

En cas d'arrêt du Codespace, relancer le serveur et utiliser « Configurer l'URL » dans l'application si l'URL a changé.

### Render / Fly.io / VPS

- Commande de démarrage : `npm start` depuis `server/`.
- Variables d'environnement : voir la section Configuration.
- Monter un volume persistant sur `DATA_DIR` (sinon la base est perdue à chaque redéploiement).
- Autoriser l'origine GitHub Pages dans `CORS_ORIGINS`.
- Activer HTTPS : le navigateur exige `wss://` lorsque la page est servie en HTTPS.

### Docker

```bash
cd server
docker build -t ma-liste-server .
docker run -d --name ma-liste \
  -p 3000:3000 \
  -v ma-liste-data:/data \
  -e NODE_ENV=production \
  -e JWT_SECRET="$(openssl rand -hex 48)" \
  -e DATA_DIR=/data \
  -e CORS_ORIGINS=https://lionelho78.github.io \
  -e PUBLIC_APP_URL=https://lionelho78.github.io/mesApplications/liste-courses \
  ma-liste-server
```

## Sauvegarde

Toute la donnée tient dans `DATA_DIR/app.sqlite` (et `DATA_DIR/.jwt-secret`). Copier ces fichiers à l'arrêt du serveur, ou utiliser une sauvegarde périodique du volume.

## Structure

```text
server/
├── src/
│   ├── index.js        point d'entrée HTTP + WebSocket
│   ├── app.js          assemblage Express et middlewares
│   ├── config.js       configuration par environnement
│   ├── db.js           schéma SQLite et migrations
│   ├── access.js       règles d'accès et sérialisation
│   ├── realtime.js     WebSocket et diffusion
│   ├── security.js     scrypt et JWT
│   ├── middleware/     authentification et limitation de débit
│   └── routes/         auth, foyers, invitations, listes, articles
├── test/api.test.js    tests d'intégration
├── .env.example
└── Dockerfile
```

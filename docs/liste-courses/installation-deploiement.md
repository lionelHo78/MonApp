# Installation et déploiement

L'application se compose de deux parties à déployer séparément :

1. le **frontend** statique, publié sur GitHub Pages ;
2. le **serveur** (API + WebSocket), hébergé sur une machine toujours accessible.

## Prérequis

- Node.js **22.9 ou supérieur** pour le serveur.
- Un compte GitHub pour GitHub Pages et GitHub Actions.
- Un hébergement pour le serveur (Render, Fly.io, VPS, Docker, Codespaces pour tester…).

## Utilisation locale

```bash
cd server
npm install
npm start
```

Ouvrir <http://localhost:3000>. Le serveur sert alors l'application et l'API sur la même origine, ce qui évite toute configuration CORS.

Pour développer avec rechargement automatique :

```bash
cd server
npm run dev
```

La base est créée dans `server/data/` (ou dans `DATA_DIR`). Les tests se lancent avec :

```bash
cd server
npm test
```

## Emplacement dans le dépôt

```text
mesApplications/
├── apps/
│   └── liste-courses/
│       ├── index.html
│       ├── app.js
│       ├── api.js
│       ├── offline.js
│       ├── realtime.js
│       ├── ui.js
│       ├── style.css
│       ├── config.js
│       ├── sw.js
│       ├── manifest.webmanifest
│       └── icon.svg
├── server/
│   ├── src/
│   ├── test/
│   ├── Dockerfile
│   └── README.md
├── docs/
│   └── liste-courses/
└── .github/
    └── workflows/
        └── deploy-liste-courses.yml
```

## Déployer le serveur

### Render / Fly.io / VPS

- **Répertoire de travail :** `server/`
- **Installation :** `npm ci --omit=dev`
- **Démarrage :** `npm start`
- **Dossier persistant :** monter un volume sur `DATA_DIR` (par exemple `/data`). Sans volume, la base SQLite est perdue à chaque redéploiement.
- **Variables minimales en production :**

```bash
NODE_ENV=production
JWT_SECRET=<chaîne aléatoire de 48 octets>
DATA_DIR=/data
CORS_ORIGINS=https://lionelho78.github.io
PUBLIC_APP_URL=https://lionelho78.github.io/mesApplications/liste-courses
```

Générer un secret :

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Le serveur doit être accessible en **HTTPS** : une page GitHub Pages en HTTPS ne peut appeler qu'une API HTTPS et un WebSocket `wss://`.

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

L'image ne sert que l'API (`SERVE_FRONTEND=false`) ; le frontend est publié par GitHub Pages.

### GitHub Codespaces — pour tester uniquement

Un Codespace démarre rapidement et convient à une démonstration, mais **ce n'est pas un hébergement 24/7** :

- il s'arrête après une période d'inactivité ;
- son URL publique peut changer lorsqu'il est recréé.

Procédure :

1. `cd server && npm start`
2. Dans l'onglet **Ports**, rendre le port `3000` public et copier l'URL.
3. Renseigner cette URL dans la variable de dépôt `API_BASE_URL` (voir ci-dessous) ou directement dans l'application via « Configurer le serveur ».
4. Après une reprise du Codespace, relancer le serveur et mettre à jour l'URL si nécessaire.

## Déployer le frontend sur GitHub Pages

Le workflow `.github/workflows/deploy-liste-courses.yml` publie les applications de `apps/`.

### Variable `API_BASE_URL`

Dans le dépôt : **Settings → Secrets and variables → Actions → Variables → New repository variable**.

| Nom | Exemple |
|---|---|
| `API_BASE_URL` | `https://ma-liste-api.onrender.com` |

Le workflow remplace `__API_BASE_URL__` dans `_site/liste-courses/config.js` et `__BUILD_VERSION__` par le début du SHA du commit. Sans variable, l'application utilise la même origine que la page (utile en local).

### Déclenchement

Le déploiement se lance à chaque push sur `main` modifiant `apps/**` ou le workflow. Il peut aussi être lancé manuellement depuis **Actions → Deploy applications → Run workflow**.

Le frontend est publié sur :

**https://lionelho78.github.io/mesApplications/liste-courses/**

## Ordre de déploiement conseillé

1. Déployer le serveur et vérifier `GET /api/health`.
2. Renseigner `CORS_ORIGINS` avec `https://lionelho78.github.io`.
3. Ajouter la variable `API_BASE_URL`.
4. Lancer le workflow Pages.
5. Ouvrir l'application, créer un compte et un foyer.
6. Vérifier la synchronisation avec un second navigateur.

## Vérification après publication

- Le workflow GitHub Actions est en **Success**.
- L'application se charge et propose la connexion.
- La création de compte et de foyer fonctionne.
- Une liste et un article sont créés puis conservés après rechargement.
- Un second appareil voit les modifications en temps réel.
- Le mode hors-ligne conserve un article puis le synchronise.
- Le lien d'invitation permet à un autre compte de rejoindre le foyer.
- La page Statistiques affiche les achats.
- L'application est installable (PWA).

## Sauvegarde et restauration

La base SQLite (`DATA_DIR/app.sqlite`) et le secret (`DATA_DIR/.jwt-secret`) contiennent l'essentiel. Sauvegarder le volume ou copier ces fichiers serveur arrêté. Pour restaurer, replacer les fichiers dans `DATA_DIR` et redémarrer.

## Dépannage

| Symptôme | Piste |
|---|---|
| « Serveur injoignable » | Vérifier l'URL dans les réglages, l'état du serveur et `GET /api/health` |
| Erreur CORS | Ajouter l'origine exacte du frontend dans `CORS_ORIGINS` |
| WebSocket refusé | Utiliser HTTPS côté page et `wss://` côté serveur ; vérifier l'origine |
| Déconnexion immédiate | `JWT_SECRET` différent entre deux instances, ou base réinitialisée |
| Données perdues après redéploiement | Volume persistant manquant sur `DATA_DIR` |
| Le serveur refuse de démarrer en production | `JWT_SECRET` absent |

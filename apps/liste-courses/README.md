# Ma Liste — courses en famille

Application de listes de courses partagées, en français, pensée pour un foyer.

- **Frontend :** HTML, CSS et JavaScript natifs (modules ES), sans étape de compilation.
- **Backend :** serveur Node.js/Express + SQLite, avec synchronisation temps réel par WebSocket.
- **Hébergement :** frontend sur GitHub Pages, API sur un petit serveur (Render, Fly.io, VPS, Docker…).
- **Hors-ligne :** l'application conserve les données et les modifications en attente sur l'appareil.

## Fonctionnalités

- Comptes e-mail + mot de passe, plusieurs utilisateurs par foyer.
- Rôles **propriétaire**, **administrateur**, **membre** et invitations par lien.
- Plusieurs listes par foyer, archivage, duplication, renommage.
- Articles classés par catégorie, quantité, filtres et progression.
- Synchronisation temps réel entre les appareils.
- Historique d'activité et statistiques (achats, top articles, activité mensuelle).
- Mode hors-ligne avec file d'attente des modifications et installation PWA.

## Démarrer en local

Le plus simple : lancer le serveur, qui sert aussi cette application.

```bash
cd server
npm install
npm start
```

Ouvrir ensuite <http://localhost:3000>.

En local, `config.js` contient encore les marqueurs `__API_BASE_URL__` : l'application utilise automatiquement le serveur qui sert la page.

## Déploiement

1. Déployer le serveur (voir [`server/README.md`](../../server/README.md)) et noter son URL HTTPS.
2. Dans GitHub : **Settings → Secrets and variables → Actions → Variables**, ajouter `API_BASE_URL` avec l'URL du serveur.
3. Pousser sur `main` : le workflow remplace les marqueurs dans `config.js` et publie l'application sur GitHub Pages.

L'URL du serveur peut aussi être saisie depuis l'application (« Configurer le serveur »), pratique si elle change.

> **Codespaces :** pratique pour tester, mais un Codespace s'arrête après inactivité et son URL peut changer. Pour un usage familial quotidien, préférer un hébergement toujours actif.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Coque de l'application et chargement des modules |
| `config.js` | URL de l'API et version, injectées au déploiement |
| `app.js` | État, routage, vues et actions de la SPA |
| `api.js` | Client HTTP, session, cache et file de synchronisation |
| `offline.js` | Cache `localStorage` et file des mutations |
| `realtime.js` | Client WebSocket avec reconnexion |
| `ui.js` | Composants DOM, icônes, toasts, modales, dates |
| `style.css` | Charte responsive et mode sombre |
| `sw.js` | Service worker de la coque PWA |
| `manifest.webmanifest` | Métadonnées d'installation |
| `icon.svg` | Icône de l'application |

## Données et confidentialité

Les données sont stockées sur le serveur que vous hébergez. Le navigateur conserve un cache local pour le mode hors-ligne ; il est propre à chaque compte sur l'appareil et peut être vidé depuis les réglages.

## Documentation

La documentation détaillée se trouve dans [`docs/liste-courses`](../../docs/liste-courses/README.md).

# Mes applications

Ce dépôt regroupe mes petites applications web personnelles.

## Applications

| Application | Dossier | État |
|---|---|---|
| Ma Liste — courses en famille | [apps/liste-courses](apps/liste-courses/) | En service |

## Architecture

Les applications de `apps/` sont des sites statiques, publiés sur GitHub Pages. Elles peuvent s'appuyer sur le serveur mutualisé de [`server/`](server/), qui fournit l'authentification, la persistance SQLite et la synchronisation temps réel.

```text
apps/          frontends statiques (GitHub Pages)
server/        API Node.js + SQLite + WebSocket
docs/          documentation fonctionnelle et technique
```

## Ma Liste

Application de courses partagée par un foyer :

- comptes e-mail + mot de passe, rôles et invitations ;
- plusieurs listes, articles par catégorie, archivage et duplication ;
- synchronisation temps réel entre les appareils ;
- mode hors-ligne et installation PWA ;
- historique et statistiques d'achat.

Démarrage local :

```bash
cd server
npm install
npm start
```

L'application est alors servie sur <http://localhost:3000>.

## Documentation

- [Documentation générale](docs/README.md)
- [Ma Liste — documentation](docs/liste-courses/README.md)
- [Serveur — configuration et API](server/README.md)

## Ajouter une application

1. Créer un dossier dédié dans `apps/`.
2. Y placer les fichiers de l'application (`index.html`, CSS, JavaScript, etc.).
3. Ajouter ou adapter un workflow GitHub Actions pour son déploiement.
4. Documenter l'application dans ce README.

Chaque application doit rester autonome afin de pouvoir évoluer et être déployée indépendamment.

## Déploiement

Le frontend est publié par GitHub Pages via GitHub Actions. L'URL de l'API est injectée au déploiement par la variable de dépôt `API_BASE_URL`. Les détails sont dans [docs/liste-courses/installation-deploiement.md](docs/liste-courses/installation-deploiement.md).

## Tests

```bash
cd server
npm test
```

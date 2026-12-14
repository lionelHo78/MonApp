# Ma Liste — Liste de courses familiale

## Présentation

**Ma Liste** est une application de courses partagée par un foyer. Chaque membre se connecte avec son propre compte et retrouve les mêmes listes, mises à jour en temps réel.

- **Application en ligne :** https://lionelho78.github.io/mesApplications/liste-courses/
- **Frontend :** `apps/liste-courses/` (HTML, CSS, JavaScript natifs).
- **Serveur :** `server/` (Node.js, Express, SQLite, WebSocket).
- **Hébergement :** GitHub Pages pour l'interface, petit serveur pour l'API.
- **Données :** base SQLite sur le serveur + cache local pour le mode hors-ligne.

## Sommaire

1. [Fonctionnalités et guide utilisateur](fonctionnalites.md)
2. [Architecture et fonctionnement technique](architecture.md)
3. [Installation et déploiement](installation-deploiement.md)
4. [Pistes d'évolution](evolutions.md)

## Principe

Un **foyer** rassemble des membres et des listes. Le créateur du foyer en est le **propriétaire** ; il peut nommer des **administrateurs**, qui gèrent les membres et les invitations. Un **membre** participe aux listes sans pouvoir inviter.

Les invitations se partagent par lien : aucun envoi d'e-mail n'est nécessaire. Un lien peut être réservé à une adresse e-mail et expire après quelques jours.

Le serveur diffuse chaque changement aux autres membres connectés. Si le réseau disparaît, l'application continue de fonctionner avec les données enregistrées et rejoue les modifications au retour de la connexion.

## Documentation associée

- [`apps/liste-courses/README.md`](../../apps/liste-courses/README.md) — démarrage rapide du frontend.
- [`server/README.md`](../../server/README.md) — configuration, API, déploiement du serveur.

## Maintenance

À chaque évolution :

- mettre à jour le guide utilisateur si le comportement visible change ;
- mettre à jour l'architecture si le modèle de données, l'API ou la synchronisation change ;
- lancer `npm test` dans `server/` ;
- vérifier le parcours complet dans un navigateur (connexion, liste, hors-ligne, invitation) ;
- vérifier le déploiement GitHub Actions et la variable `API_BASE_URL`.

# Ma Liste — Liste de courses

## Présentation

**Ma Liste** est une application web légère qui permet de préparer une liste de courses, de classer les articles et de suivre les achats au fur et à mesure. Elle est conçue pour être utilisée depuis un navigateur, sur ordinateur ou mobile.

- **Application en ligne :** https://lionelho78.github.io/mesApplications/liste-courses/
- **Code source :** `apps/liste-courses/`
- **Technologies :** HTML, CSS et JavaScript natifs.
- **Hébergement :** GitHub Pages.
- **Données :** stockage local dans le navigateur (`localStorage`).

## Sommaire

1. [Fonctionnalités et guide utilisateur](fonctionnalites.md)
2. [Architecture et fonctionnement technique](architecture.md)
3. [Installation et déploiement](installation-deploiement.md)
4. [Pistes d'évolution](evolutions.md)

## Périmètre actuel

L'application est autonome : aucun compte, serveur applicatif, base de données ou service externe n'est nécessaire pour gérer la liste. Les données restent dans le navigateur et sur l'appareil où elles ont été saisies. Elles ne sont pas synchronisées automatiquement entre plusieurs appareils.

## Fichiers de l'application

| Fichier | Rôle |
|---|---|
| `index.html` | Structure et contenu de la page |
| `style.css` | Présentation graphique et adaptation mobile |
| `app.js` | Gestion des articles, interactions et sauvegarde |

Les fichiers sont situés dans `apps/liste-courses/` à la racine du dépôt.

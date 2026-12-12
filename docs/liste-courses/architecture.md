# Architecture et fonctionnement technique

## Vue d'ensemble

L'application est un site statique composé de trois fichiers principaux. Elle ne nécessite ni compilation, ni dépendance JavaScript, ni serveur applicatif.

| Composant | Responsabilité |
|---|---|
| `index.html` | Structure de la page, formulaire et zones d'affichage |
| `style.css` | Charte graphique, disposition responsive et états visuels |
| `app.js` | État de la liste, événements, rendu et persistance |

La police DM Sans / Manrope est chargée depuis Google Fonts. En cas d'indisponibilité, des polices de remplacement sont utilisées.

## Modèle de données

Chaque article est représenté par un objet JavaScript de cette forme :

```js
{
  id: "identifiant-unique",
  name: "Tomates",
  category: "Fruits & légumes",
  quantity: "1 kg",
  done: false
}
```

- `id` : identifiant utilisé pour retrouver l'article lors des actions.
- `name` : nom de l'article.
- `category` : catégorie d'affichage.
- `quantity` : quantité facultative, conservée sous forme de texte.
- `done` : indique si l'article a été acheté.

## État et persistance

Le code conserve les articles dans un tableau JavaScript en mémoire. Après chaque modification, ce tableau est sérialisé en JSON et enregistré dans `localStorage`.

- **Clé de stockage :** `ma-liste-courses-v1`
- **Format :** tableau d'objets JSON.
- **Initialisation :** lecture du stockage au chargement ; les entrées non conformes ou sans nom textuel sont écartées.
- **Sauvegarde :** après ajout, changement d'état, suppression ou vidage de la liste.

Si le stockage local est indisponible ou saturé, l'application annonce qu'elle n'a pas pu enregistrer les modifications. Il n'existe pas de copie serveur.

## Rendu et interactions

Le rendu est reconstruit à partir de l'état courant :
- calcul du nombre d'articles non achetés et du pourcentage de progression ;
- application du filtre sélectionné ;
- regroupement des articles par catégorie ;
- création des éléments d'interface.

Les noms et quantités sont insérés comme contenu textuel et non comme code HTML interprété. Les actions sur les articles sont gérées par délégation d'événements sur la liste.

Une zone de statut `aria-live` annonce certaines actions pour améliorer l'accessibilité.

## Sécurité et limites

- Aucune authentification ni donnée personnelle de compte n'est gérée.
- Aucune API métier ou base distante n'est appelée.
- Les données sont stockées localement dans le navigateur.
- La protection des données dépend donc aussi de la sécurité de l'appareil et du navigateur.
- Il n'y a pas de synchronisation, de partage familial ou de sauvegarde distante dans la version actuelle.

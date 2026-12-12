# Installation et déploiement

## Utilisation locale

Aucun outil de développement n'est requis pour utiliser l'application.

1. Récupérer le dépôt Git.
2. Ouvrir le fichier `apps/liste-courses/index.html` dans un navigateur.

Pour travailler sur le code, il suffit d'un éditeur de texte ou d'un environnement de développement web. Il n'y a ni dépendances à installer, ni étape de compilation.

## Emplacement dans le dépôt

```text
mesApplications/
├── apps/
│   └── liste-courses/
│       ├── index.html
│       ├── style.css
│       ├── app.js
│       └── README.md
├── docs/
│   └── liste-courses/
└── .github/
    └── workflows/
        └── deploy-liste-courses.yml
```

## Déploiement GitHub Pages

Le workflow GitHub Actions `.github/workflows/deploy-liste-courses.yml` publie les applications présentes dans les sous-dossiers de `apps/`.

Lors d'un push sur la branche `main` qui modifie `apps/**` ou le workflow :
1. GitHub Actions récupère le dépôt.
2. Le workflow prépare un répertoire de publication `_site`.
3. Chaque dossier directement placé dans `apps/` est copié dans un sous-répertoire de `_site` portant son nom.
4. Le contenu de `_site` est publié sur GitHub Pages.

Pour la liste de courses, le chemin publié est `liste-courses/`.

**URL publique :** https://lionelho78.github.io/mesApplications/liste-courses/

Le déploiement peut également être lancé manuellement depuis l'onglet **Actions** du dépôt, via le workflow **Deploy applications**, puis **Run workflow**.

## Ajouter une nouvelle application

1. Créer un dossier dans `apps/`, par exemple `apps/gestion-budget/`.
2. Placer un fichier `index.html` à la racine de ce dossier, ainsi que les ressources nécessaires.
3. Mettre à jour le README racine et la documentation.
4. Pousser les modifications sur `main`.
5. Vérifier que le workflow de déploiement se termine avec le statut **Success**.

L'URL sera alors de la forme `https://lionelho78.github.io/mesApplications/gestion-budget/`.

## Vérification après publication

Après chaque déploiement :
- vérifier le statut du workflow dans **Actions** ;
- ouvrir l'URL de l'application ;
- tester l'ajout d'un article et son marquage comme acheté ;
- vérifier que la liste est toujours présente après rechargement du navigateur.

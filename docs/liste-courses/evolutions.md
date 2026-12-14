# Pistes d'évolution

Cette page recense des idées pour la suite. Elles ne sont pas toutes engagées ni présentes dans la version actuelle.

## Fonctionnel

- Modifier l'ordre des catégories ou des articles par glisser-déposer (l'API de réordonnancement existe déjà).
- Ajouter des suggestions d'articles fréquents et une saisie rapide par autocomplétion.
- Exporter ou imprimer une liste (PDF, texte, partage système).
- Ajouter une date limite ou un budget par liste.
- Gérer des recettes qui alimentent automatiquement la liste.
- Ajouter des sous-listes ou des modèles de listes.

## Comptes et foyers

- Transférer la propriété d'un foyer à un autre membre.
- Proposer la réinitialisation du mot de passe par e-mail.
- Ajouter l'authentification à deux facteurs.
- Limiter les invitations nominatives à une adresse et envoyer un e-mail d'invitation.
- Gérer plusieurs propriétaires ou des permissions plus fines.

## Synchronisation et hors-ligne

- Choisir une stratégie de résolution de conflits plus fine que « le serveur fait foi ».
- Afficher qui est en train de modifier la liste (présence).
- Synchroniser en arrière-plan via la Background Sync API lorsque disponible.
- Ajouter un indicateur de fraîcheur des données mises en cache.

## Statistiques

- Filtrer les statistiques par période, membre, liste ou catégorie.
- Exporter l'historique en CSV.
- Afficher des tendances (fréquence d'achat, dépenses si un prix est ajouté).

## Technique et exploitation

- Passer à PostgreSQL si plusieurs instances serveur sont nécessaires.
- Ajouter un vrai serveur de fichiers statiques ou un CDN pour le frontend.
- Mettre en place des sauvegardes automatiques de la base SQLite.
- Ajouter des tests end-to-end automatisés dans la CI.
- Ajouter une page de santé détaillée et des métriques.

## Maintenance

À chaque évolution :

- mettre à jour ce document et le guide utilisateur ;
- mettre à jour l'architecture si le modèle de données, l'API ou la synchronisation change ;
- lancer les tests du serveur ;
- vérifier le parcours complet sur mobile et ordinateur, en ligne et hors-ligne ;
- vérifier le déploiement GitHub Actions et la variable `API_BASE_URL`.

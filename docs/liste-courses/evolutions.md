# Pistes d'évolution

Cette page recense des idées possibles. Elles ne sont pas toutes engagées ni présentes dans la version actuelle.

## Améliorations fonctionnelles possibles

- Modifier un article déjà ajouté (nom, catégorie et quantité).
- Réorganiser les articles manuellement ou adapter l'ordre des catégories.
- Ajouter des listes distinctes (par exemple par magasin ou par semaine).
- Ajouter une fonction d'impression ou d'export.
- Proposer des suggestions d'articles fréquents.

## Synchronisation et partage

La limite principale de la version actuelle est le stockage local. Pour retrouver une même liste sur plusieurs appareils ou la partager avec la famille, il faudrait ajouter un mécanisme de synchronisation : authentification, stockage distant et règles d'accès.

Cette évolution implique de choisir une architecture et d'évaluer les contraintes de confidentialité, de sécurité, de coût et de maintenance. Elle ne peut pas être obtenue par le seul hébergement GitHub Pages.

## Maintenance

À chaque évolution :
- mettre à jour le guide utilisateur si le comportement visible change ;
- mettre à jour l'architecture si le modèle de données ou le stockage change ;
- vérifier le fonctionnement sur mobile et ordinateur ;
- tester la persistance après rechargement ;
- vérifier le déploiement GitHub Actions.

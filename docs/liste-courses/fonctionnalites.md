# Fonctionnalités et guide utilisateur

## Créer un compte et se connecter

L'application demande une adresse e-mail et un mot de passe d'au moins 8 caractères. Le nom affiché est visible par les autres membres du foyer.

Après la première connexion, deux possibilités :

- **Créer un foyer** : vous en devenez propriétaire.
- **Rejoindre un foyer** : collez un lien d'invitation reçu d'un proche.

Un même compte peut appartenir à plusieurs foyers et basculer de l'un à l'autre depuis la barre supérieure.

## Ajouter des articles

1. Saisir le nom de l'article.
2. Choisir une catégorie.
3. Renseigner éventuellement une quantité (`2`, `1 kg`, `3 paquets`…).
4. Appuyer sur **Ajouter** ou sur Entrée.

Les champs se vident après l'ajout pour enchaîner les saisies ; la catégorie reste sélectionnée.

## Catégories

- Fruits & légumes
- Produits frais
- Viande & poisson
- Épicerie
- Boissons
- Maison
- Autres

Les articles sont regroupés par catégorie. Une catégorie inconnue est affichée dans **Autres**.

## Suivre les achats

Chaque article possède une case à cocher. La carte de progression indique le nombre d'articles restants, le pourcentage terminé et une barre de progression.

Les filtres **Tout**, **À acheter** et **Achetés** restreignent l'affichage. La mention « à l'instant » ou une date relative indique quand un article a été coché.

**Effacer les articles achetés** retire de la liste les articles cochés. Les achats déjà enregistrés restent comptabilisés dans les statistiques.

## Modifier un article

Cliquer sur le nom d'un article ouvre une fenêtre pour changer son nom, sa catégorie ou sa quantité, ou le supprimer.

Une liste archivée est en lecture seule : il faut la rouvrir pour la modifier.

## Gérer les listes

Depuis le menu de la liste :

- **Renommer** la liste et son magasin ;
- **Dupliquer** la liste (les articles sont copiés, sans l'historique d'achat) ;
- **Archiver** ou **rouvrir** la liste ;
- **Supprimer** définitivement la liste.

La barre latérale liste les listes actives et un bloc **Archives** repliable. Chaque entrée affiche la progression et le magasin.

La duplication et la suppression nécessitent une connexion au serveur. Les autres actions sont conservées hors-ligne.

## Inviter la famille

Les administrateurs et le propriétaire peuvent créer un **lien d'invitation** depuis **Famille** ou depuis la barre latérale.

- Le lien peut être réservé à une adresse e-mail.
- Le rôle proposé est **membre** ou **administrateur**.
- Le lien expire après 7 jours (valeur configurable sur le serveur) et peut être révoqué.

La personne ouvre le lien, crée un compte si besoin, puis rejoint le foyer. Si elle est déjà connectée, l'invitation apparaît immédiatement.

## Rôles

| Rôle | Droits |
|---|---|
| **Propriétaire** | Tout, y compris renommer/supprimer le foyer et nommer des administrateurs |
| **Administrateur** | Gérer les listes, les articles, les invitations et retirer des membres |
| **Membre** | Consulter et modifier les listes, quitter le foyer |

Le propriétaire est unique. Il ne peut pas être retiré par un autre membre.

## Statistiques et activité

La page **Statistiques** présente :

- le nombre total d'achats enregistrés ;
- les achats des 30 derniers jours ;
- le nombre de listes actives et archivées ;
- le nombre de membres ;
- un graphique des achats sur six mois ;
- les articles les plus achetés ;
- l'activité récente du foyer.

Un achat est enregistré lorsqu'un article passe à l'état « acheté ». Les achats restent comptabilisés même si l'article est ensuite supprimé ou si la liste est vidée.

## Hors-ligne et installation

L'application conserve un cache des dernières données et une file des modifications effectuées sans réseau. Un bandeau indique l'état de synchronisation et permet de réessayer.

Les modifications en attente sont rejouées automatiquement au retour de la connexion. Les créations utilisent un identifiant généré par le client : une modification rejouée ne crée pas de doublon.

L'application peut être installée comme une application (PWA) :

- sur mobile, via **Ajouter à l'écran d'accueil** ;
- sur ordinateur, via l'icône d'installation du navigateur ou le menu de l'application.

Le service worker met en cache la coque de l'application ; les données hors-ligne proviennent du cache local.

## Réglages

La page **Réglages** permet de :

- modifier le nom affiché ;
- changer le mot de passe ;
- configurer l'URL du serveur de synchronisation et la tester ;
- renommer le foyer (administrateurs) ;
- synchroniser manuellement les modifications en attente ;
- vider le cache local de l'appareil ;
- installer l'application ;
- quitter le foyer ou le supprimer (selon le rôle).

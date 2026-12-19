# r109 · Parcours en vrai utilisateur, paquet 1 (19/12)

Code : `claude/dev-mvp` à 132ae83e, faux Supabase, données fictives, Chromium.

**Méthode.**
- 31 écrans, chacun en clair et en sombre, à 1440 et 390 px, soit 124 captures (dans le bloc-notes de la session) ;
- un compte des entrées « Bientôt » et des boutons ou entrées de menu grisés, puis une relecture à l'œil.

**Résultat technique** : aucune erreur JS et aucun défilement horizontal à 390 px, sur aucun écran.

Les décisions sont celles de l'UX (D24). Gravité : P1 bloque ou trompe, P2 gêne, P3 détail.

| # | Gravité | Écran | Constat | Décision |
| --- | --- | --- | --- | --- |
| r110 | **P1** | Extension (`#/extension`) | La page dit « Extension TutoClick · **Bientôt disponible** » et parle au futur (« L’extension créera… »). Or l'extension existe (0.3.9). C'est une impasse dans le menu principal (`extension-1440.png`). | La page devient l'état de l'extension, au présent. (1) Détection : « Installée sur ce navigateur · version 0.3.9 », ou « Pas encore installée sur ce navigateur ». (2) Bouton « Installer l’extension », qui ouvre le lien de la boutique pris dans la configuration. Sans lien configuré, le bouton n'est pas rendu et le texte dit « Votre administrateur vous donnera le lien d’installation. » (3) « Ce qu’elle fait », en 3 lignes au présent (captures, page HTML, vidéo). (4) Une fois installée, « Démarrer une capture », puis le lien vers l'aide. La pastille « Bientôt disponible » disparaît. |
| r111 | P2 | Centre de formation, guide en 3 étapes | L'étape 2 dit « Dans **Formations visibles**, cochez-la » : la carte s'appelle « Sections » depuis le Lot 2 (`center-1440.png`). | « Dans **Sections**, cochez-la et choisissez l’ordre. » |
| r112 | P2 | Centre de formation, en-tête | « Publier le centre » est grisé, sans aucune raison visible. | Règle générale : **un bouton grisé dit toujours pourquoi**. Ici, un texte de 12 px atténué à gauche du bouton : « Créez une formation pour publier ». À 390 px, ce texte passe sous le titre. |
| r113 | P2 | Partout | Des entrées « Bientôt » sont mélangées aux vraies fonctions : Archiver (menu ⋯ de carte), « Par domaine e-mail » (accès du Centre), « Fuseau horaire des analytics » (Espace), « URL des métadonnées du fournisseur » (Sécurité), colonne « Par e-mail » (Notifications), 6 cartes « Bientôt » dans Intégrations. | Règle : **pas de « Bientôt » dans un menu, un formulaire ou une liste de réglages**. L'entrée est cachée (le code reste). Archiver est activé (r107). **Intégrations** (corrigé le 19/12, décision du chef, D24 : les intégrations à venir sont abandonnées) : toutes les cartes « Bientôt », ainsi que « Enrichissement des visiteurs », sont **retirées**, sans section « Prévues ». Seules les intégrations qui marchent restent, et un onglet de filtre qui se retrouve vide disparaît. |
| r114 | P2 | Menu ⋯ d'une carte de démo (brouillon) | « Copier le lien » est grisé sans raison, alors que l'entrée voisine, « Afficher sur la page publique », dit déjà « Publiez la démo d’abord » sous son libellé (`menu-carte-1440.png`). | Même règle que r112 : sous le libellé, en 12 px atténué, « Publiez la démo d’abord ». C'est à appliquer à **toute** entrée de menu grisée. |
| r115 | P2 | Médiathèque vide | L'import dit « PNG, JPEG, WebP, SVG ou WOFF2 » (et le code n'accepte que ceux-là), mais l'illustration de l'état vide montre **Image, Vidéo, PDF** (`media-1440.png`). On promet ce qui est refusé. | Les tuiles de l'état vide suivent les types acceptés : **Image** (`image`), **Logo** (`shapes`), **Police** (`type`). Le texte devient : « Images, logos et polices importés ici servent dans toutes les démos de l’espace. » |
| r116 | P3 | Démos à 390 px | La pastille « Prise en main » est réduite à l'anneau, sans texte. On ne comprend pas ce que c'est (`home-390.png`). | Garder le texte court « 2/6 » à côté de l'anneau, avec le nom accessible « Prise en main, 2 étapes sur 6 ». |
| r117 | P2 (à vérifier) | Démos et Analytics | Sur 30 jours, les chiffres du haut de Démos (120 vues, 90 visiteurs, 44 %, 1 lead) ne sont pas ceux de la Vue d'ensemble d'Analytics (267, 174, 64 %, 7). C'est vu avec le faux Supabase : ce peut être le banc. | Le dev vérifie que les deux lisent la même source, avec la même définition. Si le périmètre diffère (démos du dossier affiché, ou tout l'espace), le libellé le dit : « Vues · démos affichées ». |

## Ordre conseillé

- **P1 :** r110.
- **P2, défauts :** r112, r114, r115, r111, r113.
- **P3 et à vérifier :** r117, puis r116.

Corriger un défaut passe avant une nouveauté : r110 à r115 passent avant r107 et r108.

## Paquet suivant

Les vrais parcours :
- créer un espace ;
- une démo de chaque type, du début à la fin ;
- voix off, publication et partage ;
- le centre côté apprenant ;
- la console.

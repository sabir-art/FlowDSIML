# r109 · Parcours en vrai utilisateur, paquet 3 (19/12)

Code : `claude/dev-mvp` à d244bca4, faux Supabase, données fictives, Chromium, en clair et en sombre.

**Parcours rejoués :**
- côté apprenant : lecteur de formation, fin de module et attestation ;
- Partager, dans ses 6 rubriques ;
- gestion des apprenants ;
- Centre complet ;
- catalogue public mobile.

Les captures de la voix off (IA, micro, fichier) et de la console d'administration sont celles faites le même jour pour r094 à r104.

**Technique.** `formation-fin` a 2 contrôles en échec sur mon banc (le lien du centre copié). C'est mon banc qui est en cause : il lui manque `VITE_PLAYER_URL`, que la CI définit, et l'e2e de publication de la CI est vert. Tous les autres parcours ont 0 échec.

| # | Gravité | Écran | Constat | Décision |
| --- | --- | --- | --- | --- |
| r123 | P3 | Centre › Adresse | Pendant la vérification, « Vérification de l’adresse… » s'affiche en **rouge** (couleur d'erreur), alors que ce n'est pas une erreur (`centre-complet-1440.png`). | Pendant la vérification : texte atténué, avec une petite roue. Le vert est pour « Adresse disponible », le rouge seulement pour « Adresse déjà prise » ou invalide. |
| r124 | P3 | Partager › Page de la démo | « Proposer d’autres démos de l’espace » dit « qui ont aussi une **page publique** ». Après r119, « page publique » désigne autre chose (`partager-page-1440.png`). | « Jusqu’à 3 démos de l’espace qui ont aussi une page de démo, sous le lecteur. » |
| r125 | P3 | Catalogue public (`/c/<espace>`, type Catalogue) | Une démo sans capture a la même vignette grise générique, quel que soit son type (`catalogue-390-sombre.png`). | Mêmes illustrations par type qu'en r108 (Captures, HTML, Vidéo, Sandbox), et la vignette choisie si elle existe. Une seule source pour l'app et le public. |
| r126 | P3 | Centre › guide en 3 étapes | Le centre est publié mais n'a aucune formation. L'étape 3 dit « Fait » pendant que l'étape 1 dit « À faire maintenant ». On croit que c'est fini alors que les apprenants voient une page vide. | Dans ce cas, l'étape 3 prend le ton attention : « En ligne, mais vide : créez une formation. » Elle ne passe à « Fait » qu'avec au moins une formation visible. |
| r127 | P2 | Centre › Accès, Partager › Page de la démo | D'autres « Bientôt » oubliés dans r113 : « Sur invitation » et « Par domaine e-mail » (accès du Centre), « Aperçu enrichi » (Page de la démo). | Même règle que r113 : on les cache. Pour l'accès du Centre, il reste « Toute personne avec le lien » et « Avec un mot de passe », en deux colonnes. |

**Rien de neuf** sur la voix off et la console, au-delà de r097 à r103 déjà en cours : le parcours IA, micro, fichier va jusqu'au bout, et la console tient en clair et en sombre. Le paquet ne contient pas de P1. Les écrans d'apprenant (inscription, progression, fin de module, attestation) se lisent sans accroc.

## Ordre conseillé

- r127, avec r113 ;
- r126 ;
- r123 ;
- r124, avec r119 ;
- r125, avec r108.

## Bilan de r109 après 3 paquets

18 constats, r110 à r127 :
- 2 P1 : r110 (page Extension), r118 (bouton de langue du lecteur) ;
- 10 P2 : r111 à r115, r117, r119 (fusion validée par le chef), r122 et r127 ;
- 6 P3 : r116, r120, r121, r123 à r126.

Je referai un passage complet une fois ces corrections livrées.

# Recette extension 0.4.1, lot 15 (8e74eabf, 45d6353a, b3ba9683), 24/12

Spec : `docs/ux/specs/extension-lot15-ameliorations.md`.

**Verdict : OK.** Il reste 2 P3.

Tests rejoués (build e2e, faux Supabase) :

| Test | Résultat |
| --- | --- |
| verif-bouton | 6 ok |
| html-meme-ecran | 6 ok |
| barre-reduite | 12 ok |
| cadres | 9 ok |
| barre-etroite | 270 ok |
| popup | 157 ok |
| a11y | 56 ok |
| guided | 19 ok |
| stepNames (unitaire) | vert |

| Point | Constat |
| --- | --- |
| P1 | Le bouton suit les zones qui seront floutées. Sans aucune : « Envoyer n captures ». |
| P2 | La note dit « Chaque nouvel écran devient une étape ». La bulle « Même écran… » s'affiche une fois par capture, au-dessus de la barre, avec `role=status`. |
| P3 | Les noms d'étapes sont nettoyés. « Sign in » vérifié sur le vrai site. |
| P4, P5 | Plus aucun libellé vide. |
| P6 | Pastille de 44 px en bas à droite, avec le point et le compteur. Les cartes s'affichent au-dessus. Elle tient à 360 px sans recouvrir le lien du bas de page. Le focus revient sur le chevron. |
| P7 | Plus de pastille « 0 ». |
| P9 | En vidéo, un cadre du même site donne des repères. Un cadre d'un autre site déclenche l'annonce. |

![Pastille, carte au-dessus de la pastille, 360 px, bulle « Même écran », barre avec le chevron, vérification](lot15.png)

## Les 9 écarts du dev, tranchés

1. **P4, ordre du nom :** `aria-label` d'abord, puis le texte visible. **Validé**, c'est le dev qui a raison : un « × » nommé « Fermer » doit s'appeler « Fermer ». Ma spec est corrigée sur ce point.
2. **P6, barre repliée un cran plus tôt :** validé, il n'y a aucun chevauchement.
3. **P6, vidéo :** chronomètre dans la pastille ; en pause, point orange fixe et « Capture en pause… ». Validé.
4. **P6, panneaux ancrés masqués quand la barre est réduite :** validé. Ils ne se rouvrent pas seuls quand la barre revient.
5. **P7, compte des zones qui seront floutées :** validé, c'est ce que la personne doit savoir.
6. **P2, bulle sur un menu ouvert ou fermé :** validé. La carte « Ce clic n'a rien changé » reste pour le cas où rien ne bouge.
7. **P1, écran de vérification sauté sans détection (L60) :** noté, rien à changer.
8. **P5, « Clic n » aussi pour un repère posé à la main :** validé.
9. **Guillemet qui passe seul à la ligne :** à corriger (P3).

## P3

- **Espaces insécables :** dans la phrase commune « Cliquez sur « … » », mettre U+00A0 après « « » et avant « » », pour que le guillemet ne passe jamais seul à la ligne. Même règle pour toutes les phrases à guillemets de l'extension.
- **Bandeau de la vérification :** il dit « 2 données personnelles possibles détectées… Elles seront floutées à l’envoi », même quand on a tout décoché. Il doit suivre l'état : « 2 détections · 1 sera floutée », et « aucune ne sera floutée » quand tout est décoché. C'est la même source que le bouton P1.

## Retouches P3 (7e3bdcd5, 490241c8) et lot 16 (e7567adb), 24/12 : OK

Tests rejoués :
- verif-bouton 9 ok ;
- guided 19 ok ;
- barre-etroite 270 ok ;
- a11y 56 ok ;
- typographieGuillemets 5 ok (garde automatique contre les espaces ordinaires dans les guillemets).

Ce qui est conforme :
- **Espaces insécables :** elles sont dans toutes les phrases à guillemets. Elles arrivent aussi dans le titre du point chaud écrit dans la démo (éditeur et lecteur), ce qui est voulu : la règle typographique vaut partout.
- **Bandeau de la vérification :**
  - « 2 détections · 2 seront floutées », puis « · 1 sera floutée », puis « · aucune ne sera floutée » ;
  - phrase « Vérifiez qu’il s’agit bien de données fictives. » quand plus rien ne sera flouté : **validée** ;
  - il n'est relu par le lecteur d'écran qu'au changement d'état ;
  - il compte les détections, et le bouton compte aussi les zones tracées : c'est juste, chacun dit ce qu'il nomme.
- **Lot 16 :** sans changement d'interface (cartes copiées en HTML, plus de « # » en tête des noms, lien externe non doublé à la source). Rien à redire.

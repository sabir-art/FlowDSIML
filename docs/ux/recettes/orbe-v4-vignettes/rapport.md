# Contre-recette : vignettes Médaillon, Aura et Nacre (halo coupé par le bord carré), fd8642f

**Référence** : `plan-de-recette.md` (7 points).

**Banc** :
- `claude/dev-mvp` à fd8642f (commits 3529fee, 402f0f6 et fd8642f) ;
- faux backend, données fictives ;
- Chromium à DSF 4 (zoom ×4), en clair et en sombre.

**Tests** : e2e `orbe-profil` **8/8** et `orbe-editeur` **11/11**, avec le nouveau contrôle `_vignette.cjs`. J'ai aussi passé ma sonde, indépendante de l'e2e.

## Verdict : VERT

| # | Point | Verdict | Mesure |
| --- | --- | --- | --- |
| 1 | Bord des 3 bitmaps | **VERT** | Bitmaps de 96 × 96 (@3x). Alpha **0** sur le pourtour et sur une bande de 3 px, pour les 3 apparences. Avant : 238, 159 et 73. |
| 2 | Halo entier, globe à la bonne taille | **VERT** | Le halo tient dans le bitmap : partie visible de (13,16) à (82,84) pour Médaillon, de (5,5) à (91,90) pour Aura, de (6,14) à (82,89) pour Nacre. Le globe opaque fait 55 px sur 96, soit **18 px** à l'écran. L'image s'affiche à 32 px ; sa marge de −7 px garde l'encombrement d'une icône de 18 px. |
| 3 | Fond transparent, sans carré | **VERT** | Au zoom ×4, aucun carré ni liseré sur fond blanc (segment choisi, liste), sur fond gris (rail du segmenté, survol de la liste) ni en sombre. |
| 4 | Tous les endroits | **VERT** | Le grep de `ORB_VIGNETTES` trouve 2 usages : le segmenté du Profil et la liste « Sur fond clair » (options et déclencheur). Je les ai vus tous les deux, au repos, au survol, choisi et au focus clavier. |
| 5 | Contenant | **VERT** | Fond transparent, aucun arrondi sur l'image, et aucun parent ne la rogne. La règle générique `.mk img { max-width }` est neutralisée. |
| 6 | Netteté | **VERT** | Un bitmap @3x pour 32 px reste net à DSF 2, 3 et 4. |
| 7 | Non-régression | **VERT** | Les deux e2e sont verts. |

Planches :
- `captures/avant-bitmaps-zoom5.png` : avant le correctif ;
- `captures/apres-fd8642f-zoom4.png` : rendu réel après le correctif, Profil et éditeur, en clair et en sombre.

Demandes concernées : orbe v4, vignettes Médaillon, Aura et Nacre (halo coupé, bord carré), dans le Profil et dans « Sur fond clair », contre-recette au zoom sur fond blanc, gris et sombre.

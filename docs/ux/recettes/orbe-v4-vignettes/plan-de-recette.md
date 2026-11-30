# Plan de contre-recette : vignettes Médaillon, Aura et Nacre (halo coupé par le bord carré)

Préparé le 30/11, après le retour du client, avant la livraison du correctif.

## Le défaut (mesuré sur `packages/orb/src/vignettes/orbe-{b,c,d}.png`, 36 × 36 pour 18 px en @2x)

Le halo touche les 4 bords du bitmap. Au zoom, l'orbe paraît enfermé dans un carré.

| Vignette | Alpha maximal au bord (sur 255) | Pixels du bord non transparents |
| --- | --- | --- |
| Médaillon | 238 | 111 sur 144 |
| Aura | 159 | 144 sur 144 (le coin aussi) |
| Nacre | 73 | 90 sur 144 |

La planche `captures/avant-bitmaps-zoom5.png` (zoom ×5) montre le défaut sur fond blanc et sur fond gris.

**Mea culpa** : la recette du lot 3 a mesuré la taille et la netteté des vignettes, mais elle n'a pas regardé leur bord au zoom. Désormais, chaque recette visuelle regarde les petits éléments (vignettes, icônes, pastilles) au zoom ×3 et ×4, sur fond clair et sur fond foncé.

## Points à vérifier (un VERT ou un ROUGE chacun)

| # | Point | VERT si |
| --- | --- | --- |
| 1 | Bord des 3 bitmaps | Alpha ≤ 2 sur tout le pourtour (1 px), et sur une bande de 2 px de chaque côté. |
| 2 | Halo entier | Halo et ombre tiennent dans le bitmap ; aucune coupure droite visible au zoom ×4. Le globe garde la même taille à l'écran : 18 px pour une vignette de 18 px. |
| 3 | Fond transparent | Sur fond blanc (#fff), sur fond gris (surface du thème) et en sombre : aucun carré, aucun liseré. |
| 4 | Endroits | Le segmenté du Profil (Apparence de l'orbe) et la liste « Sur fond clair » de l'éditeur. Je cherche aussi tout autre usage de `vignettes.ts` (grep). En clair et en sombre, au repos, au survol, sélectionné et au focus clavier. |
| 5 | Contenant | Aucun `overflow:hidden`, `border-radius` ni fond sur le conteneur de l'image qui rognerait le halo à nouveau. |
| 6 | Netteté | Rendu en @2x et @3x sans flou supplémentaire. |
| 7 | Non-régression | e2e du réglage du profil et de l'éditeur verts. |

## Mesure

- **Bitmaps** : script PIL qui lit l'alpha du pourtour.
- **À l'écran** : captures Playwright en DSF 3 et en zoom CSS ×4, sur chaque fond, puis planche avant/après.

# Recette : tâches du gel A1 levé et D3

Captures de l'app réelle, faux Supabase, données fictives, à 2× (densité d'écran). Version sombre : suffixe `-sombre`.
Commits : 240f8a6b (barre latérale), f2d0c549 (aide du Centre), eaec3dba (raccourcis du zoom), dcf78562 et dcb32d61 (D3).

## Barre latérale et aide du Centre de formation (1 440 px)

| Capture | Ce qu'elle montre |
|---|---|
| `barre-laterale-centre-1440.png` | « Centre de formation » en tête de la section Formation, avant Apprenants, icône école |
| `aide-centre-rouvrir-guide-1440.png` | Guide masqué ; l'aide de la page propose « Rouvrir le guide du centre » |

## Raccourcis du zoom (« ? » dans l'éditeur)

| Capture | Ce qu'elle montre |
|---|---|
| `raccourcis-zoom.png` | Section Canevas : zoom avant ou arrière (Ctrl + / −), Ajuster (Ctrl 0), taille réelle (Ctrl 1), molette, Espace + glisser |

## D3 : statut de l'en-tête de l'éditeur en pastille

Pastille `StatusBadge` sans point, mêmes tons et libellés que la liste des démos : Brouillon (neutre), Modifiée
(attention, infobulle « Modifications non publiées »), Publiée (succès).

| Capture | Ce qu'elle montre |
|---|---|
| `entete-brouillon-1440.png`, `entete-modifiee-1440.png`, `entete-publiee-1440.png` | Auteur · pastille · « Enregistré » sur la ligne d'état |
| `entete-brouillon-1024.png`, `entete-modifiee-1024.png`, `entete-publiee-1024.png` | Sous 1 280 px : pastille sur la ligne du titre, le titre cède la place (« … », titre entier en infobulle) |
| `entete-enregistrement-1024.png` | 1 024 px pendant « Enregistrement… » : l'état reste entier (SAVE-01) |

Décision validée par la lead UX : pastille sur la ligne du titre sous 1 280 px, bloc de 41 px (pastille de 22 px).

## Vérifications

- `e2e/entete-enregistrement.e2e.cjs` : 92/92, FR et EN à 1 024, 1 280 et 1 440 px (pastille : ton, libellé, entière,
  sans point ; état d'enregistrement entier).
- `e2e/l48a-navigation.e2e.cjs` (ordre de la barre latérale), `e2e/centre-guide.e2e.cjs` 50/50 (réouverture depuis
  l'aide), `e2e/zoom-canevas.e2e.cjs` 25/25 (raccourcis dans la liste).

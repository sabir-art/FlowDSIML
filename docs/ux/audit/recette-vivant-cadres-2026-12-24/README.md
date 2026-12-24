# Recette UX — page vivante : encart des cadres et avis de sortie (7f621d8c)

- **Date :** 24/12/2026.
- **Branche :** `claude/dev-mvp`, tête `7f621d8c`. La CI 51634367909 est verte (13 contrôles réussis, 1 ignoré), vérifiée par l’UX.
- **Spec :** `docs/ux/specs/vivant-cadres.md`.
- **Banc :** faux Supabase, serveur témoin des e2e, données fictives.

## Verdict

**OK, sans P1 ni P2.**

## Ce qui a été vérifié

| Point | Résultat |
| --- | --- |
| `vivant-cadres` | 31 ok, 0 ko |
| `repli-connexion`, dont le cas F (ligne de l’éditeur) | 33 ok en clair et 33 ok en sombre |
| Encart | Le HTML de la spec est copié tel quel. À 400 × 200 : icône et texte. À 200 × 120 : icône seule. À 1 × 1 : rien. |
| Avis de sortie | Le texte est conforme. Il dure 6 s et ne s’affiche qu’une fois. La copie fixe prend ensuite la place. |
| Ligne de l’éditeur | Elle est neutre, avec l’icône Info : « 2 contenus externes de cette page ne sont pas affichés dans la démo. Seuls les lecteurs vidéo et les cartes le sont. » |

Captures :
- `captures/encart-1440.png`
- `captures/sortie-1440.png`
- `captures/editeur-ligne-1440-sombre.png`

## Choix du dev, validés

1. **La ligne de l’éditeur ne compte que les encarts visibles,** c’est-à-dire les cadres de 120 × 60 et plus. L’auteur lit le nombre qu’il voit.
2. **Pas d’avis si la page se quitte pendant l’essai caché,** avant d’être montrée. Le visiteur n’a rien fait et ne voit que la copie fixe : un avis le surprendrait.

## Limites, non bloquantes

- **Lecteur à 390 px et en sombre :** le test ouvre une fenêtre fixe de 1 280 px, et je n’ai pas pu la changer.
  - L’encart a des couleurs fixes, indépendantes du thème.
  - L’avis utilise le toast existant du lecteur, déjà recetté à 390 px pour « Ce lien mène hors de la démo. ».
- **Vimeo, Loom, OpenStreetMap et Google Maps** ne sont pas affichés dans un test, seulement contrôlés par un test unitaire de la liste admise. Je les vérifierai à la prochaine recette Sandbox sur une vraie page.

## Complément : f6aef8ac, vu à 390 px et en sombre

- **Correction de ma recette :** j’avais supposé que le toast existant tenait déjà à 390 px. C’était faux. Le dev a trouvé que l’avis tenait sur cinq lignes et cachait la page. Il prend maintenant la largeur disponible et tient sur deux lignes. Ce style est commun aux avis du lecteur sur une page HTML.
- **Tests :** `vivant-cadres` accepte maintenant `WIDTH` et `THEME`. Résultats : 31 ok à 390 px en clair, 31 ok à 390 px en sombre, 31 ok à 1440 px en sombre.
- **Encart à 390 px :** il est conforme. Son texte est très petit, car toute la page capturée est réduite à la largeur de l’écran. C’est accepté : on ne l’agrandit pas à part du reste de la page.
- **Nouveau P3 (VC-01) :** à 390 px, quand le bouton « Zones cliquables » est présent, « Pages clés vues : 1 sur 1 » passe sur deux lignes et coupe « 1 / sur 1 ».
  - Correction : `white-space: nowrap` sur le compteur, et retour à la ligne de toute la rangée si la place manque.
- **Capture :** `captures/encart-sortie-390.png`.
- **Verdict inchangé :** OK, à condition que la CI de f6aef8ac soit verte.

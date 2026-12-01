# Plan de recette : INSPECTOR-01 v1.1, panneau par panneau

**Référence** : `docs/ux/specs/inspector-01.md`, version 1.1 (décision du client du 26/11 : la v1 d0ce330, plus les aperçus en tête d'Étape et de Recadrage, plus les corrections des lois de l'UX). Planches : `docs/ux/propositions/inspector-01/v1-1-*.png`.
**Ordre** (décision du client du 01/12) : **Voix off, Étape, Hotspot**, puis les autres panneaux, un commit par panneau.
**Méthode** : recette réelle sur la branche livrée, faux Supabase, données fictives ; chaque panneau ouvert à 1 440 px, en clair et en sombre ; mesures par script (`getBoundingClientRect`, styles calculés, contraste calculé) ; petits éléments vérifiés à zoom ×3 ; capture avant (main) et après, côte à côte avec la planche v1.1. Un point est VERT ou ROUGE ; un panneau est VERT si tous ses points le sont.

## 1. Grille commune (chaque panneau)

| # | Point | Mesure attendue | Comment on mesure |
| --- | --- | --- | --- |
| C1 | Largeur du panneau | 320 px | boîte du panneau |
| C2 | En-tête | 48 px ; titre 14 px, graisse 650, nom du rail ; croix de 28 px | boîte et styles |
| C3 | Retraits | 16 px à gauche et à droite | marge intérieure du corps |
| C4 | Contrôles | champs, listes, segmentés : 32 px ; options de segmenté : 28 px | hauteur de chaque contrôle |
| C5 | Libellés de ligne | colonne de 92 px, 12 px graisse 500, `--fd-insp-label` ; vrai `<label for>` | boîte et attributs |
| C6 | Proximité | 4 px entre deux lignes ; 8 px titre de section → contenu ; 12 px groupe → son action ; 25 px entre sections (12 + filet + 12) | écarts entre boîtes voisines |
| C7 | Champ rempli | fond `--fd-insp-fill`, **sans contour** hors focus ; trait de focus FIELD-01 au focus ; erreur : trait rouge 1 px et message sous le champ | styles calculés au repos, au focus et en erreur |
| C8 | Similarité des actions | **0** action grise remplie ; secondaire = contour 1 px (`.btn.line`) ; destructive = texte rouge au pied | fond et bordure de chaque bouton |
| C9 | Von Restorff | **1** action primaire au plus | nombre de boutons primaires visibles |
| C10 | Fitts | toute cible ≥ 28 px ; interrupteur sur une ligne cliquable de 32 px, libellé pleine largeur | boîtes des cibles |
| C11 | Prägnanz | aucun paragraphe visible de plus de 90 caractères ; aides derrière « ? » (infobulle, Échap la ferme) | textes visibles du corps |
| C12 | Contraste du texte | ≥ 4,5:1 (libellés, infos secondaires, options non choisies) | contraste calculé sur le premier fond opaque |
| C13 | Contraste des contours (1.4.11) | contour `.btn.line` ≥ 3:1, y compris sur une carte remplie (`--fd-insp-action-line-on-fill`) | idem |
| C14 | Icônes seules | `aria-label` et infobulle sur chaque option à icône seule | attributs et survol |
| C15 | Clavier | ordre du focus = ordre visuel ; section repliée = bouton avec `aria-expanded`, focus gardé sur son titre ; listes aux flèches | parcours au clavier |
| C16 | Mouvement réduit | segmenté, sections repliées, aperçu : 0 ms | `prefers-reduced-motion` |
| C17 | Rayons | contrôle 8 px, option 6 px, carte 12 px (RADIUS-01) | styles |

## 2. Points propres à chaque panneau (V1.1.3)

| Panneau | Points à vérifier en plus de la grille commune |
| --- | --- |
| **1. Voix off** | Source « IA · Micro · Fichier » en segmenté pleine largeur, point vert sur la source en place ; changer d'onglet ne supprime rien (L62 §6) ; carte « Voix en place » (icône, nom en gras, ⋯ de 28 px, lecture et durée) ; Texte lu rempli, variables en pastille, « 53 car. · ≈ 5 s » ; **région « Synthèse »** (Langue et Voix) et « Régénérer la voix » à contour **12 px dessous**, hors de la région ; carte « Nouvelle voix » (contour de marque, « À écouter », « Garder l'actuelle » à contour, « Utiliser cette voix ») ; Micro « Enregistrer · 2 min au plus » ; Lecteur avec la portée « Toute la démo », Style Bulle / Orbe / Barre, Lecture auto et Sous-titres en interrupteurs ; pied « Retirer la voix » en rouge sans fond ; **Doherty** : « Génération… » dès le clic, `aria-busy` en moins de 100 ms, une annonce |
| **2. Étape** | **Aperçu de la bulle en tête**, modifiable sur place ; Position (5 icônes), Bouton ; Nom, Animation (Aucune, Saisie, Défil.), Chapitre, Lead (« ? »), Page ; Texte alt. ; « Créer une variante B » à contour ; « Notes de l'étape » (Privées) ; pied « Supprimer l'étape » ; Pareto : bulle en haut, Test A/B et notes plus bas |
| **3. Hotspot sélectionné** | Retour ‹ dans l'en-tête ; aperçu de la bulle ; segmenté Guidage (« Libre · Bientôt » grisé, non cliquable : écart accepté) ; X / Y / L / H en 2 × 2 ; Pulsation en **interrupteur** (plus de case) |
| 4. Points d'intérêt | Lignes de 36 px avec la pastille du canevas ; « Ajouter un hotspot » à contour, 12 px dessous |
| 5. Bouton d'action | Lignes Libellé, Lien ; interrupteur sur sa ligne ; aperçu du bouton |
| 6. Suite du parcours | Chaque règle sur sa surface encadrée ; flèche « Alors aller à » ; erreur sous le champ ; « Ajouter une règle » à contour |
| 7. Flou | Segmenté Flou / Pixels / Masque ; liste des zones ; Annuler et Appliquer le flou **au pied**, Annuler à contour |
| 8. Zoom | Segmentés Niveau et Transition ; H / V ; interrupteur pleine ligne ; **cadre sur la vignette** ; « Centrer sur le hotspot » à contour ; aides derrière « ? » |
| 9. Projecteur | **Halo sur la vignette** ; Taille et Assombrir en curseurs avec leur valeur ; aides derrière « ? » |
| 10. Recadrage | **Aperçu du cadrage en tête** ; Format ; Zone L / H / X / Y avec lien ; Appliquer à ; pied Réinitialiser / Annuler (contour) / Recadrer |
| 11. Image | Vignette ; « Remplacer la capture » et « Ajouter une image » à contour ; Doherty : vignette locale tout de suite, barre fine de téléversement |
| 12. Design | Nom « Design » (celui du rail) ; Style en tuiles, Couleurs « pastille + code + 100 % », Coins, Cadre, Police ; « + » de 28 px |
| 13. Assistant | Proposition en carte (Ignorer à contour 3:1 sur la carte, Appliquer primaire) ; Envoyer en couleur douce ; Doherty : message aussitôt, indicateur en moins de 400 ms |
| 14. Réglages de la démo | 2 sections ouvertes, 5 repliées avec leur résumé (Lecture, Variables, Jeu de données, Collaboration, Notes de la démo), `aria-expanded` |

## 3. Livrables de chaque recette

- Un tableau par panneau : point, attendu, mesuré, VERT ou ROUGE.
- Captures : avant (main), après, planche v1.1, en clair et en sombre ; détails à zoom ×3.
- Les e2e du dev à relancer : `inspecteur.e2e.cjs` (§6 et V1.1.4, points 1 à 9) et les e2e L62 existants (source sans perte, carte « Nouvelle voix », sélecteur de voix).

Demandes concernées : décision du client du 01/12 (rattrapage, INSPECTOR-01 v1.1 en priorité 1 : Voix off, Étape, Hotspot) ; recette panneau par panneau.

# Points UX encore ouverts dans l'app — 27/12

J'ai relu tous les audits et recettes du 24 au 27/12, et les specs. Presque tout est clos, avec une ligne « Validé sur … » :
- CR, AD, VT, RE, FA, SG, DX ;
- ED, AU, VE, PB, SH, ON, LM, QZ, VV et VC ;
- « Démos à republier » §5 à §8, les masques, le vocabulaire « masquer » et les coins de l'ellipse.

Ce qui reste est court. Je l'ai vérifié dans le code de `claude/dev-mvp` (7d6fa8e0b). Le classement va de ce qui gêne le plus un nouvel utilisateur à ce qui le gêne le moins.

## État au 27/12, 11 h UTC : lots A et B terminés

Tout est validé par l'UX, sur une CI verte :
- **Lot A** (NB-13, ATT-T, sommaire des PDF) : `7d851dbff`, puis « Étape 1 : » dans le sommaire avec `e5715a758` ;
- **DEF-01** : `e5715a758` ;
- **P2-3** « Masquer l'étape » et **P2-2** page Extension : `64b1a467a` ;
- **AG3-6** corbeille des étapes : `62f1177ae`.

Restent ouverts : SEL-M (sélection multiple, à programmer par le chef) et VC-V (pour l'UX). Le détail ci-dessous est gardé pour mémoire.

## Lot A — textes et accessibilité (petit, sans risque)

1. **NB-13, « e‑mail » insécable dans le lecteur public, les pages légales et l'aide (P3).**
   - L'app est corrigée, mais `apps/player/src/i18n.ts` garde 4 « e-mail » avec un trait d'union ordinaire. Le mot peut se couper en fin de ligne, pile sur l'écran que voit le visiteur.
   - Correction : un trait d'union insécable (U+2011) partout dans le lecteur, les pages légales et les articles d'aide. Les recherches et les tests doivent toujours trouver « e-mail ».
   - Source : recette-on01-pb01-2026-12-25 et chantiers-nouvel-utilisateur-2026-12-25, arbitrage.
2. **ATT-T, tableaux des PDF sans structure (P3).**
   - Dans l'attestation et les exports PDF, un lecteur d'écran lit les cellules comme des paragraphes.
   - Correction : ajouter Table, TR, TH et TD à `pdfTagged.ts`. Les en-têtes de colonne doivent être des TH avec leur portée.
   - Source : specs/att-01-attestation.md.

## Lot B — éditeur (à arbitrer par le chef avant le développement)

3. **DEF-01, masquer toute la page d'une étape « Défilement » (plus tard).**
   - Aujourd'hui, on voit la page entière (« Voir la page entière »), mais on ne peut pas masquer ce qui est hors de l'écran capturé.
   - Proposition : dans la fenêtre « Page entière », l'outil « Masquer des zones » marche sur toute la hauteur, avec les mêmes effets.
   - Source : specs/bandeau-republier-recadrage.md §6.
4. **P2-3, « Masquer l'étape » (P2, fonction).**
   - L'entrée n'est pas rendue (r113), parce que le lecteur ne sait pas sauter une étape.
   - Attendu par la spec : l'étape est sautée par le lecteur, sa vignette passe à 50 %, avec un badge « Masquée », et le raccourci est Ctrl Maj H.
   - Ce n'est pas un défaut visible : c'est une fonction absente. Le chef décide s'il la veut.
   - Source : specs/editeur-densite-p1.md.
5. **AG3-6, rétablir une étape supprimée à la main (à trancher).**
   - Après la session, seules les actions de l'assistant se rétablissent.
   - Proposition de la spec : une « Corbeille de la démo », avec les règles de l'assistant. C'est un lot à part.
   - Source : specs/agent-03-retablir-suppressions.md.

## Pour l'UX, pas pour le dev

- **VC-V :** vérifier les cadres Vimeo, Loom, OpenStreetMap et Google Maps sur une vraie page Sandbox, à la prochaine recette Sandbox.
- **SEL-M, sélection de plusieurs étapes dans la liste (plus tard, à prioriser par le chef).** Elle servirait à masquer, supprimer, déplacer et dupliquer plusieurs étapes. Sortie de P2-3 le 27/12. Programmée par le chef après « Page interactive » : spec `specs/sel-m-selection-etapes.md`.

## Abandonné

- **P3-1, boutons flottants « Redimensionner » et « Masquer » sur le canevas.** Le rail les a déjà, et le gain est trop faible.

## Décisions du propriétaire (pas des points d'interface)

- les textes légaux « floutées » → « masquées » ;
- r013, voie B ;
- l'OCR des images importées ;
- les images jointes à l'assistant ;
- `translate_demo` ;
- la surcharge par étape (A2 §1) ;
- la vérification de l'extension dans un vrai Chrome à 150 %.

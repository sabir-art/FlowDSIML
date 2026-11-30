# Recette réelle : orbe v4, lot 3 (Profil › Préférences, « Orbe sur fond clair »), e9541c2

**Référence** :
- `docs/ux/propositions/orbe-v4-integration/spec.md` §3 ;
- la planche d'intégration, section 2, et `captures/light-profil.png` de cette proposition.

**Banc** :
- `claude/dev-mvp` à e9541c2 (commits 28065b6 et e9541c2) ;
- app lancée comme en CI, faux backend, données fictives ;
- Chromium à 1440 × 900 et à 390 px, en clair et en sombre, en @2x.

**Tests** :
- e2e `orbe-profil` : **6/6, en clair et en sombre** ;
- ma sonde à 1440 et 390 px : place, débordement, taille des segments.

## Verdict : VERT

| Point | Verdict | Mesure |
| --- | --- | --- |
| Place | **VERT** | La ligne « Orbe sur fond clair » est juste sous « Apparence », avec l'aide « Assistant et voix off, quand l'interface est claire. ». Même contrôle segmenté que le thème. C'est conforme à la planche. |
| Vignettes | **VERT** | Médaillon, Aura et Nacre ont chacun leur vignette de 18 px (36 px de source, @2x). Aura est choisie par défaut. |
| Clavier | **VERT** | Les flèches choisissent l'option suivante, et le focus suit. |
| Application sans recharger | **VERT** | Le choix s'applique sans « Enregistrer » : l'assistant prend Nacre, puis Médaillon, sans recharger. Il est gardé sur le compte (`orbLook` dans les métadonnées) et en local. |
| Sombre | **VERT** | La ligne reste visible ; l'assistant garde l'orbe d'origine. |
| 390 px | **VERT** | Pas de défilement horizontal ; le segmenté passe sous le libellé, en pleine largeur (16 à 374 px) ; « Médaillon », « Aura » et « Nacre » sont entiers (116 px chacun). |
| Erreurs | **VERT** | Aucune erreur dans la console ; 0 violation axe annoncée par le dev. |

**Remarque non bloquante** : les segments font 30 px de haut, comme le segmenté « Apparence » existant. C'est cohérent, mais sous les 44 px recommandés au doigt. Si on relève un jour la hauteur à 390 px, il faudra le faire pour les deux contrôles ensemble.

Captures :
- `e9541c2-orbe-profil.png` et `e9541c2-orbe-profil-sombre.png` (e2e) ;
- `e9541c2-prof-light-1440.png`, `e9541c2-prof-dark-1440.png`, `e9541c2-prof-light-390.png` et `e9541c2-prof-dark-390.png`.

**Bilan de l'orbe v4** : les lots 1, 2 et 3 sont VERT. Restent les déclencheurs de Mouvement, dont le plan de recette est prêt (`../orbe-v4-mouvement/plan-de-recette.md`).

Demandes concernées : orbe v4, lot 3 (Profil › Préférences, « Orbe sur fond clair » : place, vignettes, clavier, application sans recharger, sombre, 390 px).

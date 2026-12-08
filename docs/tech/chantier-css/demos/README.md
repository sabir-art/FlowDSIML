# demos.css : regroupement (E1) puis découpage (E2), décembre 2026

Même méthode que pour `editor.css` (voir `../README.md`). Les outils de `..` ont resservi tels quels, avec deux
ajouts :

| Fichier | Rôle |
|---|---|
| `carte-fichiers.json` | Préfixe de la classe cible → feuille de destination (mode `CIBLE=1` de `regroup.mjs`) |
| `relectures.json` | Les 9 paires relues à la main dans le code, avec la raison, et les 12 classes mortes |
| `oracle-e2e.cjs` | Relevé des classes posées ensemble pendant un e2e (`node -r oracle-e2e.cjs e2e/x.e2e.cjs`), pour compléter le relevé des écrans de l'instantané |
| `cible.mjs` | Liste les familles de classes cibles d'une feuille, au sens du garde |

Les chemins absolus de ces scripts sont ceux de la session d'origine : à adapter avant de les relancer.

## Ce qui a été relevé

- Classes posées ensemble d'après le code : 9 865 paires.
- Classes vues ensemble sur les écrans : 195 écrans de l'instantané, puis 38 e2e de la page Démos (vue liste,
  états vides, tiroir des dossiers, import de vidéo…), soit 1 372 paires et 2 896 paires de préfixes sur une
  même lignée.

## Preuve de E1

- `verify.mjs` : 419 règles avant, 419 après, contenu identique ; 37 400 paires de règles ont changé d'ordre,
  aucune n'est une paire « dont l'ordre compte ».
- Instantané des styles en local, build d'avant contre build regroupé, écrans Démos : 0 état différent sur 50
  (44 792 styles d'éléments comparés).
- Garde CSS : aucun nouvel écart.

## Classes mortes trouvées (non supprimées)

`gs-banner`, `gs-bar`, `gs-text`, `onb-card`, `onb-foot`, `onb-grow`, `onb-head`, `onb-list`, `onb-titles`,
`onboarding-steps`, `tpl-foot`, `tpl-hint` : absentes du code et de tous les écrans. Ce sont les restes de
l'ancienne carte « Prise en main » et du bandeau « Premiers pas ». À supprimer dans un lot à part.

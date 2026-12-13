# Recette du 13/12 : lot 5, vidéo de plus de 50 Mo (extension) — claude/dev-mvp b197a6ee

- Extension construite pour l'e2e. Banc `debit-video` : tout au vert.
- J'ai extrait le WebM du pire cas, puis je l'ai analysé avec ffprobe et lu dans Chrome.

**Verdict : OK, avec une limite du banc à recetter sur un vrai onglet.**

| Point | Mesure | Avis |
|---|---|---|
| Ordre des baisses | Débit 1,5 → 0,96 → 0,392 → 0,3 Mb/s ; images 5 i/s, puis ×0,75, puis ×0,5 | Conforme |
| Changement de résolution | 1920×1080 → 1440×810 à 4,47 s → 960×540 à 6,47 s. Le rapport 16:9 est gardé à chaque marche | Pas de déformation, l'image garde son cadre |
| Lecture dans Chrome | 121 relevés pendant la lecture. Aucun arrêt, aucun événement `waiting`. Le changement de taille (`resize`) se fait sans à-coup. Lecture jusqu'à 30,1 s | OK |
| Son | Opus stéréo, 30,1 s lisibles. Aucun silence de plus de 0,3 s sous −50 dB | OK jusqu'au bout |
| 540 px pour un tutoriel | Simulation sur une vraie page de l'app (Profil), réduite à 960×540 puis affichée en 1080 (`lisibilite-1080-vs-540.png`). Les titres, libellés et champs restent lisibles. Le texte d'aide de 12 à 13 px est flou mais se lit | Acceptable comme plancher. Les tableaux denses et le très petit texte deviennent difficiles, mais on n'atteint ce cas qu'en dernier recours |

**Limite du banc.** Sur le banc, le faux onglet est une toile redessinée à la nouvelle taille, avec un texte de taille fixe. À ×0,75 et ×0,5, l'image semble donc **zoomée** (le texte grossit, on voit moins de page ; comparer `banc-1080.png` et `banc-540.png`), au lieu d'être réduite. Ce n'est pas le comportement visé : sur un vrai onglet, `applyImage` passe par `applyConstraints` et doit réduire la page entière. Le code le dit, et un test unitaire couvre cet appel.

**À vérifier sur le vrai onglet, avec la prochaine version publiée** : à chaque marche de résolution, on doit voir **toute** la page, réduite, et non un recadrage.

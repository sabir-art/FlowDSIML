# Recette du 13/12 : lot 4, orbe A (D19) — claude/dev-mvp 37a58c94..fe51ee99

Référence : spec-orbe-a corrigée (52c9f98b). Test dans l'app locale (`VITE_AGENT=1`, faux backend, données fictives), avec l'e2e `orbe-agent-mouvement` en clair et en sombre.

**Verdict : OK pour le comportement. Une remarque sur la robustesse du test.**

| Point | Mesure | Avis |
|---|---|---|
| Action de plus de 150 ms | Mouvement pendant 862 à 971 ms, puis thinking (réponse attendue), puis stopped | OK, conforme au §1 corrigé |
| Action courte (textes) | Jamais de Mouvement (thinking puis stopped) | OK |
| Voix off sur 3 étapes | thinking › moving › thinking › moving › thinking › stopped. Chaque Mouvement mesure **598 à 606 ms** | Comportement OK |
| Mouvement réduit | Déplacement et écrasement nuls (0,0000) | OK |
| Orbe | `aria-hidden`, rien de focalisable | OK |
| A11Y-09 (ac14f9ef) | `aria-describedby="cfg-why"` n'est posé qu'une fois la page chargée : on ne pointe plus vers un texte absent | OK |

**Remarque sur le test, sans bloquer l'UX.**
- Sur ma machine, le contrôle « voix off sur 3 étapes » échoue 4 fois sur 4, en clair comme en sombre, avec ou sans mouvement réduit. Il mesure 598 ou 599 ms, pour un seuil `>= 600`.
- La minuterie vaut exactement `MOVE_MIN_MS = 600`. L'écart de 1 à 2 ms vient de la mesure : le début de Mouvement est noté un peu après le départ de la minuterie.
- Ce test risque donc d'échouer de temps en temps en CI.
- Deux corrections possibles :
  - accepter `>= 590` dans le test ;
  - ou noter le début de Mouvement avec la même horloge que la minuterie.

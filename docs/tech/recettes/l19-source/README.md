# Recette : L19, filtre « Source » des onglets Sondages et Segments

Captures en clair, 1 440 × 900 px, données fictives, source « Intégration » active (e2e `analytics-avance`,
`SHOTS_DIR=…`) :

- `l19-source-sondages.png` : onglet Sondages et tests, démo « Onboarding » ;
- `l19-source-segments.png` : onglet Segments, segment en construction (« 333 visiteurs correspondent » avec
  l'intégration, 766 pour toutes les sources).

## Mention retirée : pas d'espace vide

« Les filtres ne s'appliquent pas encore à cet onglet. » est retirée. Rien ne reste entre la barre de filtres et le
contenu de l'onglet : l'onglet suit directement la barre (`.an-toolbar`).

**Écart mesuré : 16 px**, sur les deux onglets, avec la source active. C'est la règle commune de la barre de filtres
(`.mk .an-toolbar { margin-bottom: 16px }`, `analytics.css`), la même sur tous les onglets : Vue d'ensemble, Démos,
Sondages et Segments mesurent tous 16 px (barre jusqu'à 189 px, contenu à 205 px).

Les 24 px attendus ne sont donc l'écart d'aucun onglet aujourd'hui. Ils figurent dans l'ancienne maquette
`reference/analytics-avance.html`, où les filtres étaient dans l'en-tête de page et 24 px séparaient les onglets du
contenu. La spec L48-D (barre de filtres sous les onglets) ne fixe pas l'écart. Passer à 24 px est une ligne dans
`analytics.css`, pour tous les onglets à la fois : décision de l'UX.

## Vérifications

`e2e/analytics-avance.e2e.cjs` : 86/86. Sur Sondages puis Segments, source active : rien entre la barre et le contenu,
écart égal à la règle commune `.an-toolbar` (16 px).

## Vu au passage (hors L19)

À 1 440 px, sur Segments, la barre de filtres passe sur deux lignes (puce « Mobile », « Ajouter un filtre »,
« Enregistrer comme segment », puis la période et « Exporter » à la ligne). Inchangé par L19.

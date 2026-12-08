# Recette : retour à la ligne de la barre de filtres d'Analytics (règle UX du 08/12)

Règle : deux groupes. À gauche, les filtres (Démo, Source, puces, « Ajouter un filtre », « Enregistrer comme
segment », Réinitialiser) vont à la ligne à l'intérieur de leur groupe. À droite, la période et « Exporter » restent
sur la première ligne (`flex: none`). 8 px dans chaque groupe et entre les lignes. Même règle sur tous les onglets à
barre de filtres.

Captures en clair, données fictives, onglet Segments, deux puces actives (« Mobile », « France ») et la source
« Intégration » : `barre-filtres-segments-1440.png`, `barre-filtres-segments-1280.png`. Avant : à 1 440 px, la période
et « Exporter » passaient à la ligne, à droite (`docs/tech/recettes/l19-source/l19-source-segments.png`).

## Mise en œuvre

Dans `apps/web/src/pages/analytics/analytics.css`, à partir de 768 px : la barre (`.an-toolbar`) ne passe plus à la
ligne elle-même ; le groupe des filtres prend la place restante et passe à la ligne, avec 8 px ; le groupe de droite ne
rétrécit pas. Sous 768 px, la barre mobile garde ses règles (filtres dans la feuille « Filtres »). Le composant commun
`ListToolbar` et `packages/ui` ne changent pas. Temps réel garde sa propre barre (`lv-bar`), hors de cette règle.

## Vérifications

`e2e/l48d-analytics.e2e.cjs` (CI, part de la zone) : 43/43. À 1 440 et à 1 280 px, sur Segments puis sur la vue
d'ensemble : période et « Exporter » sur la première ligne, d'un seul tenant ; filtres sur deux lignes séparées de
8 px ; 8 px d'écart dans chaque groupe ; rien ne chevauche le groupe de droite ; aucun défilement horizontal. Avec
l'ancien CSS, ces quatre contrôles échouent. `analytics` 40/40, `analytics-avance` 82/82.

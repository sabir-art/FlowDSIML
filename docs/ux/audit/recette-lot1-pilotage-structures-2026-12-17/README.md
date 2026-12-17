# Recette · Lot 1, Pilotage par structure (F3 §2) · 17/12

Code : `claude/dev-mvp` à 977261f5, page Apprenants, onglet « Pilotage par structure ». J'ai lancé l'e2e `learners-structures` en local, en clair et en sombre : tous les contrôles passent, aucune erreur JS. Les données sont fictives.

**Verdict : KO, 1 P1.** Le reste est conforme à la maquette `maquettes/refonte/f3-suivi.html`.

## Conforme

- **Les 4 KPI**, avec l'objectif écrit (« 4 modules validés · objectif 80 % »).
- **La règle des 5 personnes.** « Antenne Est » (4 personnes) a toutes ses cases à « — », sans lien. Elle ne compte pas dans « 0 / 3 » et sort masquée dans le CSV. La phrase « Moins de 5 personnes : … » est écrite sous la légende.
- **Les paliers.** Le chiffre est toujours écrit dans la case. Le texte reste lisible sur chaque palier, en clair (blanc sur les deux plus foncés) comme en sombre (foncé sur les clairs). La légende a 5 paliers.
- **Un clic sur une case** ouvre « Tous les apprenants », filtré sur la structure et le module.
- **La courbe**, côté lecteurs d'écran : phrase de synthèse, ligne d'objectif, période 4 sem., 8 sem. ou Tout.
- **À 390 px**, la page ne défile pas en largeur ; seule la carte de chaleur défile dans sa carte.
- **Les ajouts du dev sont validés** : « Aucune pour l’instant », le libellé d'une case pour les lecteurs d'écran (« Antenne Nord, Prise en main : 92 %. Voir les apprenants ») et la phrase de synthèse.

## P1 · Textes de la courbe trop petits

La courbe est dessinée dans une zone de 656 × 200, puis réduite pour tenir dans la carte. À 1440 px, elle ne fait plus que 408 px de large : les graduations (« 100 % », « S48 », « Objectif 80 % ») ont une boîte de 9 px de haut, soit environ 7 px de corps. À 390 px, c'est encore plus petit. Notre minimum est de 10 px (E3). La courbe occupe aussi moins de la moitié de la hauteur de sa carte (voir la capture claire).

Correction attendue :
- dessiner la courbe à sa taille réelle, en pixels de l'écran (largeur mesurée, par exemple avec un ResizeObserver), au lieu de la réduire ;
- graduations à 12 px, valeurs (« 51 % », « Objectif 80 % ») à 12 px en gras ;
- hauteur du tracé : au moins 200 px, et la courbe remplit la carte jusqu'à la note « Formée ».

## P2 · Deux boutons « Exporter CSV » sur la même page

L'en-tête de la page a déjà un « Exporter CSV » (la liste des apprenants). L'onglet en ajoute un second, qui exporte autre chose. Les deux exports de l'onglet portent sur la carte de chaleur : on les déplace dans l'**en-tête de la carte** « Validation par structure et par module », à droite du titre, en petits boutons secondaires « CSV » et « PNG » (icônes `download` et `image`). Libellés pour les lecteurs d'écran : « Exporter le tableau en CSV » et « Exporter le tableau en image PNG ». À 390 px, ils passent sous le titre. La ligne vide au-dessus des KPI disparaît.

## P3

- Les colonnes des modules n'ont pas la même largeur (« Prise en main » est large, « Agenda » est étroit). Il faut des colonnes égales (`table-layout: fixed`).
- À 390 px, les en-têtes de module se coupent sur 4 lignes (« 1 · / Prise / en / main »). Donner aux colonnes une largeur minimale de 96 px : la carte défile déjà en largeur.
- À 390 px, l'onglet « Pilotage par structure » est coupé à droite. Faire défiler la barre jusqu'à l'onglet actif à l'ouverture.

## Captures

`pilotage-structures.png`, `pilotage-structures-sombre.png`, `pilotage-structures-390.png`, `pilotage-structures-390-sombre.png`.

## Seconde passe · 9a3b5d5c (CI verte)

L'e2e `learners-structures` passe en clair et en sombre, de même que `agent-reglages` (variables). Captures : fichiers `*-v2.png`.

**Verdict : OK.** Le P1 et le P2 sont levés.

| Point | Résultat |
| --- | --- |
| P1 courbe | **Levé.** Elle est dessinée à sa taille réelle (408 × 228 px à 1440 px), avec des textes de 12 px. Elle remplit la carte. |
| P2 exports | **Levé.** « CSV » et « PNG » sont dans la tête de la carte, et passent sous le titre à 390 px. Les noms pour lecteurs d'écran sont ceux attendus. |
| P3 colonnes égales | **Levé.** 4 × 106 px ; 96 px au minimum à 390 px. |
| P3 onglet à 390 px | **Levé.** L'onglet actif est ramené dans la vue. |
| Anonymat | **OK.** Aucun clic, « — » dans le PNG, aucun chiffre pour les lecteurs d'écran. |
| Agent : puce et titres | **Levé.** La puce dit « Entreprise ». La liste des étapes et le fil montrent la valeur d'exemple, jamais `{{…}}`. |

### P3 restants (non bloquants)

- `VAR_ELSEWHERE` et `VAR_USED` écrivent « Paramètres > Variables ». Il faut le chevron « › », comme partout dans l'app. `VAR_USED` doit aussi dire « pour l’instant » : « … je ne la supprime pas d’ici pour l’instant. Retirez-la dans Paramètres › Variables. » Ce refus disparaîtra quand la fenêtre C de `delete_variable` arrivera (§1 quater).
- À 390 px, « S50 » et « S51 » se touchent sous la courbe. Garder au plus 4 étiquettes de semaine, espacées d'au moins 40 px, et toujours afficher la dernière.

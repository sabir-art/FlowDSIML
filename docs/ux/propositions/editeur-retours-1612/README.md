# Retours éditeur du 16/12 (main 1e1a9d41) : r085, r086, r087, r089

Planches injectées dans l'éditeur réel (faux Supabase, données fictives acme.example). Elles sont produites par `planches.cjs` (`WEB_DIR=<apps/web/> OUT=<dossier> node planches.cjs`), avec les icônes Lucide de `icones.json`. Le code de l'app n'est pas modifié.

| Planche | Contenu |
| --- | --- |
| `planche-r085-r086-assistant.png` | Assistant : aujourd'hui, proposé, maquette validée (`specs/agent-01-planche-hd/agent-01-hd.html`), en clair et en sombre |
| `planche-r087-flou.png` | Flou : la fenêtre d'aujourd'hui, puis le panneau proposé (capture en clair et en sombre, étape HTML) |
| `r087-flou-{capture,html}-{clair,sombre}.png` | Les quatre écrans du Flou proposé, en 1440 × 900 |
| `planche-r089-reglages.png` | Réglages de la démo : aujourd'hui et proposé, en clair et en sombre |

## r085 Assistant : la mention en haut, et les autres écarts avec la maquette

Verdict : **à corriger**. La maquette validée place la mention en haut, et l'app la met en bas.

| # | Écart | Maquette validée | App (1e1a9d41) | Correction | Priorité |
| --- | --- | --- | --- | --- | --- |
| 1 | Place de « La conversation est effacée à la fermeture » | En haut : 2e ligne sous « Démo : … · Étape n », même style (12 px, texte atténué), **sans icône** | En bas, sous le champ, avec l'icône `history` | Déplacer `.ai-as-cleared` juste après `.ai-as-context` ; retirer l'icône ; style identique à `.ai-as-context`. Garder `aria-describedby="ai-as-cleared"` sur le champ. | P1 |
| 2 | Point final de la mention | « … à la fermeture. » | Sans point | Ajouter le point (`ai.assistant.cleared`) | P3 |
| 3 | Texte d'invite du champ | « Posez une question sur cette démo… » | « Demandez une modification… » | Reprendre le texte de la maquette, qui couvre les questions **et** les modifications. Le texte de verrou (`agent.lock.*`) reste. | P2 |
| 4 | Bouton « + » (Ajouter du contexte), spec AGENT-01 §4.1 | Présent, à gauche du bouclier | Absent | L'ajouter avant le bouclier (icône `plus`, 32 px, infobulle « Ajouter du contexte »). S'il est reporté à un autre lot, le dire au chef et l'inscrire dans `agent-01-outils-reportes.md`. | P2 |
| 5 | Cadre du champ à l'ouverture | Bordure neutre | Bordure de couleur primaire | À vérifier : c'est normal si le champ a le focus à l'ouverture (A3d) ; ce n'est pas un écart si la couleur disparaît quand le focus quitte le champ. | — |

Ce qui reste conforme, sans changement : le bouton `maximize-2` « Élargir le panneau » (spec AGENT-01 §6.3, ajouté après la maquette), la baguette « Assistance IA » dans le champ (arbitrage A3d, option 1), les trois suggestions de départ, l'orbe, « Bonjour {prénom} » et « Auto · Équilibré ».

## r086 Assistant en sombre : le fond du panneau

Verdict : **à corriger**. Le panneau reprend aujourd'hui le fond de l'éditeur, rgb(21, 25, 31) = `#15191F` (`--fd-color-surface` sombre). La maquette validée utilise **`#090A0F`** (sa variable `--surface` en sombre).

Jeton à créer, pour l'Assistant seulement :

```css
:root { --fd-color-assistant-bg: var(--fd-color-surface); }               /* clair : #FFFFFF, inchangé */
[data-theme='dark'] { --fd-color-assistant-bg: #090A0F; }                 /* sombre : noir de la maquette */

.ed-tool[data-tool-panel='assistant'] {
  background: var(--fd-color-assistant-bg);
  --fd-color-surface: var(--fd-color-assistant-bg);  /* champ, suggestions et cartes prennent le même noir */
}
```

- Le reste de l'outil en sombre ne change pas : rail, colonne des étapes, canevas et autres panneaux gardent `#15191F`.
- Les filets du panneau gardent `--fd-color-border`. Le texte atténué reste lisible : `--fd-color-text-muted` sur `#090A0F` dépasse 4,5:1 (à mesurer lors de la recette).
- La planche (colonne « Proposé (sombre) ») montre le résultat : l'orbe ressort sur le noir comme dans la maquette.

## r087 Flou : rester sur l'étape, avec un panneau à côté

Verdict : **à refaire**. Aujourd'hui, Flou ouvre la fenêtre plein écran « Flouter des zones » (`BlurModal`, L48-E §4) : on perd l'étape, le rail et la liste des étapes. Proposé : **le même panneau d'outil que les autres** (à droite, 360 px), et l'étape reste au canevas.

### Sur une capture (étape image)

- **Clic sur Flou** (rail) ou touche B : le panneau « Flou ou masque » s'ouvre, le rail montre l'outil actif, le canevas passe en mode tracé (curseur en croix).
- **Au canevas** : une pastille sous la capture, « Tracez un rectangle pour ajouter une zone · Échap pour terminer ». On trace autant de zones qu'on veut. La zone choisie a un contour primaire, 4 poignées et l'étiquette « Zone 1 · Flou » sous son coin droit. Les autres zones montrent seulement leur effet.
- **Panneau**, de haut en bas :
  1. L'aide `square-dashed` : « Tracez un rectangle sur la capture pour flouter ou masquer une zone. »
  2. « Zones de cette étape » et leur nombre, puis une ligne par zone : icône de style (`droplet` Flou, `grid-3x3` Pixels, `square` Masque), « Zone n · Style », et une corbeille « Supprimer la zone n ». Un clic sur une ligne choisit la zone au canevas, et inversement.
  3. « Zone n », avec les réglages existants de `BlurPanel` : Style (Flou, Pixels, Masque), Intensité, Appliquer à (Cette étape, Toutes). Couleur, Texte et « Forme et position » restent dans leur repli, comme aujourd'hui.
  4. La note d'information existante (`editor.blur.info`) ou, pour un masque, `burnInfo`.
  5. Le pied : « Chaque zone est enregistrée tout de suite. Ctrl + Z annule. »
- **Plus de boutons « Annuler » ni « Appliquer le flou »** : comme dans les autres panneaux, chaque zone est enregistrée tout de suite, et Ctrl + Z ou l'historique annulent. La confirmation « Abandonner les modifications ? » disparaît avec la fenêtre.
- **Fermer** : la croix du panneau, Échap (sort d'abord du mode tracé, puis ferme le panneau), ou un autre outil du rail. Les zones restent visibles au canevas, avec leur effet.
- Le zoom (− / + / Ajuster) est celui du canevas de l'éditeur ; la fenêtre n'a plus besoin du sien.
- Un clic sur une zone du canevas hors de l'outil ouvre ce panneau sur la zone (c'est l'`initial` d'aujourd'hui).

### Sur une étape HTML

Aujourd'hui, Flou est grisé sur une étape HTML (infobulle « Sur une capture d'écran seulement »), alors que la barre d'actions de l'élément sait déjà « Flouter » et « Masquer » (`html_ops` `blur` et `hide`). Proposé : **Flou est actif** et ouvre le même panneau, en mode **éléments** au lieu de rectangles.

- La barre « Étape HTML » au-dessus de la page dit : « Flou : cliquez sur un élément pour le flouter. Échap pour terminer. » L'élément survolé a un contour pointillé primaire.
- Un clic floute l'élément (la règle `blur` existante). Le panneau liste « Éléments de cette étape » : `droplet` et le texte de l'élément entre guillemets, ou `eye-off` pour un élément masqué, avec une corbeille « Retirer le flou ».
- « Élément choisi » : Effet (Flouter, Masquer) et Appliquer à (Cette étape, Toutes), comme dans la barre d'actions.
- Note : « « Masquer » retire l'élément de la page. Les zones libres et les pixels restent réservés aux captures. »
- Pied : « Chaque élément est enregistré tout de suite. Ctrl + Z annule. »
- Sur une étape vidéo ou de fin, Flou reste grisé avec son infobulle actuelle.

## r089 Réglages de la démo : chaque rubrique séparée

Verdict : **à corriger**. On voit 3 blocs, car seules « Langue et étiquettes » et « Format des écrans » ont un filet. Les 8 rubriques repliées suivent sans séparation, avec des titres d'un autre style.

Correction (planche, colonnes « Proposé ») :

- **10 rubriques, une par bloc**, séparées par un filet pleine largeur (`1px solid var(--fd-color-border)`), sans filet sur la première.
- **Même titre partout** : icône Lucide 16 px atténuée, puis le titre en 13 px, graisse 600, couleur texte. Pour les deux premières, les icônes sont `languages` (Langue et étiquettes) et `proportions` (Format des écrans), et le titre passe du style « intertitre » au style des rubriques.
- **Rubriques repliées** : ligne de 48 px (au lieu de 32), marge de 16 px de chaque côté, avec le résumé atténué et le chevron à droite, comme aujourd'hui.
- **Rubriques ouvertes** (les deux premières) : 14 px au-dessus, 16 px en dessous, 10 px entre le titre et le premier champ.
- Pas de changement de contenu ni d'ordre.

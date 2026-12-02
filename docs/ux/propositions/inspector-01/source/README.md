# INSPECTOR-01 v1.1 · source HTML et CSS des planches

Ce dossier contient la source qui a servi aux planches `../v1-1-planche-voix-off.png`, `../v1-1-planche-contenu.png`, `../v1-1-planche-ecran.png` et `../v1-1-planche-apparence-demo.png`. Le HTML de chaque panneau est celui des planches, généré par le même script, sans retouche. Il fait foi avec les planches.

## Fichiers

| Fichier | Rôle |
|---|---|
| `inspector-01-v1-1.html` | Les 14 panneaux (15 sections : la Voix off a deux états). Chaque panneau est dans une `<section id>`, rendu en clair puis en sombre. |
| `tokens.css` | Copie de `packages/ui/src/tokens.css` de l'app (main b163f58) : les mêmes jetons que l'app. |
| `inspector.css` | Langage commun des panneaux (v1). Ses jetons `--fd-insp-*` renvoient aux jetons de l'app ; la valeur correspondante est en commentaire sur chaque ligne. Identique à `../inspector.css`. |
| `v1-1.css` | Les corrections de la v1.1 (proximité, actions à contour, Synthèse, boutons icône de 28 px…). Identique à `../v1-1.css`. |
| `textes.md` | Les textes exacts de chaque panneau, dans l'ordre d'affichage, avec les infobulles. |
| `plus-jakarta-sans-fr-wght.woff2` | La police de l'app, pour ouvrir le fichier hors ligne. |

Ordre de chargement : `tokens.css`, puis `inspector.css`, puis `v1-1.css`. Le bloc `<style>` du HTML ne sert qu'à disposer la planche ; il ne fait pas partie du composant.

## Sections

| id | Panneau |
|---|---|
| `#voix-off` | Voix off, voix IA en place |
| `#voix-off-nouvelle-voix` | Voix off, nouvelle voix à écouter |
| `#etape` | Étape |
| `#bouton-action` | Bouton d'action |
| `#points-interet` | Points d'intérêt |
| `#hotspot` | Hotspot sélectionné |
| `#suite-parcours` | Suite du parcours |
| `#flou` | Flou (panneau de la fenêtre) |
| `#zoom` | Zoom |
| `#projecteur` | Projecteur |
| `#recadrage` | Recadrage |
| `#image` | Image |
| `#design` | Design |
| `#assistant` | Assistant |
| `#reglages` | Réglages de la démo |

Chaque section contient deux cadres : `.cadre[data-theme="light"]` et `.cadre[data-theme="dark"]`. Le panneau lui-même est `.insp.v11` : 320 px de large, cadre de 800 px de haut ; au-delà, le panneau défile.

## Contrôle

Le HTML de chacun des 15 panneaux est identique, octet pour octet, à celui des fichiers qui ont produit les quatre planches v1.1. Les CSS sont les mêmes. `tokens.css` est celui de l'app, qui n'ajoute que `--fd-color-selection`, un jeton que l'inspecteur n'utilise pas.

Seule différence avec les images : sur les planches, le cadre masque le filet gauche du panneau (`border-left: 0`). Dans l'app, ce filet reste : c'est la séparation entre le canevas et le panneau. Le fichier le garde.

Toutes les données sont fictives.

## Ajouts L62 du 02/12 (hors planches v1.1)

Ces deux lignes de la Voix off ont été arbitrées après les planches. Le HTML des sections `#voix-off` et `#voix-off-nouvelle-voix` n'est donc plus identique aux images v1.1.

- **Aperçu**, attribut `data-l62="apercu"` : la dernière ligne de la région Synthèse, sous Voix. Elle comprend le bouton rond de 28 px (même composant que la carte « Voix en place »), l'onde et la durée. Le bouton lit le texte avec la langue et la voix choisies, sans enregistrer, et l'écoute compte dans le quota. Un clic sert l'aperçu déjà produit tant que le texte, la langue et la voix n'ont pas changé ; sinon, il en demande un nouveau. Aucune génération pendant la frappe. Classe `.pv`, dans `v1-1.css`.
- **Position du lecteur**, attribut `data-l62="position-lecteur"` : la ligne sous Style dans la section Lecteur, présente seulement quand Style = Orbe (section `#voix-off-nouvelle-voix`). C'est un segmenté de 5 icônes : Automatique, puis les 4 coins (En haut à gauche, En haut à droite, En bas à gauche, En bas à droite). La position vaut pour toute la démo. Dans l'aperçu de l'éditeur, l'orbe s'affiche à cette position quand l'outil Voix off est ouvert, et on peut l'y glisser ; un dépôt près d'un coin le prend comme réglage. Côté visiteur, ce choix remplace la place automatique, et le visiteur peut toujours déplacer l'orbe.

## Variables nommées par leur libellé (L46, 02/12)

La maquette ne montre plus aucune clé `{{…}}`. Suite du parcours (« Si Nom de l’entreprise »), Assistant (texte barré) et le résumé de Réglages › Variables (« 2 variables ») suivent L46 : jamais la clé.

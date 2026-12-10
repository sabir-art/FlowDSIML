# Poids du lecteur public (apps/player)

Relevé du 10 décembre 2026, sans changement de code. Build de production de `apps/player` (Vite 7, cible es2020),
sur `claude/dev-mvp` (d11cbed3). Les tailles « gzip » sont celles que Vite affiche ; le serveur peut compresser autrement
(brotli), mais l'ordre de grandeur et les écarts restent valables.

## 1. Ce que télécharge le premier écran

Le lecteur a **une seule entrée** pour la démo, la page publique, le Centre de formation et la porte (mot de passe,
e-mail). Le premier écran charge donc le même ensemble, quelle que soit la page ouverte.

| Fichier | Brut | gzip | Chargé |
|---|---:|---:|---|
| `index.js` (tout le lecteur) | 505,7 Ko | 171,9 Ko | au premier écran |
| `index.css` (tous les styles) | 83,1 Ko | 16,8 Ko | au premier écran |
| `index.html` | 1,0 Ko | 0,5 Ko | au premier écran |
| Police Plus Jakarta Sans (Google Fonts) | — | — | au premier écran, feuille externe qui bloque l'affichage |
| **Total du premier écran (hors police)** | **589,8 Ko** | **189,2 Ko** | |

Chargé seulement à la demande (bien découpé) :

| Fichier | Brut | gzip | Quand |
|---|---:|---:|---|
| `PlayerOrb.js` + `.css` | 10,7 Ko | 4,6 Ko | démo dont le lecteur audio est l'orbe |
| `three.module.js` (three.js) | 667,4 Ko | 172,2 Ko | idem, puis seulement si WebGL est disponible |
| `engine.js` (moteur de l'orbe) | 50,1 Ko | 18,9 Ko | idem |
| `certificate.js` | 6,0 Ko | 2,7 Ko | clic sur « Télécharger l'attestation » (Centre) |
| `pdfTaggedBrowser.js` (pdfkit) | 1 456,6 Ko | 412,5 Ko | idem, après `certificate.js` |
| 3 polices TTF de l'attestation | 3 × 129 Ko | — | idem, lues par pdfkit seulement |

L'attestation PDF et l'orbe sont donc déjà chargés à la demande : ils ne pèsent rien au premier écran.

## 2. Contenu du fichier d'entrée

Taille de chaque module dans `index.js`, **avant** minification (relevé par un greffon Rollup local, hors dépôt) :

| Module | Avant minification | Utile au premier écran ? |
|---|---:|---|
| `zod` (validation du manifeste) | 254 Ko | oui : `parseManifest` valide le manifeste reçu (api.ts), et l'aperçu de l'éditeur (`fd:preview`) |
| `tldts` (liste des suffixes publics) | 108 Ko | **non** : sert à `siteOf` dans `core/htmlSanitize.ts`, que le lecteur n'appelle pas |
| `player/Player.tsx` | 76 Ko | oui |
| `player/i18n.ts` | 38 Ko | oui (textes FR et EN) |
| `player-core/htmlFrame.ts` | 37 Ko | pour les étapes HTML seulement |
| `player/Center.tsx` | 29 Ko | Centre seulement |
| `manifest/index.ts` | 27 Ko | oui (schémas) |
| `lucide-preact` | 26 Ko | oui (icônes utilisées seulement) |
| `core/agent/tools.ts` | 26 Ko | **non** : définitions d'outils de l'agent de l'éditeur |
| `preact` | 21 Ko | oui |
| `player-core/liveFrame.ts` | 19 Ko | pour les étapes HTML vivantes seulement |

**Pourquoi `tldts` et `core/agent/tools.ts` sont là** : le lecteur importe depuis `@flowdsiml/core` (index qui
réexporte tout, `export * as agent`, `export * from './htmlSanitize'`). Aucun `package.json` des paquets ne déclare
`"sideEffects": false` : Rollup garde donc tout module importé dont il ne peut pas prouver qu'il est sans effet. Les
modules eux-mêmes ne sont pas utilisés.

## 3. Mesures des pistes (builds d'essai, hors dépôt)

| Essai | `index.js` brut | gzip | Écart gzip |
|---|---:|---:|---:|
| Actuel | 505,7 Ko | 171,9 Ko | — |
| `core` et `tldts` déclarés sans effets de bord | 386,4 Ko | 124,3 Ko | **−47,6 Ko (−28 %)** |
| `zod` retiré (pour mesurer son poids seulement) | 413,8 Ko | 145,8 Ko | −26,1 Ko |

Les styles du Centre et de la page publique (`center*.css`, `public-page.css`) font environ 26 Ko bruts sur les
117 Ko de sources CSS du lecteur, soit environ 3 à 4 Ko gzip au premier écran d'une démo.

## 4. Trois pistes, classées par gain et par risque

1. **Déclarer `"sideEffects": false` dans `packages/core/package.json`** (et vérifier `packages/manifest`,
   `player-core`, `ui`). Gain mesuré : −47,6 Ko gzip au premier écran, pour toutes les pages (démo, Centre, porte),
   sans toucher au code du lecteur. Risque faible : il faut vérifier qu'aucun module de `core` n'a un vrai effet de bord
   au chargement (enregistrement global, CSS importé). Les CSS doivent rester marqués comme effets de bord
   (`"sideEffects": ["*.css"]`). Contrôle : build du lecteur et de l'app, e2e du lecteur (html-player, center,
   publication), instantané des styles. **Rapport gain/risque le meilleur.**
2. **Police auto-hébergée** au lieu de la feuille Google Fonts. Le lecteur public charge aujourd'hui une feuille
   externe (`fonts.googleapis.com`) qui bloque l'affichage et envoie l'adresse IP du visiteur à Google pour chaque
   démo vue. Le dépôt a déjà la police (TTF de l'attestation, licence OFL) ; en WOFF2, sous-ensemble latin, 3 graisses :
   environ 60 à 90 Ko, servis par le même domaine et mis en cache. Gain : une connexion à deux domaines de moins avant
   le premier affichage, et un point RGPD en moins. Risque faible à moyen (rendu du texte à vérifier : instantané des
   styles, e2e visuels). La question RGPD peut demander l'avis du propriétaire.
3. **Valider le manifeste sans `zod` complet au premier écran** : passer à `zod/mini` (zod 4, découpable) dans
   `packages/manifest`, ou valider côté lecteur avec un contrôle plus léger. Gain : jusqu'à environ 26 Ko gzip (poids
   mesuré de zod), sans doute 15 à 20 Ko en pratique avec `zod/mini`. Risque moyen : `packages/manifest` est le
   contrat partagé par l'éditeur, le lecteur et les fonctions ; un changement d'API de validation touche les trois et
   demande une passe complète de tests.

Écartée pour l'instant : découper le Centre et la page publique en chargement à la demande. Gain estimé faible (environ
5 à 8 Ko gzip de JS et 3 à 4 Ko de CSS pour une démo seule), pour plus de complexité dans `main.tsx`. À reconsidérer si
le Centre grossit.

## 5. Méthode

- Tailles : sortie de `vite build` (`apps/player`, variables de build fictives).
- Contenu par module : greffon Rollup temporaire (`generateBundle`, `renderedLength` de chaque module), écrit hors du
  dépôt puis supprimé.
- Essais : configurations Vite temporaires hors dépôt, `treeshake.moduleSideEffects` pour `packages/core` et `tldts`,
  puis `external: ['zod']` pour mesurer zod. Aucune n'est un correctif à appliquer tel quel.

## 6. Lot P1 appliqué : `"sideEffects": false` dans `packages/core`

`packages/core` n'a ni CSS ni instruction exécutée au chargement (relu : aucun appel, aucune écriture sur `window`,
`document` ou `globalThis` au premier niveau). La déclaration est donc sans réserve, sans liste de CSS à garder.

| Build de production | Avant | Après | Écart |
|---|---:|---:|---:|
| Lecteur, `index.js` (premier écran) | 505,7 Ko · 171,9 Ko gzip | 386,4 Ko · 124,3 Ko gzip | **−47,6 Ko gzip (−28 %)** |
| Lecteur, `index.css` | 83,1 Ko · 16,8 Ko gzip | identique | 0 |
| App membres, JS du premier écran (entrée et préchargements) | 1 793,7 Ko · 579,7 Ko gzip | 1 647,7 Ko · 527,0 Ko gzip | **−52,7 Ko gzip** |
| App membres, total des fichiers JS | 7 100,2 Ko | 6 962,8 Ko | −137,4 Ko |
| App membres, CSS | 632,1 Ko | identique | 0 |

`tldts` et les définitions d'outils de l'agent ne sont plus dans le fichier d'entrée du lecteur. Dans l'app membres,
quelques modules de `core` (variables, glossaire, langue, type de contenu) passent dans de petits fichiers partagés :
ils ne sont plus copiés dans l'entrée.

Vérifications : e2e du lecteur sur le serveur de développement et sur le build de production (html-player, center,
page-publique, publish-player, quiz-player, formation-player, player-resume, orbe-lecteur, dates-en-gb) ;
player-sandbox-vivant et player-robustesse sur le serveur de développement, comme en CI (sur un build de production,
ils échouent de la même façon avant et après le changement) ; instantané des styles de l'app, build d'avant contre
build d'après ; extension (build, manifeste figé, capture) ; tests unitaires et typage de tout le dépôt.

## 7. Lot P2 appliqué : police servie par l'application

**Lecteur public.** La feuille Google Fonts est retirée de `index.html`. `src/fonts.css` déclare les quatre
sous-ensembles que servait Google (latin, latin étendu, vietnamien, cyrillique étendu), avec les mêmes fichiers (paquet
`@fontsource-variable/plus-jakarta-sans` 5.3.0), les mêmes plages de caractères, `font-display: swap` et les graisses 400
à 800 de l'adresse remplacée. Licence SIL OFL 1.1, sans nom réservé : `src/assets/fonts/OFL-plus-jakarta-sans.txt`.
Les polices ne sont jamais intégrées en base64 dans la feuille (`assetsInlineLimit`) : chaque sous-ensemble n'est
téléchargé que si la page contient ses caractères. Le sous-ensemble latin est préchargé dès le HTML.

**App membres.** Elle servait déjà sa police (L33), mais sans la précharger, contrairement à ce que disait le
commentaire de `index.html`. Le sous-ensemble du texte (`plus-jakarta-sans-fr-wght`, 17 Ko) est maintenant préchargé.

Le greffon de préchargement est commun aux deux : `packages/core/src/fontPreload.ts` (outil de build, testé).

| Mesure (build de production) | Avant | Après |
|---|---|---|
| Lecteur : requêtes vers fonts.googleapis.com / fonts.gstatic.com | 2 domaines tiers, IP envoyée à Google | aucune |
| Lecteur : `index.css` | 83,1 Ko · 16,8 Ko gzip | 84,5 Ko · 17,3 Ko gzip (règles `@font-face`) |
| Lecteur : police latine (woff2, même domaine, préchargée) | — | 27,4 Ko |
| Lecteur : rendu d'une démo, capture 1 440 px | police Google | identique au pixel près |
| App : fin du chargement de la police du texte, 3G simulée (150 ms, 1,6 Mb/s), 3 essais | 2,78 à 2,79 s | **0,79 s** |

Contrôle permanent : `e2e/lecteur-police.e2e.cjs` (étape CI). Il échoue sur l'ancien lecteur (requêtes Google, aucune
police locale) et passe sur le nouveau ; avec `BUILD=1`, il vérifie aussi le préchargement sur un build.

Restent des mentions de Google Fonts hors du produit : les maquettes de `docs/ux/maquettes/` et, dans `packages/ui`,
le commentaire de `tokens.css` (fichier généré) et la constante `googleFontsUrl` de `tokens.ts`, exportée mais utilisée
nulle part.

## 8. Lot P3 appliqué : schémas du manifeste en zod/mini

`packages/manifest` est réécrit avec `zod/mini` (même version de zod, 4.6.7) : des fonctions (`z.optional(s)`,
`z._default(s, v)`, `z.catch(s, v)`, `s.check(z.maxLength(n))`…) au lieu de méthodes enchaînées. Le lecteur n'embarque
plus que la partie de zod qu'il utilise. Mêmes noms exportés, mêmes règles, mêmes types : aucun autre fichier de code
n'a changé (le reste du dépôt n'utilise que `parse`, `safeParse` et les types). Les fonctions Edge n'importent pas
`@flowdsiml/manifest` ; l'extension non plus.

| Build de production | Avant | Après | Écart |
|---|---:|---:|---:|
| Lecteur, `index.js` (premier écran) | 387,7 Ko · 124,7 Ko gzip | 325,5 Ko · 108,3 Ko gzip | **−16,4 Ko gzip (−13 %)** |
| Lecteur, `index.css` | identique | identique | 0 |
| App membres, JS du premier écran (entrée et préchargements) | 1 069,7 Ko · 327,6 Ko gzip¹ | identique | 0 (zod n'y est pas) |
| App membres, total des fichiers JS | 6 810,7 Ko | 6 688,6 Ko | −122,1 Ko |

¹ Mesure de ce lot (gzip niveau 9 sur l'entrée et les `modulepreload` de `index.html`), pas celle du §6.

**Comment l'équivalence est prouvée.** Avant la réécriture, une copie figée des schémas en zod classique et un
corpus fictif (`src/testing/corpus.ts` : une démo qui remplit chaque champ, une démo minimale, un lot d'événements)
ont été ajoutés. Chaque schéma exporté a été comparé sur l'entrée de base et sur chaque champ abîmé de 24 façons
(absent, null, mauvais type, chaîne trop longue, hors bornes, adresse http ou javascript:, NaN…) : mêmes succès et
échecs, mêmes sorties, même schéma JSON (bornes, formats, valeurs permises, valeurs par défaut) en entrée et en
sortie, mêmes types. Aucun écart ; le test détectait bien une valeur de repli retirée et une borne décalée d'un
caractère (essais volontaires, annulés). Aucun bug existant révélé.

**Non-régression.** Les sorties du corpus (19 371 cas) et les schémas JSON sont figés dans deux instantanés
(`src/testing/*.snap.json`, une ligne par cas), générés avec la copie classique puis vérifiés avec zod/mini ; la copie
classique est ensuite retirée. Un changement voulu du contrat se voit dans le diff de l'instantané, qu'on régénère
avec `pnpm --filter @flowdsiml/manifest exec vitest run -u`.

Vérifications : tests unitaires, typage, lint et format de tout le dépôt ; builds du lecteur, de l'app et de
l'extension (manifeste figé) ; e2e du lecteur et de l'éditeur qui passent par le manifeste (voir le compte rendu
du lot) ; instantané des styles de l'app, build d'avant contre build d'après.

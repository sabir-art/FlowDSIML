# Revue de l'interface de l'extension (31/12)

Suite de la revue de l'app web (`../revue-interface-2026-12-31/`), avec la même grille et les mêmes niveaux de gravité.

## Méthode

- **Source :** les 200 captures du dev extension, sur claude/dev-extension 3508e1e51, dossier `docs/ux/audit/extension-2026-12-31/`. Version 0.4.34, sites fictifs, taille réelle, en clair et en sombre.
- **Ce qui est relu :** popup (32 états), barre et cartes dans la page, vérification (captures, page interactive, vidéo), autorisations et échecs.
- **Sur cette branche :** seuls les recadrages utiles sont dans `img/` ; les 200 images restent sur la branche de l'extension.
- **Périmètre des corrections :** `apps/extension`.
- **Hauteur du popup :** les captures font 640 px de haut. Chrome limite le popup à 600 px (`--pp-max` dans `socle.css`) : ce qui est bas sur une capture l'est encore plus en vrai.

## Lot X1 : popup

Le popup est soigné, en clair comme en sombre : mêmes composants, mêmes boutons, textes à la bonne typographie. Les espaces fines avant `?` sont bien là. Les boutons de danger en sombre (fond saumon, texte presque noir) ont un bon contraste.

### X1-01 · Visible · La destination passe sous le bas du popup

![Accueil normal, puis avec un bandeau, puis avec le choix d'espace](img/x1-01-destination.png)

**Constat.** Sur l'accueil, la ligne « Dans Acme · Nouvelle démo · Changer » vient après les quatre modes (`#dest-row`, après `#modes` dans `index.html` l. 200). Elle sort de l'écran dès que quelque chose s'ajoute en haut :
- le bandeau « Un enregistrement vidéo a été interrompu » (état 07) ;
- le bandeau « Démo envoyée » (état 15) ;
- le choix d'espace quand il y en a plusieurs (états 30 et 32).

On lance alors une capture sans voir où elle ira. Avec la limite réelle de 600 px, la ligne disparaît encore plus souvent.

**Correction.** Dans `entrypoints/popup/index.html`, déplacer le bloc `#dest-row` (l. 200 à 204) juste après la ligne du site (« Sur Catalogue · … »), avant `ul#modes`. Le choix de la destination précède le choix du mode, comme dans les vues de mode, où la destination est déjà en haut.

**Test.** Dans `popup-hauteur.e2e.cjs`, à 600 px de haut, avec le bandeau de l'état 07 puis avec le choix d'espace (12 espaces) : `#dest-row` est entièrement visible sans défilement (son bas est au-dessus du pied du popup).

### X1-02 · Détail · Connexion : formulaire différent de celui de l'app

![Connexion du popup](img/x1-02-connexion.png)

**Constat.** Le formulaire du popup ne suit pas celui de la page de connexion de l'app :
- le libellé dit « E‑mail » au lieu de « Adresse e‑mail professionnelle » ;
- le champ n'a pas d'exemple ;
- « Se connecter » est un petit bouton à droite, en bas, alors que « Se connecter avec TutoClick » prend toute la largeur au-dessus.

C'est le même écart que L1-01 dans l'app.

**Correction.** Dans `lib/frStrings.ts` :
- l. 201, `email` = « Adresse e‑mail professionnelle » ;
- nouvelle clé `emailPlaceholder` = « nom@entreprise.example », posée en `placeholder` sur `#email` (`index.html` l. 90).

Dans `index.html` l. 447, le bouton `type="submit"` prend toute la largeur (`btn btn-primary btn-block`), sans icône, comme celui de l'app.

**Test.** Dans `popup.e2e.cjs`, le libellé du champ est « Adresse e‑mail professionnelle » avec l'exemple, et le bouton « Se connecter » fait la largeur du formulaire.

### X1-03 · Détail · « Espace de travail » dans le menu, « Espace » partout ailleurs

![En-tête de la liste des espaces dans le menu](img/x1-03-espace-de-travail.png)

**Constat.** Le menu titre la liste « Espace de travail ». Le sélecteur dit « Espace : Acme », la destination dit « Espace », et l'app dit « Espace ».

**Correction.** Dans `lib/frStrings.ts` l. 611, `wsSection` = « Espace ».

**Test.** Dans `popup-membres.e2e.cjs`, l'en-tête de la liste des espaces du menu vaut « Espace ».

### X1-04 · Détail · Taille de l'onglet : « 1440 » sans unité

![Choix de la taille de l'onglet](img/x1-04-1440.png)

**Constat.** Le choix « Actuelle / 1440 / Mobile » montre un nombre seul. On ne sait pas que c'est une largeur en pixels.

**Correction.** Dans `entrypoints/popup/index.html` l. 296, le texte du bouton devient « 1440 px », avec une espace insécable (NUM-01). `aria-label` = « Largeur de 1440 pixels ».

**Test.** Dans `popup.e2e.cjs`, le bouton de valeur `1440x900` affiche « 1440 px ».

### X1-05 · Détail · Confirmation pendant une capture : « Pause » et « Terminer » restent actifs

![Confirmation « Annuler la capture ? »](img/x1-05-confirmation.png)

**Constat.** Quand on clique sur « Annuler la capture » ou « Se déconnecter » pendant une capture, la question s'affiche (`#cancel-ask`, `#logout-ask`). Mais « Pause » et « Terminer » restent actifs en dessous : deux rangées d'actions se disputent la réponse.

**Correction.** Dans le code de la vue en cours (`enCours.ts`), tant que `#cancel-ask` ou `#logout-ask` est visible :
- masquer `#pause` et `#stop` (`hidden`) ;
- les rendre à la fermeture de la question ;
- le focus va sur le bouton « Continuer la capture ».

**Test.** Dans `popup.e2e.cjs`, après « Annuler la capture », `#pause` et `#stop` sont cachés. Après « Continuer la capture », ils reviennent.

### X1-06 · Détail · Capture non envoyée : date en chiffres

![Carte « Une capture n’a pas été envoyée »](img/x1-06-date.png)

**Constat.** La carte dit « Commencée le 24/12 à 09:05 ». `microcopy.md` demande des dates courtes en toutes lettres (« 24 déc. »), écrites avec `Intl`.

**Correction.** Dans `entrypoints/popup/nonEnvoye.ts` l. 83, `date` = `new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(started)`, ce qui donne « 24 déc. ».

**Test.** Dans `popup-recette-043.e2e.cjs` (ou le test de la capture non envoyée), la carte affiche « Commencée le 24 déc. à 09:05 ».

## Lot X2 : écrans de vérification (captures, page interactive, vidéo)

Les trois écrans sont clairs. Ils montrent bien ce qui part et ce qui reste dans le navigateur, en clair et en sombre.

À confirmer par le dev : sur 3 captures en sombre (`verif-captures-3-captures`, `-une-capture`, `verif-zones-reunies`), l'en-tête de la page apparaît une deuxième fois à la place de la barre du bas. Les autres captures en sombre ont bien leur barre. Cela vient sans doute de la prise de vue, mais il faut le vérifier.

### X2-01 · Visible · Vérifier la vidéo : la barre du bas est plus étroite que la page

![Bas de l’écran Vérifier la vidéo, à 1440 px](img/x2-01-pied-video.png)

**Constat.** À 1440 px, le contenu de la vidéo occupe 1232 px, mais les boutons de la barre du bas (« Supprimer l’enregistrement », « Envoyer ») tiennent dans 792 px centrés. Ils ne sont alignés ni avec la vidéo ni avec la liste des zones. La règle de `video-review/style.css` (`.bar > div { max-width: 1232px }`) a la même force que celle de `html-review/style.css` (792 px). Dans la feuille compilée, c'est la seconde qui gagne.

**Correction.** Dans `entrypoints/video-review/style.css` l. 344, rendre la règle plus forte : `.vrw ~ .bar > div { max-width: 1232px; }`, ou une classe propre à la page sur `.bar` (`.bar.bar--video > div`).

**Test.** Dans `video-revue.e2e.cjs`, à 1440 px : le bord gauche de « Supprimer l’enregistrement » est à 2 px près de celui de la vidéo, et le bord droit d'« Envoyer » à 2 px près de celui de la liste des zones.

### X2-02 · Visible · Vérifier avant l'envoi (page) : « 0 scripts », « 0 données personnelles »

![Résumé avec des compteurs à zéro](img/x2-02-zero.png)

**Constat.** Le résumé écrit « 0 scripts » et « 0 données personnelles ». En français, zéro prend le singulier : « 0 script », « 0 donnée personnelle ». Le code choisit le pluriel dès que `n !== 1` (`tile()`, `html-review/main.ts` l. 877).

**Correction.** Dans `entrypoints/html-review/main.ts`, `tile()` choisit la forme avec `new Intl.PluralRules('fr-FR').select(n) === 'one'`, ce qui vaut pour 0 et 1. Il faut faire de même partout où l'extension choisit entre `_one` et `_other` à la main (recherche `=== 1 ?`).

**Test.** Dans `html-verification.e2e.cjs`, une page sans script affiche « 0 script » et « 0 donnée personnelle ». Ajouter un test unitaire sur `tile` avec 0, 1 et 2.

### X2-03 · Détail · Vérification à une capture : double espace avant « · »

![Titre de l’aperçu à une capture](img/x2-03-double-espace.png)

**Constat.** Le titre de l'aperçu s'affiche « Annuaire  · 2 détections », avec un écart double. Le dev l'a vu aussi. Dans `review/main.ts` l. 356 et 357, le texte commence par une espace (`` ` · ${…}` ``), alors que la ligne met déjà un écart entre ses éléments.

**Correction.** Retirer l'espace du début : `` `· ${…}` ``. Il faut aussi que l'écart entre le nom et « · » soit le même qu'entre « · » et le compteur (une espace, ou le `gap` de la ligne, pas les deux).

**Test.** Dans `verif-une-capture.e2e.cjs`, le texte de `.rv-stage-title` ne contient pas deux espaces de suite, et l'écart mesuré avant « · » est égal à l'écart après, à 1 px près.

### X2-04 · Détail · Vérifier avant l'envoi (page) : une case vide pendant le calcul

![Résumé pendant le calcul des scripts](img/x2-04-case-vide.png)

**Constat.** Tant que le calcul des scripts n'est pas fini, la case du milieu reste blanche (`.xs--wait > * { visibility: hidden }`). Sur un ordinateur lent, on voit longtemps une case vide entre « 2 pages » et « 3 données personnelles », qui a l'air d'un défaut.

**Correction.** Dans la feuille de `html-review`, la case en attente montre deux barres grises de chargement (le squelette de l'app : `--fd-color-surface-sunken`, coins arrondis, pas d'animation si `prefers-reduced-motion`), à la place de son texte caché. Elle reste `aria-hidden="true"`.

**Test.** Dans `html-verification.e2e.cjs`, pendant le calcul, la case `.xs--wait` contient un élément de squelette visible. Après le calcul, il n'y en a plus.

### X2-05 · Détail · Trois écrans, trois façons de dire la même chose

**Constat.**
- Les titres diffèrent : « Vérifier les données avant l’envoi » (captures), « Vérifier avant l’envoi » (page), « Vérifier la vidéo ».
- Le bouton qui abandonne aussi : « Annuler la capture » (captures), « Supprimer la capture » (page), « Supprimer l’enregistrement » (vidéo).
- Sur la page et la vidéo, le titre de la barre du haut répète celui de la page (« Vérifier avant l’envoi » deux fois).

**Correction.**
- Titres : « Vérifier avant l’envoi » partout, avec la nature en sous-titre (captures, page, vidéo). Dans `lib/reviewStrings.ts`, `pageTitle` devient « Vérifier avant l’envoi ».
- Bouton d'abandon : « Supprimer la capture » pour les captures comme pour la page (`reviewStrings.ts` l. 63, `cancel`) ; « Supprimer l’enregistrement » reste pour la vidéo.
- Barre du haut : seulement le logo, sans répéter le titre.

Le test `francaisSeul.test.ts` l. 39 et 40 suit ces textes.

**Test.** `francaisSeul.test.ts` vérifie que les trois écrans ont le titre « Vérifier avant l’envoi » et que le bouton d'abandon des captures est « Supprimer la capture ».

## Lot X3 : barre de capture, autorisations, échecs

La barre et ses six cartes sont nettes, en version entière et réduite. Les messages d'échec disent presque tous quoi faire, avec le bon bouton (Se reconnecter, Choisir un autre espace, Aller à l’étape 1, Réessayer).

### X3-01 · Visible · « Limite d’étapes par démo atteinte » sans suite possible

![Message de limite d’étapes](img/x3-01-limite.png)

**Constat.** Quand le serveur refuse l'envoi pour la limite d'étapes sans donner de chiffres, le message dit seulement « Limite d’étapes par démo atteinte. Les étapes qui ne sont pas parties restent dans ce navigateur. ». Il n'y a pas de bouton, et « Masquer et envoyer » reste actif alors qu'un nouvel essai échouera pareil. On ne sait pas quoi faire.

**Correction.** Dans `lib/frStrings.ts` l. 146, `sendPlanSteps` devient « Limite d’étapes par démo atteinte. Retirez des étapes, puis renvoyez : celles qui ne sont pas parties restent dans ce navigateur. ». Le bouton de la ligne fait défiler jusqu'à la liste des captures, avec le texte « Retirer des étapes », comme « Aller à l’étape 1 » pour l'envoi trop lourd.

**Test.** Dans le test des échecs d'envoi (`errorText.test.ts` pour le texte, l'e2e d'envoi pour le bouton), le message propose « Retirer des étapes », et le clic amène le focus à la liste des captures.

### X3-02 · Détail · Barre en thème clair : la vignette de l'étape ne se voit pas

![Carte « Étape 1 capturée »](img/x3-02-vignette.png)

**Constat.** Sur fond clair, la vignette de l'étape capturée (`.card .th`, 72 × 45 px) n'a pas de bord. Une page à fond blanc se fond dans la carte : on ne voit que quelques traits gris.

**Correction.** Dans `lib/captureBar.ts` l. 411, ajouter à `.card .th` un contour fin qui reste visible sur une image : `outline: 1px solid rgba(16, 24, 40, .12); outline-offset: -1px;` en clair, et `rgba(255, 255, 255, .16)` en sombre (variables `--fdb-*` déjà là).

**Test.** Dans `barre-reduite.e2e.cjs` (ou le test des cartes), `getComputedStyle(.card img.th).outlineStyle` vaut `solid`.

### X3-03 · Détail · Carte « Toutes les étapes sont capturées » : « Terminer » deux fois

![Carte de réussite au-dessus de la barre](img/x3-03-terminer-double.png)

**Constat.** La carte propose « Terminer » et « Continuer ». Juste en dessous, la barre a déjà son bouton principal « Terminer ». Deux boutons font la même chose, dans deux styles.

**Correction.** La carte garde seulement « Continuer » (fermer la carte et poursuivre). Le bouton principal de la barre reste le seul « Terminer ».

**Test.** Dans le test de la capture guidée, la carte de réussite n'a qu'un bouton, « Continuer », et la page n'a qu'un bouton « Terminer ».

### X3-04 · Détail · Micro bloqué : l'explication est coupée en deux colonnes

![Page d’autorisation, micro bloqué](img/x3-04-micro-bloque.png)

**Constat.** Dans l'encadré rouge, « Pour le débloquer : … » et « La vidéo démarre dès que le micro est autorisé. » sont côte à côte. L'encadré prend `display: flex` en ligne (`.alert` commun), ce qui serre chaque phrase sur 3 lignes dans une colonne étroite.

**Correction.** Dans `entrypoints/permissions/style.css` l. 62, `.perm-alert:not([hidden]) { flex-direction: column; align-items: flex-start; gap: 4px; }`.

**Test.** Dans `permissions.e2e.cjs`, avec le micro bloqué, `#alert-how` est sous `#alert-t` (son `top` est plus grand que le bas de `#alert-t`).

## Synthèse

| Lot | Zone | Visibles | Détails |
|---|---|---|---|
| X1 | Popup | 1 | 5 |
| X2 | Vérification | 2 | 3 |
| X3 | Barre, autorisations, échecs | 1 | 3 |
| **Total** | | **4** | **11** |

- **Bloquant :** aucun.
- **Rien à signaler sur :**
  - contraste en sombre, boutons de danger compris ;
  - typographie (espaces fines) ;
  - textes coupés à 390 px ;
  - permissions : aucune nouvelle n'est demandée.

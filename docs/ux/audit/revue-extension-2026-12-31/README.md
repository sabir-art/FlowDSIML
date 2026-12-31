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

## Lots suivants

Ils sont en cours de rédaction : barre et cartes dans la page, vérification, autorisations et échecs.

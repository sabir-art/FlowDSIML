# Revue de l'interface page par page (31/12)

Demande du propriétaire, transmise par le chef : capturer chaque écran, analyser les détails et corriger ce qui n'est pas bien fait, en une seule passe.

## Méthode

- **Base :** claude/dev-mvp f595bc226. Faux Supabase (`e2e/fake-supabase.cjs`), données fictives seulement (Acme, `.example`).
- **Écrans :** liste des pages de `e2e/a11y.e2e.cjs`, soit 176 écrans de l'app, du lecteur et du Centre, avec les états vides, de chargement et d'erreur.
- **Variantes :** 1440 et 390 px, en clair et en sombre.
- **Relevés automatiques sur chaque capture :**
  - débordement horizontal ;
  - texte coupé ;
  - élément hors de l'écran ;
  - texte sous 12 px ;
  - jargon.
- **Contrôles complémentaires :**
  - parcours au clavier (Tab) sur les pages d'entrée ;
  - mesure des tailles et graisses.
- Les captures complètes restent hors du dépôt. Seuls les recadrages utiles sont ici, dans `img/`.
- **Grille :** espacements hors jetons, tailles et graisses, contraste en sombre, textes coupés à 390 px, couleurs de boutons et d'icônes, focus clavier, jargon, écarts avec la maquette (D13), `microcopy.md` et `specs/comp-01-composants.md`.
- **Gravité :**
  - **Bloquant** : empêche une tâche ou exclut une personne.
  - **Visible** : un utilisateur le remarque.
  - **Détail** : finition.

Les lots suivent l'ordre de découverte : connexion et onboarding d'abord, puis Démos, éditeur, partage, analytics, réglages, lecteur et Centre.

### Constats d'ensemble

- **Aucun débordement horizontal** à 1440 ni à 390 px sur les écrans relevés, et aucun texte coupé hors des textes réservés aux lecteurs d'écran.
- Les textes de 11 px relevés sont les titres de section en capitales, prévus par le jeton `overline`.

## Lot 1 : connexion, mot de passe, invitation, onboarding, page Extension

Les points sont présentés du plus visible au plus fin. Les captures en sombre ont été relues : aucun écart propre au sombre dans ce lot.

### L1-01 · Visible · Mot de passe oublié et Nouveau mot de passe : l'ancien formulaire

![Connexion, Mot de passe oublié, Nouveau mot de passe](img/l1-01-formulaires-auth.png)

**Constat.** Connexion et Inscription utilisent les composants de la maquette, mais pas ces deux pages. Mesures à 1440 px :

| Élément | Connexion | Mot de passe oublié et Nouveau mot de passe |
|---|---|---|
| Bouton principal | 48 px de haut, 16 px/600, sans icône | 40 px, 14 px/600, avec une icône (`Mail`, `KeyRound`) |
| Libellé | 13 px/500 | 13 px/600 |
| Libellé de l'adresse | « Adresse e‑mail professionnelle » | « E‑mail » |
| Champ d'adresse | exemple « nom@entreprise.example » | pas d'exemple |

Sur Nouveau mot de passe, sans sous-titre, le premier libellé colle au titre (8 px).

**Correction.** Reprendre le balisage de `Login.tsx` (l. 172-222) dans `ForgotPassword.tsx` et `ResetPassword.tsx` :
- `div.field` > `label` + `input.input` ;
- pour l'adresse, `label` = `t('auth.workEmail')` et `placeholder={t('auth.emailPlaceholder')}` ;
- bouton `<button className="btn btn-primary btn-lg btn-block auth-submit">`, sans icône ;
- Nouveau mot de passe : ajouter le sous-titre `auth.resetSubtitle` = « Choisissez un mot de passe que vous n’utilisez pas ailleurs. ».

**Test.** Nouveau test `auth-coherence.e2e.cjs` sur `/login`, `/signup`, `/forgot-password` et `/reset-password`, à 1440 et 390 px :
- bouton principal de 48 px de haut, en 16 px/600 ;
- libellés en 13 px/500 ;
- même libellé et même exemple pour le champ d'adresse ;
- au moins 16 px entre le titre (ou le sous-titre) et le premier libellé.

### L1-02 · Visible · Mot de passe oublié : le retour n'est pas à sa place

**Constat.** Le lien « Retour à la connexion » est centré sous un filet, en bas du formulaire (`.auth-foot`). La spec `comp-01-composants.md` (tableau des routes) prévoit un BackButton « Connexion » **en haut du formulaire**, à la place de `auth.backToLogin`.

**Correction.** Dans `ForgotPassword.tsx` :
- placer `<BackButton as={Link} to="/login" label=… ariaLabel=… />` au-dessus du titre, avec deux nouvelles clés : `auth.backLogin` = « Connexion » et `auth.backLoginAria` = « Retour à la connexion » ;
- retirer le paragraphe `.auth-foot` et la clé `auth.backToLogin` si elle ne sert plus.

**Test.** Le lien « Connexion » (nom accessible « Retour à la connexion ») est au-dessus du `h1` (`y` plus petit). Il n'y a plus de `.auth-foot` sur la page.

### L1-03 · Visible · Focus clavier des liens texte presque invisible (pages de connexion)

![Avant et après le focus sur « Créer un compte »](img/l1-03-focus-lien.png)

**Constat.** Au clavier, un lien texte focalisé (« Créer un compte », « Se connecter », « Mot de passe oublié ? », liens du pied) ne change presque pas :
- son soulignement passe de 1 à 2 px ;
- un fond `--fd-color-tint` apparaît : rgb(251, 240, 245) sur blanc, soit un contraste de 1,1:1.

Sur « Créer un compte », déjà souligné, on ne voit pas où est le focus (WCAG 2.4.7). La règle `composants.md` §Accessibilité demande un focus visible.

**Correction.** Dans `styles/maquette.css` l. 27, règle `.mk a:focus-visible:is(:not([class]), [class^='t-'], .link, .mk-link)` :
- garder le soulignement ;
- remplacer `background: var(--fd-color-tint)` par `outline: 2px solid var(--fd-color-focus); outline-offset: 2px;`.

La règle vaut pour toutes les pages `.mk`. Cela ne gêne pas : c'est le même anneau que les boutons principaux (l. 252).

**Test.** Ajouter à `a11y-clavier.e2e.cjs` : sur `/login` et `/signup`, Tab jusqu'à « Créer un compte » puis « Se connecter », et vérifier `outline-style: solid` et `outline-width ≥ 2px`, en clair et en sombre.

### L1-04 · Détail · Onboarding : « Retour » décalé et différent de la spec

![Onboarding, étape 2](img/l1-04-onboarding-retour.png)

**Constat.**
- Le bouton « Retour » (`fd-btn fd-btn--ghost`) a son texte décalé d'environ 13 px vers la droite par rapport au bord du titre et du champ. Il paraît flotter.
- La spec `comp-01` prévoit le BackButton « Étape précédente » à partir de l'étape 2, à la place de `onboarding.back`.

**Correction.** Dans `Onboarding.tsx` l. 692 :
- `<button type="button" className="fd-back" onClick={…}>` avec l'icône `ChevronLeft` (16 px) et le texte `t('onboarding.previous')` = « Étape précédente » ;
- même style que `BackButton`, qui ne prend qu'un lien, d'où un `button` avec la classe `fd-back` ;
- bord gauche aligné sur la colonne : `margin-left: calc(-1 * var(--fd-space-2))` si `fd-back` garde un padding.

**Test.** Dans `onboarding-import.e2e.cjs` (ou un nouveau `onboarding-retour.e2e.cjs`), à l'étape 2 :
- le bouton « Étape précédente » existe ;
- le bord gauche de son icône est à 2 px près du bord du `h1` ;
- il ramène à l'étape 1.

### L1-05 · Détail · Titres de connexion à 390 px : un mot seul sur la dernière ligne

![Titres à 390 px](img/l1-05-titres-390.png)

**Constat.** À 390 px, trois titres laissent un mot seul sur leur dernière ligne : « Bon retour parmi / nous », « Nouveau mot de / passe » et « Ce lien n’est pas / valide ».

**Correction.** Dans `styles/maquette-ajouts/connexion.css`, ajouter `.mk .auth-form h1 { text-wrap: balance; }`.

**Test.** Dans `auth-coherence.e2e.cjs`, `getComputedStyle(h1).textWrap` (ou `textWrapStyle`) vaut `balance` sur les quatre pages d'authentification et sur l'invitation.

### L1-06 · Détail · Lien d'invitation non valable : lien centré dans une colonne alignée à gauche

![Invitation non valable à 390 px](img/l1-06-invitation-390.png)

**Constat.** L'icône, le titre et le texte sont alignés à gauche, mais « Retour à l’accueil » est centré (`.auth-foot`, `text-align: center`).

**Correction.** Dans `styles/app/champs.css` l. 6, `.auth-foot` prend `text-align: start` et perd son filet (`border-top: 0`), comme le reste de la colonne. Après L1-02, `.auth-foot` ne sert plus qu'à l'invitation.

**Test.** Sur `/#/invite/<jeton fictif>`, le bord gauche du lien est égal à celui du `h1`.

### L1-07 · Détail · Page Extension sur téléphone : des actions d'ordinateur

![Extension installée à 390 px](img/l1-07-extension-390.png)

**Constat.** À 390 px, la page Extension montre :
- « Démarrer une capture » ;
- le raccourci « Alt + Maj + S » ;
- les conseils de capture.

Rien de tout cela ne marche sur un téléphone. L'onboarding, lui, dit déjà « Sur téléphone, importez vos captures. La capture en direct se fait sur ordinateur, avec l’extension. »

**Correction.** Sous 600 px, dans la page Extension :
- masquer la carte « Raccourci » et le bouton « Démarrer une capture » ;
- afficher la même phrase que l'onboarding : réutiliser la clé `phoneImport` de l'onboarding au lieu d'en créer une ;
- garder le bouton « Importer des images ».

**Test.** Dans `extension.e2e.cjs` à 390 px :
- pas de bouton « Démarrer une capture » ;
- la phrase « Sur téléphone… » est visible.

À 1440 px, rien ne change.

## Lots suivants

Ils sont en cours de rédaction, dans cet ordre : Démos, éditeur, partage et diffusion, analytics, réglages, lecteur et Centre.

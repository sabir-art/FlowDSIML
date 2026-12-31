# Revue de l'interface page par page (31/12)

Demande du propriétaire, transmise par le chef : capturer chaque écran, analyser les détails et corriger ce qui n'est pas bien fait, en une seule passe.

## Méthode

- **Base :** claude/dev-mvp f595bc226. Faux Supabase (`e2e/fake-supabase.cjs`), données fictives seulement (Acme, `.example`).
- **Écrans :** liste des pages de `e2e/a11y.e2e.cjs`, soit 125 écrans (111 de l'app, 14 du lecteur et du Centre), avec les états vides, de chargement et d'erreur.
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

**Correction.** `styles/maquette.css` est généré : on ne le modifie pas à la main. La correction va dans la feuille de la zone d'authentification, `styles/maquette-ajouts/connexion.css`, sous `.mk .auth`. Elle surcharge la règle générée `.mk a:focus-visible:is(:not([class]), [class^='t-'], .link, .mk-link)` :
- garder le soulignement ;
- remplacer le fond `var(--fd-color-tint)` par `background: none; outline: 2px solid var(--fd-color-focus); outline-offset: 2px;`.

C'est le même anneau que les boutons principaux.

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

## Lot 2 : Démos (liste, nouvelle démo, modèles, génération)

### L2-01 · Visible · Nouvelle démo, étape 2 à 390 px : « Ouvrir le réglage » coupé

![Nouvelle démo, étape Source, à 390 px](img/l2-01-ouvrir-reglage-390.png)

**Constat.** À 390 px, quand l'Assistance IA est coupée, la ligne « Générer avec l’IA » passe le lien « Ouvrir le réglage » sous le texte. Mais la liste `.nd-sources` est plus courte que son contenu : elle se termine à 494 px, sa dernière ligne à 523 px. Elle se tasse dans la fenêtre (élément flex qui rétrécit) et coupe le lien avec `overflow: hidden`. On ne voit que le haut des lettres.

**Correction.** Dans `pages/demos/nouvelle-demo.css`, ajouter `flex-shrink: 0;` à la règle `.nd-sources` (l. 109). Le corps de la fenêtre défile déjà.

**Test.** Dans `nouvelle-demo-rapide.e2e.cjs`, à 390 px avec l'Assistance IA coupée, le bas du lien « Ouvrir le réglage » est au-dessus du bas de `.nd-sources` (≤), et le lien se clique.

### L2-02 · Visible · « Partir d’un modèle » : `{{first_name}}` affiché tel quel

![Pied de la fenêtre Partir d’un modèle](img/l2-02-variables-modele.png)

**Constat.** Le pied de la fenêtre dit « Les textes utilisent vos variables ({{first_name}}) et votre style par défaut. ». C'est la syntaxe interne : un utilisateur ne la connaît pas. C'est le seul `{{…}}` visible sur les 125 écrans relevés.

**Correction.** Dans `locales/fr.json` l. 5617, la clé `hint` devient « Les textes utilisent vos variables, comme le prénom du visiteur, et votre style par défaut. ».

**Test.** Ajouter à `modeles.e2e.cjs` : le pied de la fenêtre ne contient ni `{{` ni `}}`.

### L2-03 · Visible · Générer une démo avec l'IA : champ du texte de l'étape écrasé

![Générer une démo, à 1440 px](img/l2-03-generer-1440.png)

**Constat.** Le texte de chaque étape est un `textarea` à `rows={2}` avec la classe `fd-input--sm`. Celle-ci impose une hauteur de 32 px et un padding vertical à 0. Le texte touche le bord haut, et une seule ligne est visible alors qu'il y en a souvent deux. Le titre de la démo, lui, fait 40 px.

**Correction.** Dans `assistant/GenerateDialog.tsx` l. 513, le `textarea` prend `className="fd-input fd-textarea"` (sans `--sm`). À défaut, dans `assistant/outils.css` :

```css
.ai-gen-step textarea {
  height: auto;
  min-height: 56px;
  padding-block: 8px;
  resize: vertical;
}
```

**Test.** Dans `a11y.e2e.cjs` « Générer une démo (aperçu) », ou un test dédié : le `textarea` de l'étape 1 fait au moins 56 px de haut, et son `padding-top` vaut au moins 6 px.

### L2-04 · Détail · Générer une démo à 390 px : mention « Généré par IA, à vérifier » écrasée

![Pied de la fenêtre à 390 px](img/l2-04-mention-390.png)

**Constat.** À 390 px, la mention tient sur 3 lignes à gauche des boutons, et son icône `Sparkles` est écrasée à 6 px de large : elle ressemble à un point.

**Correction.** Dans `assistant/outils.css` :

```css
.dialog-actions .ai-mention svg {
  flex: none;
  width: 14px;
  height: 14px;
}
@media (max-width: 599px) {
  .dialog-actions .ai-mention {
    flex-basis: 100%;
  }
}
```

Sous 600 px, la mention passe ainsi sur sa ligne, au-dessus des boutons. Toutes les fenêtres IA qui utilisent `.ai-mention` dans `.dialog-actions` en profitent.

**Test.** À 390 px, l'icône de la mention fait 14 px de large et la mention tient sur une ligne (hauteur ≤ 20 px).

### L2-05 · Détail · Liste des démos : badge décalé quand le titre tient sur deux lignes

![Deux cartes d'une même rangée](img/l2-05-cartes.png)

**Constat.** Dans une même rangée de cartes, le badge (Modifiée, Publiée) est 10 px plus bas sur une carte dont le titre fait deux lignes (y = 511 au lieu de 501). La rangée paraît désordonnée.

**Correction.** Dans `pages/demos/liste.css`, ajouter `.demo-card .demo-head h3 { min-height: 2lh; }`. Le titre réserve deux lignes, et les badges d'une rangée s'alignent. La hauteur des cartes reste la même (304 px).

**Test.** À 1440 px sur la liste fictive, les badges des trois premières cartes ont le même `top` (à 1 px près).

## Lot 3 : éditeur (à 1440 px ; à 390 px, l'éditeur affiche « L’éditeur s’utilise sur ordinateur »)

### L3-01 · Visible · Panneau Suggestions : il recouvre la barre d'outils et la barre du bas

![Éditeur normal, puis avec Suggestions](img/l3-01-suggestions.png)

**Constat.** Le panneau Suggestions (`.ai-suggest`, `position: fixed`) se place à 12 px du bord droit. Il recouvre :
- la barre d'outils de droite (`.ed-rail`, de 1392 à 1440 px) ;
- le panneau Étape ;
- la fin de la barre du bas (« Interne à l’équipe, jamais publié. Étap… »).

Les panneaux Design et Assistant, eux, gardent la barre d'outils visible. On perd le moyen de passer à un autre outil sans fermer Suggestions.

**Correction.** Dans `assistant/outils.css` l. 57, règle `.mk .ai-suggest` :
- `right: calc(48px + 12px)` (largeur de `.ed-rail` plus la marge), ou mieux une variable `--ed-rail-w` posée sur `.ed-rail` ;
- `bottom` : la hauteur de la barre du bas plus 12 px, pour ne plus la couvrir.

**Test.** Dans `suggestions.e2e.cjs` :
- le bord droit de `.ai-suggest` est à gauche de `.ed-rail` ;
- un bouton de la barre d'outils reste cliquable sans fermer le panneau.

### L3-02 · Visible · Test A/B sans visiteur : « — de complétion · 0 visiteur »

![Carte du test A/B sans visiteur](img/l3-02-ab-vide.png)

**Constat.** Tant que personne n'a vu la démo, chaque carte affiche un grand tiret, puis « de complétion · 0 visiteur ». Lue d'un trait, la carte dit « — de complétion », ce qui ne veut rien dire.

**Correction.** Dans `pages/editor/ab/AbTest.tsx` l. 221 à 225 : quand `rate === null`, afficher à la place de la valeur et de la ligne d'aide un seul texte `<span className="help">{t('editor.ab.noVisitor')}</span>`. Nouvelle clé : `editor.ab.noVisitor` = « Pas encore de visiteur ».

**Test.** Dans `ab-editor.e2e.cjs`, sur un test sans visiteur, chaque carte affiche « Pas encore de visiteur », et ni « — » ni « de complétion ».

### L3-03 · Détail · Test A/B : « Variante A » au-dessus, « Original » à droite

![Bascule du test A/B au-dessus de la capture](img/l3-03-ab-noms.png)

**Constat.** La bascule au-dessus de la capture dit « Variante A / Variante B », la carte du panneau dit « Original / Variante B », et Analytics dit aussi « Original ». La même version porte deux noms.

**Correction.** Dans `AbTest.tsx` l. 68, le libellé devient `v === 'A' ? t('editor.ab.original') : test.label_b || t('editor.ab.defaultLabel')`, comme dans les cartes (l. 220) et dans `SurveysTab.tsx` (l. 388).

**Test.** Dans `ab-editor.e2e.cjs`, la bascule A s'appelle « Original », comme la carte A.

### L3-04 · Détail · Quiz sans question : deux boutons « Ajouter une question »

![Quiz du module, sans question](img/l3-04-quiz-vide.png)

**Constat.** Sans question, la page affiche deux fois « Ajouter une question » côte à côte : le bouton secondaire de la colonne Questions et le bouton principal de l'état vide.

**Correction.** Dans `pages/editor/quiz/QuizEditorPage.tsx` l. 325, afficher le bouton de la colonne seulement s'il y a au moins une question : `{!readOnly && editor.questions.length > 0 && (…)}`. L'état vide garde son bouton principal.

**Test.** Dans `quiz-editor.e2e.cjs`, sans question, un seul bouton « Ajouter une question » ; après l'ajout, celui de la colonne apparaît.

### L3-05 · Détail · Proposition de l'Assistance IA : « Autre proposition » en lien souligné parmi des boutons

![Actions de la proposition](img/l3-05-autre-proposition.png)

**Constat.** Après « Appliquer » (principal) et « Ignorer » (secondaire), « Autre proposition » est un lien souligné (`link-button`). C'est une action, comme les deux autres : la rangée mélange deux styles.

**Correction.** Dans `assistant/AiWrite.tsx` l. 452, `className="btn btn-ghost btn-sm"`, comme le bouton de la l. 408.

**Test.** Dans `assistance-ia.e2e.cjs`, « Autre proposition » a la classe `btn-ghost` et n'est pas souligné (`text-decoration-line: none`).

## Lot 4 : lecteur, Analytics, Apprenants, Centre et partage

Le partage, la diffusion et le présentateur sont propres en clair et en sombre : seuls deux détails, en fin de lot.

### L4-01 · Visible · Lecteur à 390 px : message « image introuvable » agrandi et illisible

![Image introuvable : à 390 px, puis à 1440 px](img/l4-01-image-introuvable.png)

**Constat.** Quand une capture ne se charge pas, le lecteur affiche « Cette image n’a pas pu être chargée. » et le bouton « Réessayer ». C'est correct à 1440 px. Mais à 390 px, le zoom mobile sur la zone cible agrandit aussi ce message, parce qu'il est dans la couche zoomée (`.p-zoom`) :
- le texte déborde des deux côtés (« e image n’a pas pu être c ») ;
- le bouton fait 3 fois sa taille ;
- l'anneau du hotspot couvre le mot « Réessayer ».

**Correction.** Dans `apps/player/src/Player.tsx`, fonction `ImageStep` :
1. Sortir le bloc `.p-img-missing` (l. 2195 à 2211) de la `div.p-zoom`, en frère placé au-dessus. Il garde ainsi la taille de l'interface : position absolue, centré dans la scène.
2. Quand `broken` est vrai, ne pas zoomer. L. 2010 :

   ```ts
   const transform = !broken && scale !== 1 ? `scale(${scale})` : 'none';
   ```

3. Quand `broken` est vrai, ne pas afficher l'anneau du hotspot (la bulle reste, pour pouvoir passer à l'étape suivante).

**Test.** Ajouter à `player-robustesse.e2e.cjs`, à 390 et 1440 px :
- le texte du message tient dans la scène (son `scrollWidth` est inférieur ou égal à sa largeur) ;
- la police du message garde la taille de l'interface (15 px environ) ;
- le bouton « Réessayer » se clique sans être couvert : `elementFromPoint` en son centre renvoie le bouton.

### L4-02 · Détail · Rangées qui défilent à 390 px : rien n'indique la suite

![Onglets Analytics, onglets Apprenants, étiquettes du Centre, à 390 px](img/l4-02-rangees-390.png)

**Constat.** À 390 px, trois rangées défilent sur le côté, sans barre visible ni fondu :
- les onglets d'Analytics (`.an-tabrow`) : « Leads » est coupé et le menu « Plus » est hors de l'écran ;
- les onglets d'Apprenants (`.l13-tabs`) : « Pilotage par stru… » ;
- les étiquettes du Centre (`.ctr-tags`) : « Logiciel métier » est coupé.

Le mot coupé net ressemble à un défaut, et rien n'invite à faire glisser.

**Correction.** Une classe commune dans `packages/ui` (par exemple `.fd-scroll-x`), posée sur ces trois rangées :

```css
.fd-scroll-x {
  overflow-x: auto;
  scrollbar-width: none;
  mask-image: linear-gradient(to right, #000 calc(100% - 32px), transparent);
}
.fd-scroll-x.is-end {
  mask-image: none;
}
```

Une écoute du défilement pose `is-end` quand on est au bout : la règle `@supports (animation-timeline: scroll())` peut le faire sans JS. Il faut aussi faire défiler l'onglet actif jusqu'à l'écran, comme c'est déjà le cas dans Analytics.

**Test.** À 390 px, sur Analytics, Apprenants et le Centre :
- la rangée a un `mask-image` différent de `none` tant qu'elle n'est pas au bout ;
- après un défilement jusqu'au bout, le dernier onglet est entièrement visible.

### L4-03 · Détail · « 0 pts » : abréviation au pluriel et espace sécable

![Indicateur de complétion](img/l4-03-pts.png)

**Constat.** L'écart du taux de complétion s'affiche « 0 pts vs 30 j précédents », sur la page Démos et dans Analytics. En français, une abréviation d'unité ne prend pas de « s ». Et l'espace avant l'unité est une espace normale, alors que `microcopy.md` (NUM-01) demande une espace insécable entre un nombre et son unité.

**Correction.** Dans `apps/web/src/locales/fr.json` :
- l. 4115, `"pts": " pts"` devient `"pts": "\u00a0pt"` ;
- l. 4771, `"points": "{{sign}}{{n}} pts"` devient `"{{sign}}{{n}}\u00a0pt"`.

Le nom de la clé peut rester.

**Test.** Ajouter à `locales/typographie.test.ts` : aucune valeur ne contient « pts », et toute unité après un nombre est précédée de U+00A0 ou de U+202F.

### L4-04 · Détail · Fenêtre Partager : le titre de la démo est coupé

![En-tête de la colonne de la fenêtre Partager](img/l4-04-titre-partage.png)

**Constat.** En tête de la colonne, « Partager « Créer un rapport en 2… » » est limité à deux lignes. Le nom de la démo, la seule information utile, est coupé dès qu'il dépasse une quinzaine de caractères.

**Correction.** Dans `pages/share/SharePage.tsx` l. 327 :
- `h2#shd-title` = `t('share.title')` (« Partager ») ;
- en dessous, `<p className="shd-demo" title={demo.title}>{demo.title}</p>`, sur deux lignes au plus (le `line-clamp` de `share-dialog-fenetre.css` l. 82), puis la ligne « Publiée le… ».

Le nom accessible de la fenêtre reste `share.windowTitle`, via `aria-label`.

**Test.** Dans `partager-lien.e2e.cjs`, le `h2` vaut « Partager » et le nom complet de la démo est lisible en deux lignes (pas de `…` pour un titre de 30 caractères). La fenêtre garde le nom accessible « Partager « {titre} » ».

### L4-05 · Détail · Lien de la démo et Page de la démo : deux façons d'écrire l'adresse

![Adresses dans Lien, puis dans Page de la démo](img/l4-05-adresses.png)

**Constat.** L'onglet Lien raccourcit l'adresse au milieu (« demos.tutoclick.example/#/d/0b5c1f…0001 »). L'onglet Page de la démo l'affiche en entier avec `https://`, coupée à droite au milieu de l'identifiant.

**Correction.** Dans `pages/share/PublicPagePanel.tsx` l. 155, `value={shortUrl(url)}`, comme dans `DemoLink.tsx` l. 64. Les boutons Copier et Ouvrir gardent l'adresse complète.

**Test.** Dans `partager-publier.e2e.cjs`, le champ de la page publique contient « … » et pas `https://`, et Copier met dans le presse-papiers l'adresse complète.

## Lot 5 : réglages et pages légales

Les réglages sont réguliers à 1440 et 390 px, en clair et en sombre : en-têtes, colonnes et boutons « Annuler » et « Enregistrer » sont les mêmes partout.

### L5-01 · Visible · Équipe : une invitation expirée affichée « En attente »

![Ligne d'une invitation expirée, à 1440 px](img/l5-01-invitation-expiree.png)

**Constat.** À 1440 px, la ligne d'une invitation expirée dit « En attente · Depuis le 22 nov. », avec le badge « Expirée ». Lue d'un trait : « En attente depuis le 22 nov. ». Elle se contredit. À 390 px, la même ligne est juste (« paul@acme.example · Éditeur · depuis le 22 nov. · Expirée »).

**Correction.** Dans `pages/settings/team/InviteRow.tsx` l. 102 :
- quand `state === 'expired'`, afficher `t('members.inv.expiredTitle')` = « Invitation expirée » à la place de `members.inv.pending` ;
- les autres états gardent « En attente ».

**Test.** Dans `members.e2e.cjs`, la ligne d'une invitation expirée contient « Invitation expirée » et pas « En attente ».

### L5-02 · Détail · Profil : « Orbe sur fond clair », un mot interne

![Réglage de l'assistant dans Profil](img/l5-02-orbe.png)

**Constat.** « Orbe » est le nom interne du visuel de l'assistant. Un utilisateur ne sait pas ce que c'est avant d'avoir lu l'aide.

**Correction.** Dans `locales/fr.json` l. 359 et 360 :
- `orbLook` = « Assistant sur fond clair » ;
- `orbLookHelp` = « Apparence de l’assistant et de la voix off quand l’interface est claire. ».

Les noms des choix (Médaillon, Aura, Nacre) restent.

**Test.** Dans `orbe-profil.e2e.cjs`, le libellé du groupe est « Assistant sur fond clair ».

### L5-03 · Détail · Pages légales : retour en lien à droite, pas en BackButton

![En-tête d'une page légale, à 390 px](img/l5-03-legal-retour.png)

**Constat.** Les pages légales ont « Retour à l’accueil » en lien souligné en haut à droite, et encore en bas. La spec `comp-01` (tableau des routes, `/legal/:doc`) prévoit le BackButton « TutoClick » à gauche, après le logo compact, à la place de `legal.back`.

**Correction.** Dans `pages/auth/LegalPage.tsx` :
- l. 48 : `<BackButton as={Link} to="/" label="TutoClick" ariaLabel={t('legal.backAria')} />`, avec `legal.backAria` = « Retour à TutoClick » ;
- l. 84 : garder le lien du bas, qui sert en fin de lecture.

**Test.** Dans `mentions.e2e.cjs`, un lien « TutoClick » (nom accessible « Retour à TutoClick ») est à gauche du titre, sur les trois pages légales.

## Synthèse

| Lot | Zone | Visibles | Détails |
|---|---|---|---|
| 1 | Connexion, mot de passe, invitation, onboarding, page Extension | 3 | 4 |
| 2 | Démos | 3 | 2 |
| 3 | Éditeur | 2 | 3 |
| 4 | Lecteur, Analytics, Apprenants, Centre, partage | 1 | 4 |
| 5 | Réglages, pages légales | 1 | 2 |
| **Total** | | **10** | **15** |

- **Bloquant :** aucun. Tous les écrans s'ouvrent, aux deux largeurs et dans les deux thèmes.
- **Rien à signaler sur :**
  - débordement horizontal ;
  - textes coupés hors des cas listés ;
  - contraste en sombre ;
  - jargon, en dehors de `{{first_name}}` (L2-02) et « Orbe » (L5-02).
- **Hors de cette revue :** les écrans de l'extension, à faire ensuite avec le dev extension.

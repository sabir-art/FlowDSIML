# Recette r109 — Améliorations UI/UX, classées par gain (24/12)

C'est la demande du propriétaire : « Et surtout améliorer le UI/UX ». Les améliorations viennent par petits lots, chacun livrable et vérifiable, sans refonte générale.

Le dev copie la maquette ou la spec (règle D13). Je fais la recette de chaque lot. Le chef n'intègre que ce que j'ai validé.

**Gain** : ce que l'utilisateur gagne au quotidien.
- **Fort** : un parcours fréquent devient plus court ou plus clair.
- **Moyen** : confort ou cohérence.
- **Léger** : finition.

## Vue d'ensemble, toutes zones

| Lot | Amélioration | Zones | Gain | Couvre les constats |
| --- | --- | --- | --- | --- |
| **A** | A1 · États vides engageants : une seule forme partout | 1, 4, 5 | Fort | Z1-01, Z4-02, Z5-01, Z1-10 |
| **A** | A2 · Mes démos sur téléphone : une bande de chiffres | 1 | Fort | Z1-02 |
| **A** | A3 · Point de la cible en anneau | 2, 3 | Fort | Z2-01, Z3-04 |
| **A** | A4 · Onglets qui défilent : fondu et onglet actif visible | 1, 4, 5 | Moyen | Z1-07, Z4-04, Z5-03 |
| **A** | A5 · Retours visuels communs (chargement, succès, erreur) | toutes | Fort | Z3-02, Z5-02 |
| **A** | A6 · Créer une démo en un clic de moins | 1 | Fort | — |
| B | B1 · Éditeur HTML : éléments nommés pour un humain | 2 | Fort | Z2-02, Z2-04 |
| B | B2 · Réglages étroits : libellé au-dessus du champ | 2, 4 | Moyen | Z4-01, Z2-03 |
| B | B3 · Centre de formation : sommaire collant | 4 | Moyen | Z4-06 |
| B | B4 · Analytics : graphique lisible (axe, valeur au toucher) | 1 | Moyen | Z1-08, Z1-09 |
| C | C1 · Inscription : règles du mot de passe visibles dès le focus | 1 | Moyen | Z1-04, Z1-05 |
| C | C2 · Extension : texte selon le rôle | 1 | Moyen | Z1-03 |
| C | C3 · Finitions : rythme des espacements des Paramètres, contrastes du sombre | 5 | Léger | — |
| B | B5 · En-tête de page compact à 390 px (titre et actions sur une ligne, recherche en icône) | toutes | Moyen | — |

Le lot A est spécifié ci-dessous, avec sa planche. Les lots B et C viendront après la recette du lot A.

**Planche du lot A :** [`../propositions/r109-lot-a/planche.png`](../propositions/r109-lot-a/planche.png), source `planche.html`, avec les jetons réels.

---

## A1 · États vides engageants

**Pourquoi :** c'est le premier écran de chaque nouvel utilisateur. Aujourd'hui, l'action est loin du message, et les illustrations montrent de faux noms et de fausses clés.

**Composant unique** `EmptyState`, sur toutes les pages : Mes démos, Sandbox, Apprenants, Sections du Centre, Équipe, Clés d'accès, Téléchargements, Étiquettes, Glossaire, Médiathèque.
- **Illustration :** 260 px de large, fond `--fd-color-surface-sunken`, rayon `--fd-radius-surface`. Elle contient 2 ou 3 lignes faites d'un carré de 28 × 20 et de deux barres de 8 px, en `--fd-color-border` (gris des barres). Elle n'a **aucun texte**, et porte `aria-hidden="true"`. Les icônes propres à chaque page sont permises, en `--fd-color-text-subtle`.
- **Titre :** 16 px, graisse 600, 16 px sous l'illustration.
- **Phrase :** une seule, en `--fd-color-text-muted`, 420 px au plus.
- **Actions :** l'action principale (bouton primaire), puis une secondaire au plus. Elles sont centrées, 8 px entre elles, 16 px sous la phrase. À 390 px, elles restent sur une ligne si elles tiennent, sinon elles s'empilent en pleine largeur.
- **Bouton de l'en-tête :** il reste en place, et ouvre la même action.

| Page | Titre | Phrase | Principale | Secondaire |
| --- | --- | --- | --- | --- |
| Mes démos | Créez votre première démo | Capturez votre logiciel avec l’extension, ou importez des écrans. | Nouvelle démo | Voir un exemple |
| Sandbox | Aucun Sandbox | Capturez quelques pages en HTML avec l’extension : leurs liens sont reliés automatiquement. | Nouveau Sandbox | — |
| Apprenants | Aucune formation pour l’instant | Une formation regroupe des démos à suivre dans l’ordre. Créez-en une pour suivre la progression. | Créer une formation | — |
| Centre › Sections | Aucune formation à afficher | Créez une formation pour la proposer dans le centre. | Créer une formation | — |
| Équipe (seule) | Invitez votre équipe | Chaque personne reçoit un e-mail d’invitation, avec le rôle que vous choisissez. | Inviter | — |
| Clés d’accès | Aucune clé pour l’instant | Une clé permet à un outil de l’espace de lire vos démos, leurs statistiques ou leurs leads. | Créer une clé | — |
| Téléchargements | Aucun téléchargement pour l’instant | Chaque export en PDF, HTML, SCORM ou MP4 s’affichera ici. | — | — |
| Médiathèque | (la carte d'import seule, voir Z1-10) | — | Importer… | — |

**Recette :**
- les 10 pages, à 1440 et 390 px, en clair et en sombre ;
- aucun texte lisible dans les illustrations, `aria-hidden` présent ;
- l'action de l'état vide ouvre la même fenêtre que le bouton de l'en-tête.

## A2 · Mes démos sur téléphone

Sous 768 px, les 4 tuiles deviennent une **bande de 64 px** :
- grille de 4 colonnes égales, fond `--fd-color-surface`, filet `--fd-color-border`, rayon `--fd-radius-surface` ;
- un filet vertical de 1 px entre les valeurs ;
- valeur en 18 px, graisse 700 ;
- libellé court en 12 px `--fd-color-text-subtle` : Vues, Visiteurs, Complétion, Leads ;
- pas de variations.

La bande entière est un lien vers Analytics, avec `aria-label="Statistiques des 30 derniers jours : 267 vues, 174 visiteurs, 64 % de complétion, 7 leads. Ouvrir Analytics"`. Au-dessus de 768 px, rien ne change.

**Recette :**
- à 390 px, la bande est **au-dessus** des cartes, et la première carte commence avant **360 px** du haut. Avec l'en-tête réel sur deux lignes, on mesure 349 px. Le titre de la première carte est visible sans défiler. Le critère de 300 px venait d'un en-tête d'une seule ligne, qui n'existe pas ; il est corrigé le 24/12 ;
- la bande mesure 64 px ;
- un toucher ouvre Analytics.

## A3 · Point de la cible en anneau

Le rendu est commun à l'éditeur, à l'aperçu et au lecteur (`packages/orb` ou son équivalent) :
- **Taille :** 16 px, trait de 2 px en `--fd-color-primary` (couleur de la marque de l'espace dans le lecteur), centre **transparent**.
- **Halo :** `box-shadow: 0 0 0 6px` de la même couleur, à 22 %.
- **Pulsation :** elle reste telle qu'aujourd'hui (même durée, mêmes jetons). Avec `prefers-reduced-motion`, l'anneau et le halo restent fixes.
- **Position :** inchangée, au point du clic.

**Recette :**
- le libellé sous le point se lit en entier, sur un bouton foncé et sur un bouton clair ;
- même rendu dans l'éditeur et dans le lecteur ;
- en clair et en sombre.

## A4 · Onglets qui défilent

Pour toute barre d'onglets qui défile, à toute largeur (Analytics, Apprenants, Console, Partager si besoin) :
- **Fondu :** un fondu de 24 px au bord droit, de transparent à la couleur du fond de la barre, tant qu'il reste des onglets cachés à droite. Même chose à gauche si l'on a défilé. Le fondu ne capte pas les clics.
- **Onglet actif :** à l'ouverture et à chaque changement, il est ramené dans la vue avec `scrollIntoView({ block: 'nearest', inline: 'nearest' })`, sans animation si le mouvement est réduit.

**Recette :**
- Analytics, Apprenants et Console à 390 px : le fondu est présent, et l'onglet « Leads » choisi est visible en entier.

## A5 · Retours visuels communs

Une seule règle pour toute l'app :

| Situation | Retour |
| --- | --- |
| Chargement de moins de 300 ms | Rien. |
| Chargement plus long, dans une zone | Squelette de la forme finale (barres `--fd-color-border`), pas de roue au centre d'une page vide. |
| Action sur un bouton (Enregistrer, Publier, Inviter…) | Le bouton passe en état occupé : roue `loader-circle` de 16 px à gauche, libellé « …en cours » (« Enregistrement… »), `aria-busy`, désactivé. Sa largeur ne bouge pas. |
| Succès d'une action qui ne change pas d'écran | Toast de succès, 4 s, avec « Annuler » si l'action se défait. |
| Copie (lien, code, clé) | La coche remplace l'icône de copie pendant 2 s, avec « Copié » à côté. Une seule annonce `aria-live`. Pas de toast. |
| Erreur d'un champ | Sous le champ, en mots, avec `aria-invalid`. Le focus va au premier champ en erreur. |
| Erreur d'une action | Toast d'avertissement qui reste jusqu'à fermeture, avec « Réessayer » quand c'est possible. |
| Formulaires de réglages | « Annuler » et « Enregistrer » ne s'activent qu'au premier changement (règle de Sécurité, Z5-02). |

**Recette :**
- Général, Profil, Sécurité : boutons inactifs tant que rien ne change ;
- Partager › Lien : une seule confirmation de copie ;
- Enregistrer dans Général : état occupé puis toast de succès.

## A6 · Créer une démo en un clic de moins

Dans la fenêtre « Nouvelle démo », étape 1 sur 2 (type de contenu) :
- **Double clic** sur une carte de type, ou **Entrée** sur la carte qui a le focus : le type est choisi et l'on passe à l'étape 2, sans passer par « Continuer ». « Continuer » reste là.
- **Dernier type utilisé :** il est présélectionné à la prochaine ouverture, et mémorisé par personne dans le navigateur (repli : « Démo par captures »).
- **Clavier :** les flèches haut et bas passent d'une carte à l'autre (`role="radiogroup"`, déjà en place à vérifier).

**Recette :**
- créer une démo vidéo deux fois de suite : à la seconde ouverture, « Démo vidéo » est déjà choisie ;
- Entrée mène à l'étape 2 ;
- un double clic sur « Démo HTML » mène à l'étape 2.

---

## Choix faits seule

- **A1 :** un seul composant d'état vide, pour la cohérence entre les zones. Les textes de chaque page sont fixés ici.
- **A5 :** pas de toast pour une copie. Le retour en place suffit, et un toast masquerait la barre d'actions.
- **A6 :** on mémorise le dernier type, pas un « type préféré » à régler. C'est sans réglage de plus.

---

# Lot B (spécifié le 24/12, après la recette du lot A)

**Planche :** [`../propositions/r109-lot-b/planche.png`](../propositions/r109-lot-b/planche.png), source `planche.html`.

## B1 · Éditeur HTML : éléments nommés pour un humain (Z2-02, Z2-04)

Une seule fonction `nomElement(el)` sert au fil d'éléments, à la pastille de la barre flottante, au titre de l'inspecteur (« Élément · … ») et aux alertes de « Modifications de l’étape ».

- **Type en français, selon la balise ou le rôle :**

  | Balise ou rôle | Type affiché |
  | --- | --- |
  | `a` | Lien |
  | `button`, `[role=button]` | Bouton |
  | `input`, `textarea`, `select` | Champ |
  | `img`, `svg` | Image |
  | `h1` à `h6` | Titre |
  | `table` | Tableau |
  | `tr` | Ligne |
  | `td`, `th` | Cellule |
  | `li` | Élément de liste |
  | `nav` | Menu |
  | `main` | Zone principale |
  | `header` | En-tête |
  | `footer` | Pied de page |
  | `form` | Formulaire |
  | `section`, `div`, `article` | Bloc |
  | texte seul (`span`, `b`, `p`…) | Texte |

- **Nom :** le type, suivi du texte entre guillemets (« Texte « 312 » », « Lien « Exporter » »). Le texte est le texte visible, sinon `aria-label`, `alt` ou le texte indicatif du champ. Il est coupé à 24 caractères avec « … ». Sans texte, le type seul.
- **Fil d'éléments :** `body` devient « Page ». Les niveaux sans texte ni rôle utile sont sautés, et l'on garde 4 niveaux au plus, le dernier en gras.
- **Alerte d'élément disparu :** « Élément introuvable : lien « Exporter » ».
- **Sélecteur technique :** il reste en `title` sur la pastille et sur le dernier niveau du fil.
- **Variables (Z2-04) :** le champ Texte de l'inspecteur HTML prend le même contrôle que la bulle : « + Variable » et la pastille de variable. On retire l'aide avec `{{company}}`.

**Recette :** html-editor, en clair et en sombre. Aucun sélecteur visible hors info-bulle, et une alerte en mots.

## B2 · Réglages étroits : libellé au-dessus du champ (Z4-01, Z2-03)

Dans la colonne des réglages de l'éditeur (largeur ≤ 360 px), **toute** ligne « libellé à gauche, champ à droite » dont le champ ferait moins de 160 px passe en **libellé au-dessus, champ en pleine largeur**. Règle CSS sur le conteneur : `@container (max-width: 360px)`.

- **Capture « Avant / Maintenant » :** vignette de 72 × 45, nom du fichier à côté, « Changer » sur la ligne suivante. L'alerte prend toute la largeur.
- **Libellés :** deux champs côte à côte (2 colonnes égales), chacun avec son libellé au-dessus.
- **Notes sous les captures :** zone de texte de 2 lignes, qui grandit jusqu'à 4.
- **Z2-03 :** on retire l'aperçu de la bulle, en double dans la colonne des étapes par captures.

**Recette :** formation-editor, Avant / Après. Aucun champ de moins de 120 px, aucune superposition, en clair et en sombre.

## B3 · Centre de formation : sommaire collant (Z4-06)

- **Où :** dans la colonne de l'aperçu, sous l'aperçu, à partir de 1280 px. Collant à 72 px du haut.
- **Contenu :** titre « Sur cette page » en 12 px `text-subtle`, puis les 7 sections (Type de centre, Adresse, Identité, Style prédéfini, Sections, Pied de page, Accès à la page).
- **Liens :** chacun fait défiler jusqu'à sa carte et pose le focus sur son titre (`tabindex=-1`).
- **Section visible :** marquée avec `aria-current="true"`, fond `surface-sunken`, filet de 2 px `primary` à gauche, texte en 600.
- **Sous 1280 px :** pas de sommaire.

**Recette :** center, à 1440 px. Un clic sur « Accès à la page » l'amène en vue, et la marque suit le défilement.

## B4 · Analytics : courbe lisible (Z1-08, Z1-09)

- **Axe vertical :** deux repères, 0 et le maximum arrondi à la dizaine, en 12 px `text-subtle`. Un filet pointillé `border` sur le maximum.
- **Valeur du jour :** au survol, ou au toucher sous 768 px, une bulle « 12 déc. · 26 vues », avec un point sur la courbe. Au clavier, flèches gauche et droite quand le graphique a le focus. Annonce en `aria-live="polite"`.
- **Tuile Leads :** « +1 vs 30 j préc. » à toutes les largeurs.

**Recette :** l48d-analytics, à 1440 et 390 px. Les repères sont visibles, et la bulle s'affiche au toucher.

## B5 · En-tête de page compact à 390 px

Sous 768 px, l'en-tête de page (PageHeader) tient sur **une ligne de 56 px** :
- **Contenu :** titre (18 px, coupé avec « … »), recherche en bouton icône de 44 px, action principale (bouton de 44 px de haut).
- **Recherche :** au toucher, le champ s'ouvre sur toute la largeur, avec « ← » à gauche (retour) et le focus dans le champ. Échap ou « ← » le referme et rend le focus au bouton.
- **Actions secondaires :** « Prise en main » et les boutons d'en-tête au-delà du premier passent dans un bouton « ⋯ » de 44 px, placé dans la **barre mobile de l'app** (celle du menu, du logo et de la cloche), juste avant l'aide. Il n'apparaît que si la page a des actions secondaires. Son nom accessible est « Actions de la page ». « Prise en main 2/6 » y garde son nom accessible. La ligne du PageHeader ne garde que le titre, la recherche et l'action principale (décision du 24/12).
- **Sous-titre :** il passe sous l'en-tête, en 14 px `text-muted`, hors de la barre de 56 px.
- **Règle du 07/12 :** les deux lignes sous 600 px de barre sont remplacées par B5 partout sous 768 px d'écran.
- **Pages concernées :** toutes celles qui utilisent PageHeader. On vérifie d'abord Mes démos, Sandbox, Apprenants, Équipe, Clés d'accès et Analytics.

**Recette :** pageheader-390. 56 px sur ces 6 pages, l'action principale visible, la recherche qui s'ouvre et se ferme au clavier. Et la première carte de Mes démos avant 300 px : le critère d'A2 redevient tenable.

## Choix faits seule (lot B)

- **B1 :** le type et le texte, plutôt qu'un nom libre. C'est prévisible, et cela reste lisible pour le support.
- **B2 :** une règle de conteneur, et non une retouche page par page, pour couvrir toutes les sections étroites.
- **B5 :** le seul lot qui touche toutes les pages. Il vient en dernier dans le lot B, et l'on peut le livrer seul.

---

# Lot C (spécifié le 24/12)

Ce sont des textes et des finitions : pas de nouvelle planche. Chaque point est décrit au pixel près.

## C1 · Inscription : règles du mot de passe visibles dès le focus (Z1-04, Z1-05)

- **Liste des règles :** les 5 règles (8 caractères, une minuscule, une majuscule, un chiffre, un caractère spécial) s'affichent sous le champ **dès qu'il prend le focus**, pas seulement après « Créer mon compte ».
  - Elles se cochent au fil de la saisie : icône `circle-check` en `--fd-color-success`, ou `circle` en `--fd-color-text-subtle` tant que la règle n'est pas tenue.
  - À la soumission, les règles non tenues passent en `circle-x` et en `--fd-color-danger`.
  - La liste est liée au champ par `aria-describedby`. Une seule annonce `aria-live="polite"` à la soumission : « Le mot de passe ne respecte pas 2 règles. »
- **La phrase rouge** « Utilisez au moins 8 caractères. Ajoutez… » est **retirée**, car la liste suffit.
- **La barre de force** (Faible, Moyen, Fort) reste, au-dessus de la liste.
- **Connexion :** le champ e-mail prend l'exemple « nom@entreprise.example », comme à l'inscription.

**Recette :** boutons-auth, champs-focus. Au focus, les 5 règles sont visibles ; à la saisie, elles se cochent ; à la soumission, il n'y a pas de phrase en double.

## C2 · Extension : texte selon le rôle (Z1-03)

Ce point s'applique quand l'adresse d'installation (`VITE_EXTENSION_URL`) est vide :

| Rôle | Texte | Action |
| --- | --- | --- |
| Membre (éditeur, lecteur) | « Votre administrateur vous donnera le lien d’installation. » (inchangé) | — |
| Propriétaire, administrateur | « Le lien d’installation n’est pas encore disponible pour votre espace. Écrivez-nous pour le recevoir. » | « Écrire au support », si le lien du support existe (règle r113). Sinon, aucun bouton. |

Avec une adresse : le bouton « Installer l’extension » est là pour tous les rôles, et rien ne change.

**Recette :** page Extension en propriétaire et en éditeur, avec et sans lien du support.

## C3 · Finitions

- **Annuler et Enregistrer** (Z5-02) : c'est déjà fait avec A5.
- **Prise en main** (Z1-06) : la carte « Capturer une première démo » dit « Capturez votre logiciel avec l’extension, ou importez des écrans. », la même phrase que l'état vide.
- **Médiathèque** (Z1-10) : c'est déjà fait avec A1.
- **Exporter CSV** (Z4-03) : il est désactivé à 0 apprenant, avec l'info-bulle « Aucun apprenant à exporter ».
- **Règle RGAA** (Z4-05) : la même aide pour les deux types de centre, « « Non évaluée » s’affiche « Accessibilité : non conforme » au public, comme le demande le RGAA. »
- **Partager** (Z3-03) : le titre de la fenêtre tient sur deux lignes au plus avant d'être coupé.
- **Diffuser** (Z3-01) : la fenêtre lit le même état que l'en-tête ; « Publier » remplace « Republier » si la démo n'a jamais été publiée.
- **Thème sombre** (passage global) : aucune bordure de champ sous `--fd-color-border-field`, et aucun texte secondaire sous `--fd-color-text-muted` sur `surface`. Le contrôle axe en sombre doit rester sans violation sérieuse.

**Recette :** un test par point, plus le parcours complet du second passage r109.

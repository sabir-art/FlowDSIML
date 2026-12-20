# Recette r119 (fusion Page publique → Centre › Catalogue), r124 et reprises — 19/12

Commits de `claude/dev-mvp` :
- f4b46fa3..817d3218 : r124 (a04d8ff9), ligne de support masquée sans lien (ee9a66d5), banc r117 (a94aab08). CI verte.
- r119 : 37eb4ace (base) + 69238baf (app). CI en cours au moment de la recette.

## Verdict

- **r124 : OK.** « Jusqu’à 3 démos de l’espace qui ont aussi une page de démo, sous le lecteur. »
- **Reprises r113 et r117 : OK.** l48f-integrations 47 ok ; partager 106 ok.
- **r119 : OK avec réserves**, soit 1 P2 et 4 P3, ci-dessous.

Tests rejoués sur 69238baf (faux Supabase, sans VITE_PLAYER_URL) :
- catalogue : 24 ok à chacune des 4 combinaisons (clair, sombre, 1440, 390) ;
- partager 106 ok ;
- l48f-integrations 47 ok ;
- navigation 252 ok.

## r119, les trois cas de la spec

Ils sont couverts par le pgTAP `r119_catalogue.test.sql`, et par l'e2e pour l'interface.

| Cas | Attendu | Constaté |
| --- | --- | --- |
| A. Page active, pas de centre de formation publié | Le Centre passe au Catalogue, publié, chaque champ repris, même page à la même adresse | Conforme : titre, accroche, démos et ordre, contact, logo, « Créé avec TutoClick » masqué. `/c/<espace>` montre les mêmes démos dans le même ordre. |
| B. Page active et centre de formation publié | Le centre de formation reste en ligne ; réglages copiés dans le Catalogue non publié ; encart « Compris » une fois | Conforme : centre inchangé, l'adresse affiche toujours la formation. Encart lu par axe sans erreur, « Compris » le ferme pour de bon, seuls les administrateurs peuvent le fermer. |
| C. Page jamais activée | Rien ne change | Conforme, pas d'encart. Une migration rejouée ne change plus rien. |

Autres points :
- L'ancienne adresse `#/settings/brand/page` ouvre le Centre avec « Démos affichées » en vue.
- L'entrée « Page publique » a disparu de Paramètres.
- Dans le menu ⋯, « Afficher dans le catalogue » n'est rendu qu'avec le Catalogue à « Démos choisies ». Pour une démo en accès restreint, l'entrée est désactivée et donne sa raison.
- Un dossier restreint ne sort jamais, même avec « Toutes les démos publiées ».

![Centre › Catalogue, 1440 clair](r119-catalogue-1440.png)
![Centre › Catalogue, 390 sombre](cat390-sombre-grid.png)
![Page publique /c/acme, 390 clair et 1440 sombre](lecteur-grid.png)

Le logo vide dans l'en-tête de la page publique vient du banc : le faux stockage ne sert pas l'image, et le test vérifie bien l'adresse du logo.

## Réserves

### P2 — Carte Identité à 390 px : le bloc Logo déborde

Le texte d'aide est écrasé dans une colonne d'environ 80 px. Le bouton « Choisir dans la médiathèque » sort de la carte et il est coupé (`cat390-sombre-grid.png`, 2ᵉ colonne).
- **Demande :** sous 480 px, empiler les trois éléments (vignette, texte, bouton) et mettre le bouton en pleine largeur.
- **Même carte :** le message « Texte blanc : contraste 7,4:1, conforme » s'enroule sur 3 lignes à côté du champ couleur. Il doit passer sous le champ.

### P3 — « page publique » reste dans 7 textes visibles

Après r119, ce mot ne désigne plus rien de précis. Remplacements :

| Clé | Aujourd'hui | Demain |
| --- | --- | --- |
| `share.pp.help` | « Une page à l'image de la page publique… » | « Une page à l'image de la page de la démo… » |
| `share.pp.off` | « La page publique de la démo est désactivée. » | « La page de la démo est désactivée. » |
| `center.styleHelp` | « Le style s'applique à toute la page publique. » | « Le style s'applique à toute la page du centre. » |
| `center.sections.help` | « …ne s’affiche pas sur la page publique. » | « …ne s’affiche pas sur la page du centre. » |
| `center.guide.intro` | « …est la page publique où vos apprenants… » | « …est la page où vos apprenants… » |
| `onb.h.distribute` | « Lien personnalisé, intégration, page publique ou paquet SCORM » | « Lien personnalisé, intégration, page de la démo ou paquet SCORM » |
| `rules.publishHelp` | « …l’intranet, la page publique et les exports. » | « …l’intranet, la page de la démo et les exports. » |

Deux textes restent tels quels : `catalog.notice` et `catalog.logoMedia`. Ils parlent de l'**ancienne** page publique, c'est voulu. `brand.pageHead` n'est plus utilisé, il faut le supprimer.

### P3 — r120 pas encore livré

On lit toujours « Titre du héros », « Sous-titre du héros » et « Bouton « Nous contacter » » suivi d'un « Libellé » collé. Il faut appliquer r120 tel que spécifié :
- « Titre de la page » ;
- « Phrase d’accroche » (160 car.) ;
- un groupe « Bouton de contact », avec « Texte du bouton » et « Lien ».

Avec r120, la carte Identité garde « Titre » pour le nom du centre. Il lui faut une aide : « Nom affiché dans l’onglet du navigateur et dans l’en-tête. »

### P3 — L'aperçu du Catalogue ne ressemble pas à la page

L'aperçu ne montre que « Centre Acme » et une barre vide. La page publique montre « Les démos d’Acme », l'accroche, la recherche et les cartes.
- **Demande :** en type Catalogue, l'aperçu montre le titre de la page, l'accroche et les 3 premières démos affichées, en vignettes simples.

### P3 — Pied de la page publique

Le lecteur affiche « Accessibilité : non conforme » alors que le réglage du brouillon dit « Non évaluée ». C'est sans doute une donnée publiée différente dans le banc. Le dev doit le vérifier : le pied affiche la valeur **publiée**, et la carte la valeur du **brouillon**, ce qui est normal tant que « 8 modifications non publiées » est affiché.

## Découpage de CenterSettings.tsx (937 lignes)

Le fichier mêle déjà des cartes extraites et 4 sections écrites en place. Il faut les extraire sur le même modèle que `CenterFooterCard` et `CatalogDemosCard` : `draft`, `update`, `loaded` en entrée.
- `CenterAddressCard` (Adresse, référencement) ;
- `CenterIdentityCard` (titre, texte d'accueil, logo, couleur et son contraste). Le P2 de 390 px se corrige dedans.
- `CenterStyleCard` (style prédéfini) ;
- `CenterAccessCard` (accès à la page, mot de passe).

Il reste dans `CenterSettings` : l'état du brouillon, la publication, l'en-tête, l'aperçu et les dialogues de section. Le but est d'arriver vers 350 lignes, sans aucun changement visuel : l'instantané des styles doit rester identique.

## Suite — reprises r119, r120, r121, r123, r126 et découpage (7fdaf979, 20/12)

Verdict : **OK**. CI de 7fdaf979 : verte (13 succès, 1 ignoré).

Tests rejoués :
- catalogue : 26 ou 27 ok à chacune des 4 combinaisons ;
- center 69, centre-guide 60, demo-center 30 ;
- a11y 242, clavier-anneau 33 ;
- members 60, l45-espacements 23, partager 106.

| Demande | Verdict | Constat |
| --- | --- | --- |
| r119 P2, Logo à 390 px (9b276226) | OK | Vignette, texte, puis bouton pleine largeur. Le message de contraste est sous le champ. |
| r119 P3 (febf371c) | OK | Les 7 textes sont remplacés, et `brand.pageHead` est supprimé. L'aperçu du Catalogue montre le titre, l'accroche et les premières démos. L'aide RGAA explique que « non évaluée » s'affiche « non conforme » au public, comme le veut le RGAA. |
| r120 (cd0fd1b7) | OK | « Titre de la page », « Phrase d’accroche », groupe « Bouton de contact » avec « Texte du bouton » et « Lien ». Aide du Titre : « Nom affiché dans l’onglet du navigateur et dans l’en-tête. » |
| r121 (96f62eaf) | OK | Les cartes Type de centre, Style prédéfini et Accès suivent T5 : contour de 2 px, fond surface, coche gardée. Pas d'autre carte à reprendre. |
| r123 (96928154, 3c8d5366) | OK | « Vérification de l’adresse… » en texte atténué avec une roue (e2e center). |
| r126 (c8b9bf9d) | OK | Si le centre est publié sans formation, l'étape 3 est en ton attention : « En ligne, mais vide : créez une formation. » |
| Découpage (9cf30674) | OK | 4 cartes extraites. Aucun écart visuel à l'œil, l'instantané des styles reste identique. |

![Catalogue à 390 px, sombre](suite-catalogue-390-sombre.png)
![r126 à 390 px, sombre](suite-r126-390-sombre.png)

### Décision — adresse coupée dans l'en-tête du Centre à 390 px

Le dev l'a signalé : « …/c/mission-locale-exemple 1 modific… ». Sous 480 px :
- L'adresse passe sur sa propre ligne, sans le domaine : « /c/mission-locale-exemple ». Elle reste un lien vers la page entière, et son `title` donne l'adresse complète.
- « n modifications non publiées » passe sur la ligne suivante, en entier.
- Une adresse encore trop longue est coupée avec « … » à la fin. Le bouton de copie de la carte Adresse reste le moyen de l'avoir en entier.

# Recette du lot B d'améliorations r109, B1 à B4 (336127c5..9ae3b909), 24/12

B5, l'en-tête à 390 px, sera poussé à part.

Tests rejoués en clair et en sombre (Analytics aussi à 390) :

| Test | Contrôles |
| --- | --- |
| html-editor | 34 ok |
| formation-editor | 34 ok |
| bulle-apercu | 23 ok |
| centre-sommaire | 12 ok |
| l48d-analytics | 55 ok |
| editeur-donnees | 47 ok |

Tous les tests passent, mais l'œil trouve un défaut.

| Amélioration | Verdict | Constat |
| --- | --- | --- |
| B1 · Éléments nommés | **KO, 1 P2** | Le fil (« Page › Zone principale › Bloc › Texte « 312 » »), la pastille « Texte « 312 » », le titre « Élément · Texte « 312 » » et l'alerte « Élément introuvable : lien « Exporter » » sont conformes. **Mais** le champ « Texte » de l'inspecteur est écrasé : quelques pixels de large, on lit « 31 » sous l'icône des variables (`b1-champ-texte-ecrase.png`). Les tests ne le voient pas. |
| B2 · Réglages étroits | OK | Avant / Après : libellés au-dessus, deux champs côte à côte, notes en pleine largeur, alerte en pleine largeur. L'aperçu de bulle en double est retiré. |
| B3 · Sommaire | OK | Sous l'aperçu, collant, section visible marquée. **Écart validé :** pas de filet coloré à gauche, car la règle du client interdit les barres de couleur à gauche (garde `check-left-bars`). La planche avait tort. Fond doux et texte en 600 suffisent, avec 8 px entre les entrées et l'anneau au clavier. |
| B4 · Courbe | OK | Repères 0 et maximum (20), filet pointillé, « +1 vs 30 j préc. » à 1440 et à 390. |

![Lot B : éditeur HTML, Avant / Après, Centre avec le sommaire, Analytics](lot-b.png)

## P2 à corriger (B1)

**Champ « Texte » de l'inspecteur HTML.** Avec le contrôle « + Variable », le champ ne doit jamais faire moins de 160 px.
- Il suit la règle B2 : libellé « Texte » au-dessus, champ en pleine largeur.
- « + Variable » se place en haut à droite du champ, comme dans la bulle des captures.
- Il faut ajouter un contrôle e2e de largeur (≥ 160 px), puisque les tests actuels ne l'ont pas vu.

## P3

- **Fil d'éléments :** il est encore en police à chasse fixe. Il passe dans la police du texte (`--fd-font-sans`), et le dernier niveau reste en gras.
- **En-tête du Centre à 1440 px :** la phrase de raison (« Choisissez une adresse libre pour publier ») coupe le titre (« Centre de formati… ») et les modifications (« 1 modification non publi… »). La raison passe en info-bulle du bouton désactivé et sous le bouton ; elle ne prend plus de place dans la ligne. Le titre ne doit jamais être coupé à 1440 px.

## Décisions du 24/12, à la livraison de 8fd9f31c et de B5

- **B5, première carte de Mes démos à 308 px :** on garde le critère d'A2 (moins de 360 px, titre visible). Les marges ne sont pas resserrées pour tenir un chiffre. Le critère de 300 px reposait sur un en-tête mesuré à tort à 152 px ; il en fait 97, et le gain réel est de 41 px.
- **En-tête du Centre à 1440 px :** la raison écrite sous le bouton dépassait de 7 px sous le filet de la barre. À partir de 768 px, elle n'est plus écrite. Elle reste en info-bulle (enveloppe `data-tip`) et en `aria-describedby` du bouton désactivé, et le guide du Centre dit déjà l'étape à faire. Sous 768 px, la règle r112 ne change pas : la raison passe sous le titre.

## Corrections B1, B5 et raison du bouton grisé (8fd9f31c, 73d1cd5c, 8032ab6c), 24/12 : OK

Tests rejoués en clair et en sombre :
- html-editor 36 ok, avec le contrôle de largeur du champ Texte (≥ 160 px) ;
- pageheader-390 90 ok ;
- centre-sommaire 12 ok ;
- navigation 252 ok.

Le parcours de 5 écrans × 4 affichages est sans débordement.

Ce qui est conforme :
- **B1 :** le champ Texte a son libellé au-dessus et « + Variable » en haut à droite. Le fil d'éléments est dans la police du texte.
- **B5 :** une ligne de 56 px sur Mes démos, Apprenants, Centre et Clés d'accès. « Actions de la page » est dans la barre mobile. Le sous-titre est sous la barre.
- **Raison du bouton grisé :** à 1440 px, la barre du Centre a le titre entier et plus de texte sous le bouton.

![B5 à 390 px : Mes démos, Apprenants (sombre), Centre, Clés d'accès (sombre)](b5-390.png)

### P3

- **Apprenants à 390 px :** l'action gardée dans la ligne est « Exporter CSV », et « Gérer les formations » passe dans « Actions de la page ». C'est l'inverse qu'il faut. L'action gardée doit être l'action principale de la page, ici « Gérer les formations » ; « Exporter CSV » passe dans le menu. La règle de B5 : on garde le **premier bouton primaire** de l'en-tête, pas le dernier bouton.

**Le lot B est OK**, avec ce P3. Le chef peut l'intégrer une fois la CI verte.

## P3 de B5 corrigé (944d585d), 24/12 : OK

`pageheader-390` : 92 ok en clair et en sombre.
- La ligne ne garde que le premier bouton primaire.
- **Apprenants sans primaire** (pas de parcours à modules) : tout va dans « Actions de la page », dans l'ordre de l'en-tête. C'est juste : on ne promeut pas un bouton secondaire au rang d'action principale.

Le lot B est OK sans réserve.

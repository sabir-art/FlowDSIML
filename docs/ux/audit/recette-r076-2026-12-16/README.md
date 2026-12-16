# Recette r076, comportement (claude/dev-mvp d72e6f22, commit b218d1f4)

Repli silencieux du lecteur sur la copie fixe quand la page vivante n'a pas rendu l'écran capturé. La bande d'information pour l'auteur (spec `propositions/ext-038-retours/spec.md` §r076) arrive dans le commit suivant : elle n'est pas recettée ici.

| Banc | Résultat |
| --- | --- |
| Tests unitaires `liveHealth`, `liveFrame.shim` | 29 ok |
| `repli-connexion.e2e`, clair | 5 ok (A, B, D → copie fixe ; C, E → page vivante) |
| `repli-connexion.e2e`, sombre | 5 ok |

Contrôle en plus : une copie de l'e2e a relevé le texte de la page à 0,3 s, 1,2 s et 2,2 s, puis après la décision.

## Verdict : OK, avec un P2

- **OK** : la décision est juste dans les 5 cas. Une redirection qui garde l'écran reste vivante (pas de fausse alerte). Le visiteur n'est pas prévenu, comme décidé par le chef. La copie fixe est lue une seule fois.
- **P2, la page de connexion du site s'affiche 2,5 s** avant la bascule (cas A et B : « Welcome back · Sign in with Google » à 0,3, 1,2 et 2,2 s ; cas D : page blanche). Le visiteur voit la connexion d'un autre site, peut cliquer « Sign in », puis l'écran saute. Voir `r076-avant-apres-bascule.png` (à gauche 1,2 s, à droite après la bascule).

  Correction demandée : **montrer d'abord la copie fixe**, et la page vivante dès qu'elle a fait ses preuves.
  1. Au chargement, la copie fixe est affichée. La page vivante se charge dessous, invisible (`visibility: hidden`, hors de l'ordre de tabulation, `inert`).
  2. La page vivante envoie son état toutes les 300 ms, jusqu'à 2,5 s.
  3. Dès qu'elle montre au moins la moitié des mots de la copie fixe, elle prend sa place. Les deux sont identiques à l'œil, donc rien ne saute. Dans les cas C et E, c'est le cas dès 0,3 s.
  4. Si elle ne passe pas à 2,5 s, on garde la copie fixe et on retire la page vivante.

  Le visiteur ne voit jamais la page de connexion ni une page blanche, et une page saine devient interactive en moins d'une demi-seconde. Avec mouvement réduit, rien ne change : la bascule n'a pas d'animation.
- **P3** : la scène perd environ 9 px de hauteur à la bascule (la copie fixe est mesurée autrement que la page vivante). Elle doit garder la hauteur de l'écran capturé.
- **P3, à voir avec la bande** : après la bascule, l'aperçu de l'auteur ajoute la carte « Aucune zone cliquable sur cette page », car la copie fixe n'a pas de lien. Quand la bande r076 arrivera, elle passe en premier. La carte reste, puisque c'est vrai, mais son texte ne doit pas contredire la bande. Je recetterai les deux ensemble.

---

# Re-recette sur claude/dev-mvp 6601b940 : bande r076, r084, r080

## r076 bande dans l'éditeur (04602bcc, 6601b940) : OK

- `repli-connexion.e2e` : 16 ok en clair, 16 ok en sombre. La bande s'affiche pour A, B et D, jamais pour C et E ; elle est en `role=status`, sans violation axe.
- Les textes de la bande et de « Pourquoi ? » sont ceux de la spec, mot pour mot, avec une espace fine avant « ? ».
- **Place** : la bande est au-dessus du cadre du navigateur, sous la barre « Étape HTML », à la même largeur ; fond info doux et icône `circle-alert`. Sur une étape HTML, c'est cette barre qui tient lieu de « Aperçu avec » : c'est conforme.
- Captures : `bande-pourquoi-clair.png`, `bande-sombre.png`, `cas-c-sans-bande-clair.png`.
- **Carte « Aucune zone cliquable sur cette page »** (`apercu-carte-zone-clair.png`) : OK, elle ne contredit pas la bande. La copie fixe n'a ni lien ni script, donc « les visiteurs ne peuvent pas aller plus loin » est vrai, et « Ajouter une zone » est la bonne réponse. La bande vit dans l'éditeur, la carte dans l'aperçu : elles ne se recouvrent pas. Mon P3 précédent est levé.
- Le P2 précédent (page de connexion visible 2,5 s dans le lecteur, montrer d'abord la copie fixe) reste ouvert ; le chef l'a redemandé au dev, à faire avant r093.

## r084 « Démo HTML » (1a9ae068) : OK

- App : la pastille de type (`ctype.tone.html`) et les entrées de création disent « Démo HTML ».
- Extension : `tHtml` dit « Démo HTML », et l'extension passe en version 0.3.9.
- « Démo guidée · n étapes » reste sur les cartes du Centre, qui couvrent aussi les démos par captures : accepté par le chef, et cohérent.

## r080 textes de l'étape de saisie (f07477c3) : OK

- La table de la recette est appliquée : champ nommé, « dans la recherche », « dans ce champ », la valeur cachée dite par son genre (mot de passe, adresse e-mail, numéro de téléphone, nom, adresse, date de naissance), sinon « Saisissez du texte », sans point final.
- Tests unitaires de l'extension : 11 ok.

---

# Recette prioritaire sur claude/dev-mvp c9cd7a7c : r093 et r076 P2/P3

## r093 Centre de formation (8bd5e7e0) : OK

- `center.e2e` : 68 ok en clair et 68 ok en sombre. Le faux Supabase refuse maintenant `select=*` sur les tables à droits par colonne, comme Postgres : la panne ne peut plus passer inaperçue.
- La page Centre de l'app se charge, en clair et en sombre (`r093-centre-app-{clair,sombre}.png`) : pas de message d'erreur, aucune erreur JS, guide en 3 étapes, Type de centre, Adresse, aperçu. Le Centre public (`r093-centre-public-clair.png`) montre ses formations et « Ma formation en cours ».
- L'e2e du Centre ne passe pas le thème au lecteur public : la vue publique n'a été vue qu'en clair. Ce n'est pas un défaut de l'app.

## r076 P2 et P3 (c9cd7a7c) : OK, les deux points sont levés

- `repli-connexion.e2e` : 28 ok en clair et 28 ok en sombre. Les relevés à 0,3, 1,2 et 2,2 s sont maintenant dans l'e2e.
- **P2 levé** :
  - A, B, D : la copie fixe s'affiche dès le début (« Orbit Clés API… » aux trois relevés) ; jamais la page de connexion ni une page blanche.
  - C, E : la page vivante prend la place en moins de 1,2 s (« Bonjour Alex » dès 0,3 s), et le cadre d'essai disparaît.
  - Le cadre d'essai est `aria-hidden`, `tabIndex=-1` et `inert` : invisible au clavier et aux lecteurs d'écran.
- **P3 levé** : la scène garde 545 px aux 4 relevés, dans les 5 cas.

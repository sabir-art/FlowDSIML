# Popup de l'extension : zoom de Chrome à 125 % et 150 % — spec UX (26/12)

**Constat du dev extension.** Simulation des 29 états, en clair et en sombre.
- Chrome limite le popup à 600 px de haut réels. Il reste donc 480 px de haut à 125 % et 400 px à 150 %.
- Le popup est construit pour 600 px. Au-delà, c'est tout le popup qui défile : l'en-tête sort par le haut, ou le bouton « Démarrer… » est sous la fenêtre.
- 17 états sur 29 sont touchés à 125 %, 21 sur 29 à 150 %.
- En sombre à 100 % : rien à signaler. La barre de capture : rien à signaler.

## 1. Le popup tient dans la hauteur disponible

- Même maquette, aucun changement visible à 100 %.
- Le popup prend la hauteur réelle de la fenêtre (`100dvh`), et non plus 600 px fixes.
- L'en-tête (retour, titre) et le pied (bouton principal, destination) restent toujours visibles. **Seul le milieu défile.**
- Un seul défilement par écran. Dans la vue d'un mode, la liste des réglages ne défile plus à part : elle fait partie du milieu.
- **Repère de défilement.** Quand le milieu a du contenu caché en bas, une ombre douce apparaît au bas du milieu, au-dessus du pied. Elle disparaît en fin de liste. C'est le même motif que les autres listes de l'app.
- **Focus.** Un élément qui reçoit le focus au clavier dans le milieu doit défiler pour se montrer en entier, sans passer sous l'en-tête ou le pied (`scroll-padding` égal à leur hauteur).
- **Repli.** Sous 360 px de haut, en-tête et pied ne laisseraient presque plus de place au milieu. On revient alors au défilement de tout le popup. Ce cas ne se produit pas aux zooms courants.

## 2. Accueil à 400 px de haut

On voit deux à trois modes sur quatre avant de défiler : c'est acceptable, avec le repère de défilement du §1. Pas de variante compacte : réduire les descriptions des modes ferait perdre ce qui aide à choisir.

## 3. Cibles de moins de 24 px

On les corrige. C'est la règle WCAG 2.2 (2.5.8, taille minimale de cible).
- Les liens et boutons-liens isolés font au moins 24 px de haut : « Mot de passe oublié ? », « Créer un compte », « Changer la destination », « Changer », « Réessayer », la ligne d'espace.
- On ajoute une marge intérieure verticale, sans changer la taille du texte ni l'alignement visible.
- Un lien dans une phrase reste tel quel : il est couvert par l'exception de la règle.

## Recette attendue

- Test qui ouvre le popup à 600, 480 et 400 px de haut, en clair et en sombre, sur les 29 états. Il vérifie :
  - que l'en-tête et le pied sont entièrement dans la fenêtre ;
  - que la page elle-même ne défile pas ;
  - qu'il y a au plus un élément qui défile.
- Captures de l'accueil, de la vue Captures et de la connexion à 400 px, en clair et en sombre. Je les relis à l'œil.
- Toutes les cibles isolées mesurent au moins 24 px de haut.
- Une vérification à la main dans un vrai Chrome réglé à 150 %, notée dans `docs/tech/extension-verif.md`.

## Recette de la 0.4.24 — 9189787d8, puis 5838e1076 (27/12)

Test popup-hauteur rejoué en local : 18 contrôles. J'ai produit et relu à l'œil les 58 images à 400 px (29 états, en clair et en sombre), puis l'état du menu à 480 et 600 px.

- **Conforme.**
  - L'en-tête et le pied restent toujours entiers, sans défilement de la page. « Démarrer… » est dans le pied sur les quatre modes. « Se connecter » est visible sans défiler.
  - Accueil à 400 px : trois modes, et le quatrième passe sous l'estompage.
  - Les cibles isolées font au moins 24 px.
  - À 100 %, rien ne change, hormis l'estompage sur les écrans déjà plus longs que 600 px.
- **Corrigé en cours de recette (P2).** À 400 px, le menu ⋯ d'un compte à 12 espaces coupait « Se déconnecter ». Corrections :
  - le menu s'arrête maintenant 8 px avant le bas ;
  - la liste des espaces défile seule, avec le même estompage ;
  - les actions restent entières ;
  - un contrôle a été ajouté au test.
- **Écarts avec la lettre de la spec, validés.**
  - La hauteur est calculée d'après le zoom, et non en `100dvh`, qui empêcherait le popup de grandir. Le résultat visible est le même.
  - Une liste ouverte par-dessus le popup ne compte pas comme un second défilement, mais elle doit tenir dans la fenêtre.
  - Le repère de défilement est un estompage, et non une ombre, comme dans les autres listes de l'app.
- **Reste à faire, par le propriétaire.** Une vérification dans un vrai Chrome réglé à 150 %, à la ligne 7.26 de `docs/tech/extension-verif.md`. Ma recette porte sur une simulation de la hauteur.

Les commits suivants, jusqu'à 1a9bd49ea, ne touchent que l'assemblage des morceaux de vidéo, un banc de test et des docs. Le popup est le même, d'après le diff.

**Validé sur 1a9bd49ea :** CI verte (20 réussis, 1 ignoré). Vérifié par l’UX le 27/12 à 2 h 25 UTC. Feu vert donné.

# « Bulle à placer » — une bulle jamais posée sur un élément caché (0.4.30)

27/12/2026 · UX. Décidé par le chef pour la 0.4.30. Ce lot touche la capture et la vérification (dev extension), puis l'éditeur et la fenêtre Publier (dev principal), avec le même marqueur.

Origine : essais sur des applications à page unique (`extension-spa-0428-retours.md`, P2-2). La bulle d'un clic s'était posée sur un onglet caché sous le voile d'une fenêtre. Fermer une fenêtre crée maintenant une étape (0.4.29). Ce lot ajoute le garde-fou général.

**Principe : une bulle n'est jamais posée sur un élément que le visiteur ne voit pas. Quand la cible n'est pas visible, on garde l'étape et son texte, sans position. L'auteur place la bulle lui-même.**

## 1. À la capture (extension)

### Quand la cible est-elle « cachée » ?
On regarde au moment du clic, sur l'écran qui sera copié. La cible est cachée dans l'un de ces cas :
- **couverte :** au centre de la cible, l'élément du dessus n'est ni la cible ni l'un de ses enfants (voile, fenêtre, bandeau de cookies) ;
- **invisible :** taille nulle, `visibility: hidden`, `opacity` à 0, ou `display: none` sur un parent ;
- **hors de l'écran :** le centre de la cible est hors de la partie visible copiée.

### Ce qui est gardé
- **L'étape est gardée, avec son image ou sa page,** son titre et son texte, par exemple « Cliquez sur « EXAMPLES » ».
- **La position de la bulle n'est pas enregistrée.** L'étape porte un marqueur `anchor: "missing"` et la raison : `covered`, `hidden` ou `offscreen`. La raison sert au texte de l'éditeur et aux tests. Elle n'est pas montrée telle quelle.
- **Le reste ne change pas :** masques, données repérées, ordre des étapes.

## 2. Vérification avant l'envoi (extension)

Ce point vaut pour les trois écrans de vérification qui ont des étapes : captures d'écran, page interactive et Sandbox.

- **Ligne d'information**, sous le résumé, seulement s'il y a au moins une étape concernée :
  - au singulier : « 1 étape sans bulle placée : ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur. » ;
  - au pluriel : « {n} étapes sans bulle placée : ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur. ».
  - Icône `info`, pas de ton d'erreur. **L'envoi n'est pas bloqué.**
- **Vignette de l'étape concernée :** une pastille « Bulle à placer », avec l'icône `map-pin-off`, dans le coin en haut à gauche, comme « Masquée » dans l'éditeur. Nom accessible de la vignette : « Étape 4, bulle à placer ».
- **L'envoi** transmet le marqueur avec l'étape.

## 3. Dans l'éditeur (app)

### Liste des étapes
- **Pastille « Bulle à placer »** sur la vignette, avec l'icône `map-pin-off`, à la même place que « Masquée ». Si une étape est à la fois masquée et à placer, « Masquée » passe en premier : une étape masquée n'est pas publiée.
- **Nom accessible :** « Étape 4, Écran 4, bulle à placer ».

### Canevas
- **Ligne grise**, sous l'en-tête de l'étape (comme pour une étape masquée), avec l'icône `map-pin-off` :
  - « Bulle à placer : ce qui a été cliqué était caché à la capture. Cliquez sur l’écran à l’endroit où l’apprenant doit cliquer. »
- **L'outil de placement est déjà actif** à l'ouverture de l'étape : un clic sur l'écran pose la bulle, comme pour « Ajouter un hotspot ».
- **La bulle n'est pas montrée** tant qu'elle n'est pas placée. Son texte reste dans le panneau « Bulle », modifiable.
- **Une fois la bulle placée :**
  - la ligne et la pastille disparaissent, et le marqueur est retiré ;
  - toast : « Bulle placée. » · « Annuler » (Ctrl Z marche aussi).
- **« Ce n’est pas une étape à clic » :** un lien dans la ligne grise transforme l'étape en étape sans bulle pointée (bulle centrée, bouton « Suivant »). Le marqueur est retiré, et l'action s'annule avec Ctrl Z.

### Clavier et accessibilité
- **Au clavier**, la bulle se pose avec « Ajouter un hotspot » au centre de l'écran, puis se déplace avec les flèches, comme aujourd'hui.
- **Pas d'annonce `assertive`.** Le toast suffit.

## 4. Publier (app)

- **Ligne dans « À compléter »**, qui ne bloque pas, à la place de « aucun hotspot » pour ces étapes : « Étape 4 : bulle à placer. · Voir ». « Voir » ouvre l'étape, avec l'outil de placement actif.
- **Pour le visiteur**, si l'auteur publie quand même : la bulle est centrée, avec « Suivant ». Elle ne pointe jamais vers un endroit au hasard.
- **Étapes masquées :** elles ne comptent pas, puisqu'elles ne sont pas publiées.

## 5. Hors de ce lot
- Deviner automatiquement une autre cible visible : non. On ne place pas une bulle à la place de l'auteur.
- La vidéo : ses pauses n'ont pas de cible, elles ne sont pas concernées.

## 6. Recette attendue

**Extension :**
- un clic sur un élément sous un voile ;
- un clic sur un élément rendu invisible au moment du clic ;
- un clic hors de la partie copiée ;
- un clic normal, pour le témoin ;
- vérifier la ligne d'information, la pastille et l'envoi non bloqué, dans les trois modes à étapes.

**App :**
- pastille et nom accessible ;
- ligne grise et outil de placement actif ;
- placement à la souris et au clavier, puis toast et Annuler ;
- « Ce n’est pas une étape à clic » ;
- ligne de Publier et « Voir » ;
- lecteur publié avec la bulle centrée si rien n'est placé.

**Partout :** axe à 0, en clair et en sombre.

## 7. Précisions convenues avec le dev extension (27/12)

- **Marqueur :** `options.anchor = "missing"` et `options.anchorWhy`, accordés entre les deux devs.
- **Vérification d'une page interactive :** les pages y sont des lignes. La ligne d'information se place sous le bilan, et l'état de la ligne de la page devient « Bulle à placer » à la place de « Prête ».
- **Sandbox :** pas de bulle, donc ni ligne ni marqueur.
- **« Couverte » :** on regarde le point que la bulle désignerait, pas toute la cible. Si ce point est visible, par exemple le point du clic sur un très grand élément, la bulle n'est pas « à placer ».
- **Opacité 0 :** elle ne suffit pas pour dire « invisible ». Si un élément visible occupe le point désigné (un habillage ou un libellé posé sous un bouton transparent, cas courant d'un import de fichier), la bulle désigne ce point, et l'étape n'est pas « à placer ».
- **Cadre gardé :** une cible hors du cadre gardé (zone ou élément) est aussi « à placer ». Comme le cadre se change à la vérification, la pastille suit ce changement.

## 8. Précisions convenues avec le dev principal (27/12)

- **Pastille de la vignette :** « À placer » sur une ligne, avec `map-pin-off`. « Bulle à placer » ne tient pas dans 72 px. Le nom accessible garde « bulle à placer », et la ligne grise du canevas garde « Bulle à placer : … ».
- **« Ce n’est pas une étape à clic » :** la bulle est au centre du canevas, avec « Suivant ». Si l'auteur change d'avis, l'outil Hotspot et un clic la posent.
- **Réglage « Position » du panneau Bulle :** il reste visible, mais en `aria-disabled`, avec dessous la raison reliée par `aria-describedby` : « Sans effet tant que la bulle est au centre. ». Il redevient actif dès que la bulle est placée.
- **Page interactive :** on place la bulle avec le geste du mode Flou, un clic sur un élément, ou Tab puis Entrée.
- **Exports GIF, MP4 et PDF :** la bulle est dessinée au centre, sans cadre ni curseur.

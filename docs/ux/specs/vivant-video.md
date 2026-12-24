# Page vivante : vidéo lue par-dessus la page — spec UX

- **Date :** 24/12/2026.
- **Décision du chef :** dans une page Sandbox rejouée, une vraie vidéo YouTube reste noire, car l’isolation refuse le stockage dont son lecteur a besoin. On ne l’affaiblit pas. À la place, un encart avec « Lire la vidéo » ouvre la vidéo par-dessus la page, dans le lecteur TutoClick, hors de la page capturée.
- **Complète :** `vivant-cadres.md`. Même famille d’encart, mêmes règles de taille.

## 1. Quels cadres sont concernés

| Cadre | Rendu |
| --- | --- |
| Lecteur vidéo reconnu : YouTube, YouTube nocookie, et aussi Vimeo et Loom si l’essai réel montre qu’ils ne jouent pas dans la page | **Encart vidéo** avec « Lire la vidéo » (§2) |
| Lecteur vidéo admis mais non reconnu : identifiant illisible, forme d’adresse inconnue | **Encart vidéo sans bouton** (§3) |
| Carte : OpenStreetMap ; Google Maps si l’essai réel est bon | Affichée dans la page, comme aujourd’hui |
| Carte qui ne s’affiche pas à l’essai réel | Encart « Contenu externe non affiché dans la démo » (`vivant-cadres.md`) |
| Toute autre adresse | Encart « Contenu externe non affiché dans la démo » |

Règle : un service n’est affiché dans la page que si l’essai avec le vrai service est bon. Sinon, il prend l’encart. L’essai réel tranche pour chacun des cinq services, et le résultat est noté dans `docs/tech/vivant-scripts-et-cadres.md`.

## 2. Encart vidéo, avec bouton

L’encart est un document fixe posé dans le cadre, comme l’encart des contenus externes : sans script de la page, sans image distante (pas de miniature YouTube), et sans adresse affichée.

- **Aspect :** il rappelle une vidéo à l’arrêt, pour qu’on comprenne tout de suite.
  - Fond `#1f2937`, texte `#f9fafb` (14:1).
  - Au centre : l’icône Lucide `circle-play` de 40 px, puis le nom du service en 13 px (« Vidéo YouTube », « Vidéo Vimeo », « Vidéo Loom »), puis le bouton.
  - Couleurs écrites en dur, comme l’autre encart : les jetons de l’app ne sont pas disponibles dans la page capturée.
- **Bouton :** « Lire la vidéo », avec l’icône `play` de 16 px.
  - Hauteur 44 px, marges latérales 16 px, rayon 999 px.
  - Fond `#ffffff`, texte `#111827` (17:1), graisse 600, 14 px.
  - Focus visible : `outline: 2px solid #ffffff; outline-offset: 3px`, bien lisible sur le fond sombre.
  - Survol : fond `#e5e7eb`.
  - Nom accessible : « Lire la vidéo YouTube ».
  - Un seul élément focalisable dans l’encart.
- **Le clic** envoie au lecteur un message strict, avec l’origine vérifiée et l’identifiant du cadre. La page capturée ne reçoit rien.
- **`<title>` du document :** « Vidéo YouTube : lire par-dessus la page ».
- **Tailles,** mesurées sur le cadre :

| Taille du cadre | Contenu |
| --- | --- |
| Au moins 240 × 135 | Icône, nom du service, bouton « Lire la vidéo » |
| De 120 × 60 à 239 de large ou 134 de haut | Bouton rond de 44 px, icône `play` seule. Nom accessible et bulle d’aide : « Lire la vidéo YouTube » |
| Moins de 120 × 60 | Rien, fond transparent, comme l’autre encart |

## 3. Encart vidéo sans bouton (vidéo non reconnue)

- Même gabarit gris que « Contenu externe non affiché dans la démo » : fond `#eceef1`, texte `#4b5563`.
- Icône Lucide `video-off`, texte « Vidéo non disponible dans la démo ».
- Aucun bouton, aucun élément focalisable. `<title>` : « Vidéo non disponible dans la démo ».
- Mêmes règles de taille que l’autre encart : rien sous 120 × 60, l’icône seule sous 240 de large.

## 4. Couche de lecture, par-dessus la page

Elle s’ouvre dans le lecteur TutoClick, et aussi dans l’aperçu de l’éditeur, jamais dans la page capturée.

- **Structure :**
  - `role="dialog"`, `aria-modal="true"`, `aria-labelledby` sur le titre ;
  - fond voilé `rgba(8, 8, 8, 0.72)` sur tout le lecteur ;
  - au centre, un panneau de 960 px de large au plus et de 92 % de la largeur, au format 16:9, rayon `--fd-radius-overlay`, fond noir.
- **Barre du haut,** au-dessus de la vidéo et non dessus :
  - à gauche, le titre « Vidéo YouTube » en 14 px, graisse 600, couleur `--fd-color-text` sur `--fd-color-surface` ;
  - à droite, le bouton « Fermer » : icône `x`, 44 × 44 px, nom accessible « Fermer la vidéo ».
- **Vidéo :** le cadre du service est créé à l’ouverture, avec la lecture automatique, puisque la personne a cliqué. Il est retiré à la fermeture, ce qui arrête le son.
  - Pour YouTube, adresse `youtube-nocookie.com`.
  - Si la vidéo ne charge pas au bout de 10 s : à la place, « La vidéo n’a pas pu être chargée. » avec « Fermer ». Pas de lien vers le site.
- **Fermer :** le bouton « Fermer », la touche Échap, ou un clic sur le fond voilé.
- **Focus :**
  - à l’ouverture, le focus va sur « Fermer », pour pouvoir sortir tout de suite au clavier ;
  - Tab tourne entre « Fermer » et la vidéo ;
  - à la fermeture, le focus revient sur le bouton « Lire la vidéo » de l’encart, par un message au cadre. Si c’est impossible, il revient sur la scène du lecteur.
- **Pendant l’ouverture :** les raccourcis du lecteur (flèches, espace) sont suspendus, et le défilement de la page derrière est bloqué.
- **Mouvement :** fondu de 150 ms. Aucun fondu avec `prefers-reduced-motion: reduce`.
- **Annonce :** le titre est lu à l’ouverture. Rien n’est annoncé à la fermeture.
- **À 390 px :**
  - le panneau prend toute la largeur, sans marge ni rayon, et reste centré en hauteur ;
  - la barre du haut est collée au-dessus de la vidéo, et « Fermer » reste à 44 px ;
  - en paysage sur téléphone, le panneau prend toute la hauteur et la barre reste visible.
- **Plein écran :** celui du service est permis (`allow="fullscreen; autoplay; encrypted-media; picture-in-picture"`).

## 5. Ligne d’information de l’éditeur

La phrase « Seuls les lecteurs vidéo et les cartes le sont » devient fausse. Elle est remplacée par deux lignes, qui ne s’affichent que si leur nombre est au moins 1 :

- **Contenus externes :**
  - « 2 contenus externes de cette page ne sont pas affichés dans la démo. »
  - Au singulier : « 1 contenu externe de cette page n’est pas affiché dans la démo. »
- **Vidéos :**
  - « 2 vidéos se liront par-dessus la page, avec le bouton « Lire la vidéo ». »
  - Au singulier : « 1 vidéo se lira par-dessus la page, avec le bouton « Lire la vidéo ». »
  - Une vidéo non reconnue (§3) compte dans la première ligne, pas dans la seconde.

Les deux lignes sont neutres, avec l’icône Info, et ne donnent aucune adresse. Comme aujourd’hui, on ne compte que les encarts visibles (120 × 60 et plus).

## 6. Critères de recette (Sandbox, vrai service, 1440 et 390 px, clair et sombre)

- Une page avec une vraie vidéo YouTube montre l’encart vidéo, jamais un cadre noir.
- « Lire la vidéo » ouvre la couche, et la vidéo joue.
- Échap, « Fermer » et le fond voilé ferment la couche, coupent le son et rendent le focus au bouton.
- Le focus reste dans la couche, et les flèches ne changent pas d’étape pendant qu’elle est ouverte.
- Tailles de l’encart : 400 × 225 montre le contenu complet, 200 × 120 le bouton rond, 1 × 1 rien.
- Une adresse YouTube illisible montre « Vidéo non disponible dans la démo », sans bouton.
- À 390 px, la couche prend toute la largeur, et « Fermer » fait 44 px et reste visible.
- Contrastes ≥ 4,5:1, focus visible sur le fond sombre de l’encart.
- La ligne de l’éditeur compte séparément les contenus externes et les vidéos.
- Chaque service a son résultat d’essai réel noté.

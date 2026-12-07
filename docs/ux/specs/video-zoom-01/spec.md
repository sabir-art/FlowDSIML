# VIDEO-ZOOM-01 : vidéo (webcam, son, frise, image) et zoom du canevas

> **Statut : fait foi pour le dev** (accord du client sur le fond, message du chef du 01/12 : « ta planche fait foi, sans nouveau passage chez le client »).
> Sources : constat du client du 01/12 (« la section d'édition n'est pas très complète ») et diagnostic du dev (5 causes, relayé par le chef le 01/12).
> Planche : `planche-video-zoom.png` (éditeur à 1 280 et 1 920 px, barre de capture, frise, lecteur), captures dans `captures/`. Avant = main b163f58.
> Lecture de la planche : la vidéo d'essai de l'éditeur (mire de couleurs) a des bandes noires **dans le fichier même** ; elles ne sont donc pas corrigées sur la capture. Le §4 vaut pour les nouvelles captures. Le pourcentage affiché (« Ajuster · 65 % ») est calculé pour une capture de 1 440 px de large. À 1 920 px sur l'étape vidéo, Ajuster est limité par la hauteur (la frise reste visible) ; le gain se voit sur l'étape capture (85 %).
> Règles suivies : grille de décision AGENT-01 §0, INSPECTOR-01 v1.1 (panneau), FIELD-01, MOTION-01, NUM-01, Lucide seulement.

## 1. Bulle webcam

**Constat (dev)** : rayon fixe de 60 px, dessiné dans la vidéo de l'onglet (`offscreen/main.ts`). Sur une capture HiDPI de 2 880 px, elle s'affiche à environ 30 px. Elle est incrustée : on ne peut plus la régler après coup.

| Réglage | Valeur |
| --- | --- |
| **Forme** | Cercle, contour de 3 px blanc à 90 %, ombre `0 4px 16px rgb(0 0 0 / 0.25)` |
| **Taille** | En % du **petit côté de la vidéo** (diamètre) : **Petite 16 %**, **Moyenne 22 % (par défaut**, soit le rayon de 11 % proposé par le dev), **Grande 30 %** |
| **Taille plancher à l'écran** | 56 px de diamètre affiché, dans l'éditeur comme dans le lecteur (lecteur mobile compris) |
| **Position** | Les **4 coins** ; **bas à droite par défaut** ; marge de **3 % du petit côté** (16 px au moins) |
| **Masquer** | Possible dans l'éditeur (la piste reste, on peut la réafficher) |

Exemple : vidéo 1 920 × 1 080, taille Moyenne : diamètre 238 px, marge 32 px. Affichée à 1 280 px de large dans l'éditeur, la bulle fait 158 px (au lieu de 30).

**Où se règle-t-elle ?**
1. **Avant et pendant la capture**, dans la barre de capture vidéo : le bouton Webcam ouvre un petit menu **Position** (grille de 4 coins, icônes) et **Taille** (Petite, Moyenne, Grande). La barre montre une vignette ronde de 32 px de la webcam, pour se voir.
   Maquette : `docs/ux/maquettes/refonte/video-zoom-01/webcam-barre.html` (états A fermé, B menu ouvert, C webcam indisponible, en clair et en sombre ; PNG à côté). La vignette de 32 px **est** le bouton Webcam, suivie d'un chevron ; il se place après « Son de l’onglet », avant le filet. Le menu (264 px, rayon 16) s'ouvre au-dessus de la barre : Position en grille de 2 × 2 (flèches de coin Lucide, groupe radio), Taille en segmenté (groupe radio), effet sans bouton Valider.
2. **Dans l'éditeur**, section **Webcam** du panneau de l'étape vidéo (grammaire INSPECTOR-01) :
   - Afficher (interrupteur) ;
   - Position (segmenté de 4 icônes de coin, avec infobulle « En bas à droite »…) ;
   - Taille (segmenté Petite · Moyenne · Grande).
   Le changement se voit tout de suite sur le canevas.
   Maquette : `docs/ux/maquettes/refonte/video-zoom-01/webcam-editeur.html` (D section affichée, E webcam masquée, F frise, G frise masquée ; clair et sombre). Section après Sous-titres, avant Lecture, seulement si l'étape a une piste webcam. Masquée : Position et Taille restent visibles mais inactives, avec la note « Masquée dans la vidéo. L’enregistrement est gardé : réactivez « Afficher » pour la retrouver. »

**Conséquence technique (décision de la grille)** : pour qu'elle se règle dans l'éditeur, la webcam est **enregistrée à part** (deuxième fichier, `webcam_path`) et **composée à la lecture** dans l'éditeur et le lecteur (cercle par-dessus la vidéo, synchronisé sur `currentTime`). Elle n'est incrustée que dans les exports (MP4, GIF). Effet de bord utile : la vidéo de l'onglet n'est plus recomposée à 15 images par seconde.

## 2. Son

**Constat (dev)** : (a) le son de l'onglet n'est jamais enregistré, seul le micro l'est ; (b) l'éditeur coupe toujours le son ; (c) le lecteur ne propose « Activer le son » que si une voix existe.

| Où | Décision |
| --- | --- |
| **Capture** | Nouvelle option **« Son de l'onglet »** (icône `volume-2`), **activée par défaut**, dans la vue du mode Vidéo et dans la barre de capture. Le son de l'onglet et le micro sont mixés dans **une seule piste Son**. Si l'onglet n'a jamais émis de son, rien n'est ajouté. |
| **Éditeur** | Bouton **Son** dans la barre de l'étape vidéo, juste après « Lire » : `volume-2` « Couper le son » / `volume-x` « Activer le son » (`aria-pressed`). **Son activé par défaut** (la lecture part d'un clic, donc le navigateur l'autorise). Le choix est gardé par personne. |
| **Lecteur** | « Activer le son » s'affiche dès que la vidéo a **une piste audio** (son de l'onglet ou micro), plus seulement quand une voix existe. |
| **Débit** | Son à 64 kb/s (au lieu de 40) : le son de l'onglet n'est pas que de la voix. |

## 3. Frise (montage de l'étape vidéo)

**Constat (dev)** : la deuxième ligne, vide, est celle des sous-titres, sans étiquette ; il n'existe pas de piste son.

- **Colonne d'étiquettes** de 112 px à gauche, collée au défilement : chaque ligne dit ce qu'elle est.
- **Règle des temps en haut** (00:00, 00:03…), la tête de lecture traverse toutes les lignes.
- **Lignes**, de haut en bas :

| Ligne | Hauteur | Contenu | Vide |
| --- | --- | --- | --- |
| **Pauses** | 32 px | Les pauses-étapes : pastille numérotée et titre (comme aujourd'hui) | « Aucune pause · P pour en ajouter » |
| **Son** | 40 px | **Forme d'onde** : barres de 2 px, écart de 1 px, `--fd-color-text-subtle` ; partie jouée en `--fd-color-primary`. Son coupé dans l'éditeur : onde à 40 % d'opacité, et mention « Muet » dans la colonne d'étiquettes, sous « Son » (11 px atténué, icône `volume-x` de 12 px), jamais posée sur l'onde | « Aucun son enregistré » |
| **Sous-titres** | 28 px | Chaque sous-titre en pastille, sur sa durée ; clic = édition | « **Aucun sous-titre** · **Générer** » (Générer ouvre la transcription automatique) |
| **Webcam** | 20 px | Une barre arrondie sur la durée où la bulle est visible (`--fd-color-info-soft`, filet `--fd-color-info`, texte 11 px « Webcam · en bas à droite, moyenne ») ; masquée : barre hachurée « Webcam masquée » et « Masquée » sous l'étiquette ; un clic sélectionne la section Webcam du panneau | Ligne absente s'il n'y a pas de webcam |

- **Coupes** : une seule bande pleine sur toute la hauteur des lignes, à la même position (`color-mix(in srgb, var(--fd-color-text) 12 %, transparent)`, sans filet : le fond suffit à marquer les bords, et un filet se lirait par-dessus les textes), sous les contenus : textes et pastilles restent lisibles par-dessus. Jamais de hachures pour une coupe : elles sont réservées à l'état « masquée ».
- Les raccourcis (Flèches, C, P, Suppr, Espace) passent derrière un bouton « ? Raccourcis » (Prägnanz), au lieu de la ligne de texte sous la frise.
- Étiquettes en 12 px graisse 500 `--fd-insp-label`, avec l'icône Lucide de 14 px : `milestone` Pauses, `audio-lines` Son, `captions` Sous-titres, `webcam` Webcam.

## 4. Image : plus de petit rectangle à bandes noires

**Constat (dev)** : la capture n'impose pas de taille, Chromium ajoute des bandes ; l'éditeur force un cadre 16:9 en `contain`.

- **Capture** au viewport réel de l'onglet, **plafonnée à 1 080 px de haut** (au-delà, réduction proportionnelle), sans bande.
- **Rapport réel** de la vidéo dans l'éditeur et le lecteur : le cadre (fenêtre avec l'adresse) prend le rapport de la vidéo, jamais un 16:9 imposé.
- **Lecteur, hauteur** : hauteur de la vidéo = le plus petit de 72 % de l'écran et de la scène moins la barre de contrôle (52 px), l'écart (8 px) et « Pas de son » (24 px). Plancher : 120 px ; en dessous, la page défile. La barre prend la largeur de la vidéo (480 px au moins, centrée) ; « Pas de son » s'aligne sur le bord gauche de la vidéo. Jamais de chevauchement entre le titre, la vidéo, la barre, la mention, la navigation et le pied (e2e à 1280×900, 1440×640, 1440×380 et 1440×320).
- **Règle des temps** : une graduation par seconde sous 10 s, aux quarts au-delà ; jamais deux libellés identiques.
- **Export MP4, « Format de l'image »** (arbitrage du 03/12, option A) : « Taille d’origine · 1080p (recommandé) » (par défaut), « Taille d’origine · 720p », « Carré · 1:1 (1 080 × 1 080) », « Vertical · 9:16 (1 080 × 1 920) » (par défaut pour une démo mobile). EN : « Original size · 1080p (recommended) », « Original size · 720p », « Square · 1:1 (1,080 × 1,080) », « Vertical · 9:16 (1,080 × 1,920) ». Taille d’origine : hauteur 1 080 ou 720 (jamais plus que la source), largeur au rapport de la première étape exportée, dimensions paires, sans bande ; les étapes d'un autre rapport sont contenues et centrées sur un fond uni `--fd-color-canvas-editor`. Aide sous le menu : « Vidéo de 1 728 × 1 080, aux proportions de vos captures. » (EN « 1,728 × 1,080 video, in the proportions of your captures. ») ; pour Carré et Vertical, sans parler des proportions : « Vidéo de 1 080 × 1 920. Des bandes complètent l’image. » (« 1,080 × 1,920 video. Bars fill the rest of the frame. »). Largeur plafonnée à 3 840 px.
- **Débit vidéo** : 1,5 Mb/s en 1 080 p, 1 Mb/s en 720 p (au lieu de 0,56 Mb/s). 10 min en 1 080 p font environ 115 Mo ; le dev confirme la limite d'envoi.

## 5. Zoom du canevas (toutes les étapes)

**Constat (dev)** : « Ajuster » est plafonné à 980 px et 100 % vaut aussi 980 px : sur un grand écran, les deux sont identiques et rien ne semble réagir.

| Élément | Décision |
| --- | --- |
| **Par défaut** | **Ajuster** : la capture entière dans la zone du canevas (`contain`), **sans plafond**, avec 40 px de marge de chaque côté (celle de la zone du canevas) |
| **100 %** | La **taille réelle** de la capture en pixels CSS (largeur de la capture ÷ sa densité d'écran) |
| **Niveaux** | Ajuster, **50, 75, 100, 125, 150, 200 %** (7 entrées : Miller) |
| **Sélecteur** | `[−] [Ajuster · 74 % ▾] [+]` à droite du fil d'Ariane du canevas. Le bouton dit toujours le **pourcentage réel**, même en Ajuster (« Ajuster · 74 % »). − et + sont des boutons de 28 px, avec infobulle et raccourci |
| **Clavier** | `Ctrl` (ou `Cmd`) + `+` et `−` : niveau suivant ou précédent ; `Ctrl` + `0` : Ajuster ; `Ctrl` + `1` : 100 % |
| **Molette** | `Ctrl` (ou `Cmd`) + molette, ou pincement au pavé tactile : ± 10 %, de 25 à 400 %, **centré sur le pointeur** |
| **Déplacement** | Dès que la capture dépasse la zone : barres de défilement, `Espace` + glisser (curseur main), bouton du milieu, défilement à deux doigts |
| **Mémoire** | Chaque étape s'ouvre en Ajuster. Le niveau choisi reste quand on change d'étape, jusqu'au retour à Ajuster |
| **Mouvement** | Passage d'un niveau à l'autre en 120 ms (jeton rapide), 0 ms avec mouvement réduit (MOTION-01). Tout le contenu de la capture suit le zoom (image et cibles) ; la bulle d'étape garde sa taille |
| **Accessibilité** | Le sélecteur est un bouton de menu nommé « Zoom : Ajuster, 74 % » ; une annonce polie à chaque changement (« Zoom 150 % ») |

## 6. Grille de décision (AGENT-01 §0)

| Changement | Valeur | Risque pour l'expérience | Réversible | Clarté | Décision |
| --- | --- | --- | --- | --- | --- |
| Bulle à 22 % du petit côté, 4 coins, 3 tailles | Forte (on voit enfin la personne) | Faible | Oui | ✓ | **Oui** |
| Webcam enregistrée à part, réglable dans l'éditeur | Forte (corriger après coup) | Moyen (2 fichiers à synchroniser) | Oui (repli : incrustée) | ✓ | **Oui** |
| « Son de l'onglet » activé par défaut | Forte (démos de produits avec du son) | Faible (option visible, coupable) | Oui | ✓ | **Oui** |
| Bouton Son dans l'éditeur, son activé par défaut | Forte | Faible | Oui | ✓ | **Oui** |
| Frise étiquetée, piste Son en onde | Forte (le client ne savait pas ce qu'était la ligne vide) | Nul | Oui | ✓ | **Oui** |
| Rapport réel de la vidéo, plafond 1 080 p | Forte | Faible (fichiers un peu plus lourds) | Oui | ✓ | **Oui** |
| Ajuster sans plafond, 100 % = taille réelle, 7 niveaux | Forte | Nul | Oui | ✓ | **Oui** |
| Position libre de la bulle (glisser n'importe où) | Faible | Moyen (recouvre les bulles d'étape) | — | — | **Non** : 4 coins suffisent |

## 7. e2e

- Bulle : diamètre = 22 % du petit côté (± 1 px), coin bas droit, marge 3 % ; les 3 tailles et les 4 coins depuis le panneau ; plancher de 56 px à 390 px.
- Son : bouton Son de l'éditeur (`aria-pressed`) ; lecteur : « Activer le son » présent avec une piste audio sans voix.
- Frise : 4 étiquettes visibles ; « Aucun sous-titre · Générer » quand c'est vide ; l'onde a au moins 50 barres sur 12 s.
- Image : rapport du cadre = rapport de la vidéo (± 0,01) ; aucune bande noire sur la fixture 1 440 × 900.
- Zoom : à 1 920 px, Ajuster > 980 px de large ; 100 % = largeur réelle ; les 7 niveaux ; raccourcis ; molette centrée sur le pointeur ; défilement quand ça déborde.

Demandes concernées : constat du client du 01/12 sur l'éditeur (zoom, étape vidéo) ; diagnostic du dev (bulle webcam, son, frise, image, zoom).

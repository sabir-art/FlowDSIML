# Orbe vocale TutoClick — v4 (`orbe-v4.html`)

`orbe-v3.html`, `orbe-v2.html` et l’original ne sont pas modifiés. Toujours un seul fichier HTML, three.js `0.160.0` depuis jsdelivr pour seule requête externe, données fictives, aucun envoi réseau, micro facultatif et coupé par défaut.

## Ce qui change
- **Fond sombre : rendu inchangé** (même disque fondu, même halo). Seuls les mouvements changent.
- **Fond clair : trois affichages, B (Médaillon), C (Aura), D (Nacre).** A (Éclipse) est retirée du sélecteur. C est sélectionné à l’ouverture. Chaque effet nouveau existe dans les trois : en B le liseré s’épaissit et une lueur colorée déborde de la laque, en C l’aura gonfle, en D une lueur colorée entoure le verre (plus d’ombre sombre).
- **Une signature de mouvement par état** (liste plus bas). Le nuage passe de 620 à 760 points et a de vrais comportements de groupe : dépôt, spirale, orbites, traîne, anneaux.
- **Transitions en deux temps, environ 0,9 s.** Anticipation de 0,16 s : le globe se rétracte et s’écrase un peu, la ligne rentre vers le centre, le nuage amorce une contre-torsion. Détente : rebond et étirement, le nuage se tord et se range dans sa nouvelle forme, la ligne se redéploie avec une onde qui part du centre, la teinte du nouvel état gagne le verre du centre vers le bord derrière un anneau de lumière, puis une onde quitte le bord dans le halo. Tout passe par des ressorts : un changement en plein milieu d’une transition ne fait rien sauter.
- **Voix plus marquée (Écoute et Parole).** Chaque syllabe lance un anneau dans les points (il s’éloigne du centre en Parole, il converge vers le centre en Écoute). La ligne suit le niveau en hauteur et en épaisseur, le globe gonfle de quelques pour cent, son bord ondule légèrement (membrane, 2,3 % au plus), halo, liseré ou lueur suivent. La géométrie suit une enveloppe rapide, la lumière une enveloppe lente : rien ne clignote au rythme des syllabes. La voix simulée démarre avec l’état.
- **Mouvement réduit.** Aucun déplacement, écrasement, membrane, torsion, hochement ni regard ; les états se fondent l’un dans l’autre, vitesses à 35 %, les anneaux ne font que s’éclairer.
- **Presque deux fois plus léger que la v3.** Mesure : en rendu logiciel, toutes les branches « si l’état est actif » d’un shader sont calculées. Le fond et les matériaux sont donc compilés en variantes (une par affichage, lumière ou encre) ; les termes constants sont calculés une fois par image.
- **Bouton « Enchaîner les 10 états »** sous la grille, pour juger les transitions sans cliquer (il s’arrête dès qu’on choisit un état).

## Signature de chaque état
1. **Arrêt** : comme une boule à neige au repos, les points sont déposés au fond en une nappe qui ondule à peine, quelques-uns flottent, la ligne courte s’allonge et se raccourcit avec un souffle lent.
2. **Connexion** : le globe se penche vers vous et les points tombent en spirale à deux bras vers le cœur, pendant que deux arcs cyan se rejoignent sur le bord.
3. **Écoute** : le cœur se dégage, la ligne à plat se soulève en paquet d’ondes dès que vous parlez, et chaque syllabe envoie un anneau de points du bord vers le centre.
4. **Mouvement** : le globe voyage en grandes courbes, s’incline dans ses virages, le nuage aplati en disque traîne derrière lui comme une comète, la ligne devient une hélice.
5. **Réception** : un battement double (« ta-dam »), deux ondes traversent les points et la ligne, le globe encaisse et acquiesce, puis un temps de repos.
6. **Réflexion** : un gyroscope, les points se rangent sur cinq orbites inclinées qui tournent en sens contraires et qu’un paquet de lumière parcourt ; la ligne est une onde stationnaire.
7. **Recherche** : un faisceau balaie le globe et entraîne les points sur son passage, le globe « regarde » par à-coups amortis dans plusieurs directions, une bosse lumineuse court sur la ligne.
8. **Parole** : le globe grandit et sa membrane vibre, la grande onde s’épaissit avec la voix, un anneau de points part du centre à chaque syllabe, le halo s’élargit.
9. **Pause** : tout freine jusqu’à 10 % de la vitesse, la ligne s’ouvre en deux traits à plat, teinte ambre, et une veilleuse respire lentement.
10. **Erreur** : tout vire au rouge, la ligne se casse en deux moitiés décalées, les points sont chassés vers la coque et tremblent lentement, le globe fait un lent « non » amorti toutes les 3 à 4 s.

## Vérifié (Chromium headless, rendu logiciel SwiftShader, 1280×800)
Résultats bruts dans `verification/resultats-v4/`.
- **Console** : 0 erreur, 0 avertissement sur 10 états × (sombre, B, C, D). **Réseau** : une seule requête externe (three.js sur jsdelivr).
- **Sélecteur** : B, C, D seulement ; « Éclipse » absent de la page ; demander A est ignoré.
- **Clavier** : flèches, Début, Fin sur les états et les affichages. **aria-live** : état et affichage annoncés, y compris pendant l’enchaînement automatique. **Contrastes des textes** : minimum 6,4:1 (clair) et 6,9:1 (sombre). **Repli sans three.js** : boutons, libellés et globe CSS fonctionnent.
- **Clignotement** (`flicker-v4.js`, 60 images/s, 10 états × 4 vues, transitions comprises) : 0 flash au sens WCAG 2.3.1, même sur un bloc isolé de 38 px ; plus grand saut de luminance moyenne entre deux images : 0,008. Limite demandée : 3 par seconde.
- **Fluidité** : écart maximal entre deux images successives 2,4 % ; aucun pic isolé au-delà de 2,5 fois ses voisines. En changeant d’état toutes les 0,15 s pendant 6 s : aucun saut de position, taille ±1,2 % par image au plus, aucune valeur invalide.
- **Mouvement réduit, mesuré** : déplacement 0 (0,27 rayon en mode normal), écrasement 0 (8 %), membrane 0, torsion 0, inclinaison 0,02 rad (0,73), rotation 0,02 rad/s (2,5).
- **Performances, même méthode qu’en v3** (`perf-sync-v4.js`, rendu forcé à chaque image, 40 cas) : **v3 30,6 ms en moyenne (pire 33,7), v4 17,2 ms (pire 22,2)**. En conditions réelles (`perf-v4.js`, rAF 3 s, Parole) : v3 31 à 35 ms par image, v4 17 à 21 ms (médiane 16,7 ms, soit 60 images/s).
- **Autres** : 0 rAF onglet masqué ; pixel ratio plafonné à 2 (testé avec 3) ; 390 px de large sans débordement ; micro avec le périphérique factice de Chromium (niveau suivi, anneaux lancés) et refus simulé.
- **Vidéos** : j’ai extrait et regardé des images de chaque vidéo (tous les 1/15 s sur une transition, 2 images/s sur les tours).

## Livrables
- `orbe-v4.html`
- `planche-etats-v4.png` (10 états × sombre, B, C, D), `transitions-v4.png` (11 transitions, 7 instants de 0 à 1,2 s)
- `videos-v4/` (MP4 H.264, 720×884, 60 images/s) : `tour-sombre.mp4` (18,8 s, les 10 états), `tour-B-medaillon.mp4`, `tour-C-aura.mp4`, `tour-D-nacre.mp4` (15,7 s chacun), `voix-ecoute-parole-sombre.mp4` (10,6 s), `mouvement-reduit-sombre.mp4` (9,8 s)
- `captures-v4/` : les images sources des planches
- `verification/` : `capture-v4.js`, `video-v4.js`, `checks-v4.js`, `flicker-v4.js`, `perf-sync-v4.js`, `perf-v4.js`, `planches-v4.py`

## Limites
- **Le globe n’est plus strictement rond à tout instant.** Pendant un changement d’état il s’écrase ou s’étire d’environ 5 % pendant 0,3 s (rapport hauteur/largeur mesuré : 8 % au pire), et son bord ondule de 2,3 % au plus en Parole. Au repos il est rond. C’est un choix pour répondre à « l’orbe doit suivre le mouvement », mais il s’écarte du brief d’origine : à valider. Pour revenir à un rond strict, mettre à zéro `kick.squash` et `wob` dans `step()`.
- **Deux partis pris à valider** : en Arrêt les points reposent au fond du globe ; en Connexion le globe s’incline vers l’utilisateur (0,7 rad) pour que la spirale se lise.
- **Vidéos en temps simulé** : chaque image avance l’orbe de 1/60 s, la cadence est donc exacte, mais le mouvement n’a été vu ni par un humain ni sur un vrai écran. C’est le client qui juge. Les libellés y changent sans fondu.
- États **simulés** (sauf l’écoute avec le micro). Pour brancher un vrai signal : remplacer `voiceSrc` et `userSrc` dans `step()` par un niveau de 0 à 1.
- Micro testé seulement avec le périphérique factice de Chromium (bips), jamais avec une vraie voix : le seuil de détection des syllabes et la plage de niveau peuvent demander un réglage.
- Aucune mesure sur une machine avec GPU, ni sur Firefox, Safari ou un vrai mobile. Le gain de vitesse est mesuré en rendu logiciel ; sur GPU il sera sans doute plus faible.
- Le premier passage à un affichage compile ses shaders ; c’est masqué par le fondu de 0,23 s du changement d’affichage, non mesuré sur mobile.
- En D (Nacre), le néon ne peut pas briller : limite du fond clair, comme en v3.
- `captures-v4/` contient aussi deux captures de contrôle (`08-speaking-dark-reduit.png`, `mobile-390-clair.png`).

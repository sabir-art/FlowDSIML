# Zone 2 — Éditeur (24/12)

Version : `claude/dev-mvp` fd3be2bb, sur le banc avec le faux Supabase.

Démos ouvertes :
- par captures, en brouillon puis publiée ;
- HTML, mêlée de captures ;
- vidéo, avec pauses, coupe et sous-titres.

Tests rejoués, en clair et en sombre : html-editor 30 ok, video-editor 28 ok, editeur-390 40 ok. Aucune erreur JS, aucun débordement.

À la première ouverture, l'éditeur met 6 s à s'afficher à froid ; ensuite, 2 s. Il s'agit du banc en mode développement : à mesurer en production avant d'en faire un constat.

## Ce qui marche bien

- **Trois colonnes claires :** étapes à gauche, aperçu au centre, réglages à droite.
- **En-tête :** « Enregistré » est visible, et Annuler, Rétablir, Partager et Publier sont toujours à la même place.
- **Valeurs de la bulle :** « Aperçu avec Exemples / Valeurs de repli » montre la bulle avec des valeurs réelles.
- **Vidéo :** la frise Pauses, Son et Sous-titres se lit bien. « Couper ici » et « Ajouter une pause-étape » ont leur raccourci affiché.
- **À 390 px :** le message « L’éditeur s’utilise sur ordinateur » est franc, et il garde ce qui sert sur téléphone : Publier, Voir la démo, commentaires.
- **Thème sombre :** l'aperçu de l'écran capturé reste clair, comme le vrai logiciel, et le cadre est sombre. C'est juste.

## Constats

| N° | P | Écran | Constat | Correction |
| --- | --- | --- | --- | --- |
| R109-Z2-01 | **P2** | Aperçu d'une étape par captures (et lecteur, à vérifier en zone 3) | Le point de la cible est un disque plein, posé au centre du clic. Il cache le libellé que l'apprenant doit lire : « + Nouvell● portunité » (`z2-point-cible-zoom.png`). | Le point devient un **anneau** : 16 px, trait de 2 px dans la couleur principale, centre transparent, pulsation conservée (fixe si mouvement réduit). Il reste à la position du clic. Le texte se lit à travers. Même rendu dans l'éditeur, l'aperçu et le lecteur. |
| R109-Z2-02 | **P2** | Éditeur HTML | Des sélecteurs techniques sont montrés à l'auteur, qui n'est pas développeur : <ul><li>fil `body › main › div.kpi › b.value` ;</li><li>pastille `b.value` dans la barre flottante ;</li><li>titre « Élément · b.value » ;</li><li>alerte « a.export-disparu » dans « Modifications de l’étape ».</li></ul> | Nommer l'élément pour un humain : son type en français et son texte. Par exemple « Texte « 312 » », « Lien « Exporter » », « Bouton « Valider » ». Dans le fil, chaque niveau suit la même règle (« Page › Zone principale › Bloc › Texte « 312 » »). L'alerte devient « Élément introuvable : lien « Exporter » ». Le sélecteur reste lisible en info-bulle, pour le support. |
| R109-Z2-03 | P3 | Réglages d'une étape par captures | La bulle est montrée deux fois : sur l'aperçu central et dans le bloc « Bulle · Aperçu · valeurs d’exemple » à droite. Cela prend 140 px avant le premier champ. | Retirer l'aperçu de droite. La bascule « Exemples / Valeurs de repli » au-dessus de l'aperçu central suffit. |
| R109-Z2-04 | P3 | Éditeur HTML, champ Texte | L'aide écrit les variables en code (« par exemple `{{company}}` »). La bulle des captures utilise des pastilles « Nom de l’entreprise » et un bouton « + Variable ». | Même contrôle partout : « + Variable », et la variable en pastille. Retirer l'exemple en code. |

![Aperçu d'une étape par captures, 1440 clair](captures/z2-editeur-captures.png)
![Point de la cible agrandi](captures/z2-point-cible-zoom.png)
![Éditeur HTML : sélecteurs techniques](captures/z2-editeur-html.png)
![Éditeur vidéo, sombre](captures/z2-editeur-video-sombre.png)
![Éditeur, 4 affichages](captures/z2-editeur-4.png)

## Choix UX faits seul

- **Z2-01 :** on garde le point à l'endroit du clic, qui est l'information juste. On change seulement son rendu, pour ne rien cacher.
- **Z2-02 :** le sélecteur ne disparaît pas, il passe en info-bulle. Le support et les auteurs avancés en ont besoin.

# Passage « créateur débutant » : première démo de A à Z — 26 décembre 2026

Demande du chef : un créateur débutant, avec un compte neuf, fait sa première démo de A à Z en 1440 px, puis en 390 px pour ce qui se fait sur téléphone. Le parcours : capture par l'extension ou import, édition, bulles, Masquer, Publier, Partager, puis la lecture des premières statistiques.

## Méthode

- **Version testée.** `claude/dev-mvp` à a699c2a0, sur le faux Supabase, avec un espace sans aucune démo. Les données sont fictives : trois captures d'une application « Gestion Usagers · Acme » générées pour le test, avec une adresse en `.example`.
- **Tests repris.** onboarding-import passe ses 64 vérifications en clair et en sombre (assistant de démarrage en 5 étapes, import). L'accueil et l'extension ont déjà été recettés au passage « compte neuf » (lots A à F, validés).
- **Parcours suivi.**
  1. Liste des démos vide, puis « Nouvelle démo ».
  2. Import de 3 images, puis l'éditeur.
  3. Un hotspot posé, puis la consigne tapée.
  4. Publier, puis Partager.
  5. Les statistiques de la démo.
- **Captures.**
  - En 1440 px : `planche-1440.png`, 12 écrans dans l'ordre du parcours.
  - En 390 px : `planche-390.png`. Sur téléphone, on peut créer une démo par import, la publier et la partager, et lire ses statistiques. L'éditeur, lui, se fait sur ordinateur.

## Ce qui est conforme

- **Démos vides.** « Créez votre première démo » avec « Nouvelle démo » et « Voir un exemple ». À droite, le panneau « Prise en main » propose « Capturer une première démo », puis 5 choses à faire ensuite.
- **Nouvelle démo.**
  - Le choix du type tient en une étape claire : captures, HTML, Sandbox, vidéo.
  - L'import des images vient ensuite : « 3 images », « Remplacer… » et « Créer la démo ».
  - Les étapes arrivent dans l'ordre des noms de fichiers.
- **Éditeur après import.**
  - L'avis dit : « 3 images importées, sans détection automatique. Vérifiez-les et floutez-les si besoin. »
  - L'indication au-dessus de l'écran dit : « Cliquez sur l'écran à l'endroit où l'apprenant doit cliquer, puis écrivez la consigne. »
  - Le hotspot se pose d'un clic.
- **Publier (première démo, D20).**
  - « À compléter · 4 points » : titre par défaut avec « Renommer », bulle vide, étapes sans hotspot, chacun avec « Voir ».
  - L'accès « Par domaine e‑mail » est coché.
  - La ligne des vérifications cite « 3 images importées non vérifiées ».
- **Partager.**
  - La démo vient d'être publiée, et on lit : « Démo publiée ! Seules les adresses @example.com peuvent l'ouvrir. »
  - Le lien est donné avec « Copier le lien », l'e‑mail, l'intégration et le QR code.
- **Téléphone (390 px).**
  - Liste vide, Nouvelle démo et import se font en feuille basse.
  - L'éditeur dit « L'éditeur s'utilise sur ordinateur » et garde Publier, Voir la démo et les commentaires.
  - Publier et Partager s'ouvrent en pleine page.
  - Les statistiques sont empilées et lisibles.

## Liste priorisée pour le dev principal

### P1

**CR-01 — Après la pose d'un hotspot, ce que l'on tape déclenche des raccourcis.**

- **Ce qui se passe.** Le débutant clique sur l'écran : le hotspot se pose et le panneau de droite s'ouvre sur le titre « Cliquez ici ». Mais le focus reste sur la zone de l'écran (`ed-body`). Il tape sa consigne : « Cliquez sur « + Nouvel usager » ». Les lettres agissent comme des raccourcis : le panneau Zoom s'ouvre et la consigne n'est écrite nulle part. C'est le geste le plus naturel du parcours, juste après l'indication « puis écrivez la consigne ».
- **À faire.**
  - Après la pose d'un hotspot à la souris, le focus va dans le champ **Titre** de la bulle, avec « Cliquez ici » sélectionné : la frappe le remplace.
  - « Échap » rend le focus à l'écran, sur le hotspot posé.
  - La pose au clavier reste comme aujourd'hui.
- **Recette.** Poser un hotspot, taper une phrase : elle est dans le titre de la bulle, et aucun panneau d'outil ne s'ouvre. « Échap » remet le focus sur le hotspot.

### P2

**CR-02 — « Images importées non vérifiées » : rien ne permet de les vérifier.**

- **Ce qui se passe.** L'avis de l'éditeur et la fenêtre Publier comptent bien « 3 images importées non vérifiées ». Mais aucune action n'y mène, et rien ne permet de dire « j'ai vérifié ». Dans le test, une adresse et un numéro de téléphone sont visibles sur la première capture, et la démo se publie sans que rien ne les désigne.
- **À faire.**
  - **Fenêtre Publier.** La ligne prend un lien « Voir », qui ouvre la première image non vérifiée avec le panneau « Flou ou masque ».
  - **Panneau « Flou ou masque ».** Pour une image importée, il ajoute une case « J'ai vérifié cette image ». (précisé ci-dessous) Le compteur baisse à chaque image vérifiée.
  - **Avis de l'éditeur.** Il dit « Vérifiez chaque image » et ouvre la première.
  - **Non retenu ici.** Une détection automatique sur les images importées (OCR) est un chantier à part, à arbitrer par le chef.
- **Recette.** Importer 3 images. « Voir » mène à la première. Cocher : la ligne dit « 2 images importées non vérifiées » (voir la précision ci-dessous).

**CR-02, précisé après la décision du chef (26/12, 6 h 40).** Pas d'OCR pour l'instant : c'est un chantier à part, noté pour le propriétaire. En attendant, la vérification se fait à la main, de façon honnête et traçable.

1. **Ouvrir l'image.** « Voir », dans Publier ou dans l'avis de l'éditeur, ouvre l'étape avec le panneau « Flou ou masque ». Le panneau dit en tête, pour une image importée : « Image importée : aucune détection automatique. Regardez toute l'image et masquez ce qui ne doit pas être publié. »
2. **Masquer.** Ce sont les outils existants (flou, masque, zone). Poser un flou **ne coche pas** la vérification : une zone floutée ne veut pas dire que toute l'image a été regardée. Cela remplace ce que je proposais plus haut.
3. **« J'ai vérifié cette image ».** C'est une case en bas du panneau, propre à chaque image importée.
   - **Une fois cochée.** Une ligne s'affiche dessous : « Vérifiée par Alice Martin le 26 déc. à 14:05 ». L'auteur est le nom du profil, la date est l'heure locale.
   - **Si on la décoche.** La ligne disparaît, et le journal garde la trace.
   - **Si l'image change.** La vérification est effacée quand l'image est remplacée (« Remplacer l'image ») ou recadrée.
4. **Fenêtre Publier.** On garde « 3 images importées non vérifiées · Voir » tant qu'il en reste. Quand toutes sont vérifiées, la ligne devient « 3 images importées vérifiées à la main », avec une coche. Elle ne bloque jamais la publication, comme les autres vérifications.
5. **Ce qui est enregistré.** Pour l'étape : `verifiedBy` (id du membre), `verifiedAt`. Rien sur le contenu de l'image.
6. **Recette.**
   - Importer 3 images.
   - « Voir » mène à la première, avec la phrase d'en-tête.
   - Poser un flou : la case reste décochée.
   - Cocher : la ligne « Vérifiée par … le … » s'affiche, et Publier compte 2 images non vérifiées.
   - Remplacer l'image : la vérification est effacée.
   - Cocher les 3 : la ligne de Publier passe en « vérifiées à la main ».
   - En 1440 px, en clair et en sombre, avec axe à 0.

**CR-03 — Premières statistiques : la comparaison avec une période où la démo n'existait pas.**

- **Ce qui se passe.** Les tuiles affichent « +25 % vs 30 j précédents », et le graphique trace une « Période précédente » en pointillé, pour une démo publiée le jour même. Pour un débutant, ces chiffres n'ont pas de sens. Les données du faux Supabase sont fixes, mais la règle d'affichage vaut pour de vraies données.
- **À faire.**
  - **Comparaison.** Elle n'est montrée que si la démo était publiée pendant toute la période précédente. Sinon, la tuile dit « Publiée le 26 déc. » à la place de l'écart, et la courbe en pointillé n'est pas tracée.
  - **Graphique.** Il commence au jour de la première publication, ou montre une ligne verticale « Publication » à cette date.
  - **Aucune vue.** Avec 0 vue, on garde l'état vide existant (`empty.analyticsTitle`) au lieu de quatre zéros et d'un graphique plat. Je n'ai pas pu le voir avec le faux Supabase, qui renvoie des vues pour les autres appels : à vérifier.
- **Recette.** Une démo publiée il y a 3 jours : pas d'écart « vs 30 j », pas de pointillé, et une ligne au jour de publication. Une démo sans vue : l'état vide.

### P3

**CR-04 — Le titre « Nouvelle démo » n'est demandé qu'à la publication.**
La fenêtre Publier le signale (« Renommer »), ce qui suffit. Pour bien faire, l'étape 2 de « Nouvelle démo » prendrait un champ « Titre de la démo », facultatif, au-dessus de « Dossier ». S'il reste vide, le titre par défaut est gardé, comme aujourd'hui.

## Non couvert

- **Capture par l'extension**, du point de vue d'un débutant. Le banc de l'extension la couvre déjà (passages 0.4.9 à 0.4.11).
- **Masquer sur une image importée.** L'outil « Flou ou masque » a été recetté au passage auteur régulier (ED-07). Dans ce passage, mon essai a été détourné par CR-01.

## Réponses aux choix du dev (26/12, 7 h 30)

- **CR-03 :** le graphique garde toute sa période, avec une ligne verticale « Publication ». Accepté.
- **CR-03 :** l'état vide ne s'affiche que s'il n'y a de vue ni sur la période, ni sur la précédente. Accepté.
- **CR-03, page Analytics de l'espace :** la même règle s'applique quand le filtre porte sur une seule démo publiée pendant la période en cours, mais pas pendant toute la précédente. Dans ce cas : pas d'écart « vs 30 j », pas de pointillé, et la ligne « Publication ». Avec plusieurs démos, ou « Toutes les démos », l'écart reste.
- **CR-04 :** le champ « Titre de la démo (facultatif) » n'apparaît pas pour une démo HTML ni pour un Sandbox, que l'extension crée. Accepté.

## Recette de CR-01 à CR-04 — 81b7cea8 (26/12)

Test createur-debutant : tout passe en clair et en sombre, axe à 0 sur les écrans mesurés, aucune erreur JS. Les 18 captures sont relues.

- **CR-01, conforme.** Après la pose d'un hotspot, le focus est dans le Titre et la frappe remplace « Cliquez ici ». La bulle montre « Cliquez sur Nouvel usager ». « Échap » rend le focus au hotspot, même avec un serveur lent.
- **CR-02, conforme.**
  - La fenêtre Publier dit « 2 images importées non vérifiées · Voir ».
  - « Voir » ouvre « Flou ou masque » avec la phrase d'en-tête, qui reçoit le focus.
  - Poser un flou ne coche pas la case.
  - La ligne « Vérifiée par Alice Martin le 26 déc. à 09:04 » s'affiche une fois la case cochée.
  - Ctrl Z décoche, et le dit.
  - Remplacer l'image efface la vérification.
  - Quand tout est vérifié, Publier dit « 2 images importées vérifiées à la main », avec une coche.
  - Choix du dev acceptés :
    - pour une vidéo importée ou une étape Avant / Après, la case est dans le panneau Étape ;
    - une étape dupliquée ou une version restaurée garde sa vérification ;
    - annuler un remplacement d'image ne la rend pas : c'est le choix prudent.
- **CR-03, conforme.**
  - Pour une démo publiée il y a 3 jours, la tuile dit « Publiée le 23 déc. », sans pointillé, avec la ligne « Publication ».
  - Même règle sur 7 jours, et pour une démo publiée il y a 45 jours. La comparaison revient pour une démo ancienne.
  - Dans l'espace, la règle vaut pour une seule démo, et l'écart reste pour toutes les démos.
  - Sans vue : « Rien à analyser pour l'instant », et la période reste réglable.
- **CR-04, conforme.**
  - Le champ « Titre de la démo (facultatif) » est au-dessus de « Dossier », et le titre saisi est gardé pour les quatre sources.
  - Laissé vide, le titre par défaut reste.
  - Pas de champ pour une démo HTML.
  - « Retour » garde le titre, fermer l'efface.

**Validé sur 81b7cea8 :** CI verte (15 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 9 h 33 UTC. CR-01 à CR-04 sont clos.

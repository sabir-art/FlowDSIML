# Bandeau « Republier pour appliquer les recadrages » (éditeur)

Demande du chef du 17/12. Les démos publiées avant le correctif du 16/12, dont une étape est recadrée, gardent l'**image entière** dans le fichier publié tant qu'elles ne sont pas republiées. Les parties coupées restent donc en ligne : un visiteur peut les voir en ouvrant l'image. Le bandeau invite l'auteur à republier.

## 1. Quand il s'affiche

Les trois conditions sont nécessaires :

- la démo est publiée ;
- sa version publiée a été créée avant le correctif du 16/12, ce que le dev détermine d'après la version ou la date ;
- au moins une étape de cette version publiée est recadrée.

Il disparaît dès que la démo est republiée. Il ne s'affiche jamais sur une démo en brouillon ni sur une démo publiée après le correctif.

## 2. Place et forme

- **Place** : juste sous l'en-tête de l'éditeur, au-dessus de la barre « Étape n · … » du canevas, sur la largeur de la colonne centrale (entre la liste des étapes et le panneau d'outils). C'est le plus près de « Publier » sans toucher à l'en-tête, qui ne doit pas grandir. Le bandeau ne recouvre pas le canevas : il le pousse vers le bas.
- **Forme** : bandeau d'avertissement, avec fond `--fd-color-warning-soft`, filet bas `--fd-color-border`, icône `triangle-alert` de 16 px en `--fd-color-warning`, et marges de 10 px × 16 px. Le titre est en 13 px, graisse 600, la phrase en 13 px. Les boutons sont à droite, alignés au centre vertical.
- Il est en `role="status"`, annoncé une fois à l'ouverture de l'éditeur, sans voler le focus.
- **À 390 px** (éditeur mobile) : le texte passe au-dessus et les boutons dessous, alignés à droite.

## 3. Textes

| Élément | Texte |
| --- | --- |
| Titre | Vos recadrages ne sont pas encore en ligne |
| Phrase | La version publiée contient encore les captures entières, parties coupées comprises : republiez la démo pour n’y laisser que les zones gardées. |
| Bouton principal (secondaire visuellement, car « Publier » reste le seul bouton principal de l'en-tête) | Republier la démo |
| Bouton discret (lien bouton, `--fd-color-text-muted`) | Plus tard |

- **« Republier la démo »** ouvre la fenêtre de publication existante, exactement comme « Publier ». Rien ne part sans cette fenêtre : la personne voit ce qu'elle publie et confirme.
- **« Plus tard »** masque le bandeau pour cette démo jusqu'à la prochaine ouverture de l'éditeur, sans aucun enregistrement côté serveur. Le bandeau revient tant que la démo n'est pas republiée : le risque est réel, on ne le cache pas pour de bon.
- **Personne sans le droit de publier** (rôle Éditeur sans publication, Lecteur) : même titre, même bandeau, mais sans boutons, avec la phrase : « La version publiée contient encore les captures entières, parties coupées comprises : demandez à une personne qui peut publier de republier la démo. »
- Après la republication, le toast habituel de publication suffit. Le bandeau disparaît sans message de plus.

## 4. Recette attendue (e2e)

1. Démo publiée avant le correctif, avec une étape recadrée : le bandeau s'affiche avec les textes du §3, en `role="status"`, et axe ne signale aucune violation, en clair comme en sombre.
2. « Republier la démo » ouvre la fenêtre de publication. Après la publication, le bandeau a disparu, et il ne revient pas à la réouverture.
3. « Plus tard » masque le bandeau ; à la réouverture de l'éditeur, il revient.
4. Démo publiée avant le correctif, sans étape recadrée ; démo en brouillon ; démo publiée après le correctif : pas de bandeau.
5. Rôle sans droit de publication : le bandeau s'affiche sans boutons, avec la phrase « demandez à une personne qui peut publier… ».
6. À 390 px, le texte passe au-dessus des boutons, sans débordement.

## 5. Sur la page Démos (et Sandbox) — décision UX du 26/12, demande du chef

Le bandeau de l'éditeur ne s'affiche qu'à l'ouverture de chaque démo. La liste montre d'un coup toutes les démos concernées. Je reprends la proposition du dev, avec les précisions ci-dessous.

**Quand :** au moins une démo de l'espace remplit les trois conditions du §1, parmi celles que la personne peut voir. Le compte ne dépend pas des filtres ni du dossier ouvert.

**Où :** la page Démos compte les démos, et la page Sandbox compte les Sandbox, chacune les siennes. Le bandeau est au-dessus de la barre de filtres. Il a la même forme qu'au §2, en `role="status"` et annoncé une fois.

**Textes :**

| Élément | Texte |
| --- | --- |
| Titre | 2 démos en ligne montrent encore des parties recadrées · au singulier : 1 démo en ligne montre encore des parties recadrées (Sandbox : « 2 Sandbox en ligne montrent… ») |
| Phrase | Une personne qui ouvre l'image publiée peut voir ce que vous avez coupé. Republiez ces démos pour n'y laisser que les zones gardées. |
| Bouton (secondaire) | Voir les 2 démos · au singulier : Voir la démo |
| Bouton discret | Plus tard |
| Sans le droit de publier | même titre ; phrase : « Une personne qui ouvre l'image publiée peut voir ce que vous avez coupé. Demandez à une personne qui peut publier de republier ces démos. » ; « Voir les 2 démos » reste, sans « Republier » dans la liste |

**Fenêtre « Démos à republier »** (MODAL-01, liste). C'est le choix 1 : une fenêtre et pas un filtre, pour ne toucher ni aux cartes ni aux filtres.
- **Chaque ligne** : le titre de la démo, puis en gris « 2 étapes recadrées · publiée le 12 déc. », et un bouton secondaire « Republier » à droite.
- **Sous la liste**, en gris : « Republier met aussi en ligne les modifications de la démo qui ne sont pas encore publiées. » Rien ne part sans la fenêtre Publier.
- **« Republier »** ouvre l'éditeur de cette démo, avec la fenêtre Publier déjà ouverte. Au retour sur Démos, le compte est à jour, et le bandeau disparaît à zéro.
- **Pied de la fenêtre** : seulement « Fermer ».
- **Focus à l'ouverture** : sur le premier « Republier », ou sur le premier titre si la personne n'a pas le droit de publier.
- **À 390 px** : la fenêtre devient une feuille basse, et chaque ligne passe sur deux lignes, avec le bouton dessous, à droite.

**« Plus tard »** se comporte comme au §3 : le bandeau est masqué jusqu'à la prochaine ouverture de la page, sans rien enregistrer.

**Recette :**
1. Deux démos concernées, une non concernée et un brouillon :
   - le bandeau dit « 2 démos… », avec un filtre actif ou un dossier ouvert ;
   - axe à 0, en clair et en sombre.
2. Dans la fenêtre :
   - deux lignes avec « n étapes recadrées », la note « Republier met aussi… » et le focus sur le premier « Republier » ;
   - « Republier » ouvre l'éditeur avec la fenêtre Publier ;
   - après la publication, au retour sur Démos : « 1 démo en ligne montre… » et « Voir la démo ».
3. « Plus tard » masque le bandeau, qui revient au rechargement.
4. Sans le droit de publier : la phrase « Demandez… » et une liste sans « Republier ».
5. Page Sandbox : seuls les Sandbox sont comptés.
6. À 390 px : le bandeau a le texte au-dessus et les boutons dessous, la fenêtre est une feuille basse, et rien ne déborde.

### Recette du §5 — 591a9ecb (26/12)

Test demos-a-republier : 23 vérifications en clair et 23 en sombre. Captures relues en 1440 px et en 390 px.

Conforme :
- **Bandeau** : « 2 démos en ligne montrent encore des parties recadrées », avec la phrase, « Voir les 2 démos » et « Plus tard ». Il compte les démos sans tenir compte des filtres.
- **Fenêtre** : « Démos à republier », avec pour chaque ligne « 2 étapes recadrées · publiée le 12 déc. » et « Republier ». La note « Republier met aussi en ligne… » est sous la liste, et le pied n'a que « Fermer ». En 390 px, c'est une feuille basse.
- **Ajouts du dev, acceptés** : les singuliers et les variantes Sandbox (« Republiez ce Sandbox… », « Voir le Sandbox », « Sandbox à republier »).

**Validé sur 591a9ecb :** CI verte (18 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 11 h 18 UTC. Le §5 est clos.

## 6. Animation « Défilement » : vérifier toute la page (décision UX du 26/12, demande du chef)

**Quand :** dans le panneau Étape, quand l'animation « Défil. » est choisie.

**Forme :** une ligne d'aide sous le choix de l'animation, et non un encart.
- Icône Lucide `triangle-alert` de 14 px en `--fd-color-warning`, texte de 12 px en `--fd-color-text-muted`.
- Le choix « Défil. » y renvoie avec `aria-describedby`.

**Texte :** « Toute la page sera visible pendant le défilement, pas seulement l'écran capturé : vérifiez-la. » Il est suivi du lien-bouton « Voir la page entière ».

**« Voir la page entière »** ouvre une fenêtre (MODAL-01, grande taille) qui montre l'image de toute la page, telle que le visiteur la verra défiler, avec les flous déjà posés. On la fait défiler dedans. Le pied a seulement « Fermer ». On n'utilise pas l'aperçu : il faudrait attendre le défilement, et on ne pourrait pas s'arrêter sur un détail.

**Fenêtre Publier :** une ligne s'ajoute aux vérifications : « 1 étape avec défilement : toute la page est visible · Voir ». « Voir » ouvre la même fenêtre. Cette ligne ne bloque pas la publication.

Flouter toute la page viendra plus tard. C'est noté dans les dettes du dev.

## 7. Vidéos à vérifier (décision UX du 26/12, demande du chef)

**Concerne :** les étapes vidéo envoyées par l'extension avant sa version 0.4.14. Elles sont signalées à part, car l'action est de renvoyer la vidéo, pas de republier.

**Dans l'éditeur, en tête du panneau de l'étape vidéo :** un encart d'avertissement (forme du §2).

| Élément | Texte |
| --- | --- |
| Titre | Vérifiez cette vidéo |
| Phrase | Vidéo envoyée avant le 26/12 : si vous y aviez masqué une zone au bord de l'image, renvoyez-la avec l'extension à jour. |
| Bouton (secondaire) | J'ai vérifié cette vidéo |
| Sans le droit de modifier | même titre ; phrase : « Vidéo envoyée avant le 26/12 : si une zone y avait été masquée au bord de l'image, demandez à une personne qui peut modifier la démo de la vérifier. » ; pas de bouton |

- **« J'ai vérifié cette vidéo »** ferme le signalement pour toute l'équipe. Il faut le droit de modifier la démo. Le panneau garde ensuite une ligne grise : « Vérifiée par Alice Martin le 26 déc. à 15:10 ». C'est le même motif que « J'ai vérifié cette image » (CR-02).
- **Renvoyer la vidéo avec l'extension à jour** remplace l'étape et efface le signalement, sans autre geste.

**Page Démos :** le bandeau du §5 compte aussi ces démos. La fenêtre « Démos à republier » a alors une deuxième section, « Vidéos à vérifier ».
- **Chaque ligne** : le titre de la démo, en gris « 1 étape vidéo à vérifier », et un bouton secondaire « Ouvrir », qui ouvre l'éditeur sur cette étape.
- **Titre du bandeau** quand il n'y a que des vidéos : « 1 démo a une vidéo à vérifier » ou « 2 démos ont une vidéo à vérifier ». Avec les deux raisons : « 3 démos en ligne sont à revoir », avec la phrase « Republiez ou vérifiez-les pour que leurs images et vidéos publiées soient à jour. »

## 8. Fichiers téléchargés hors de TutoClick (complément à DX-01)

Seuls les paquets SCORM sont enregistrés comme diffusions. Ils peuvent donc porter la pastille du §DX-01. Un paquet fait depuis une version encore plus ancienne garde « Version ancienne ».

Les PDF, GIF, MP4 et archives hors ligne ne sont pas suivis. La fenêtre « Démos à republier » ajoute donc, sous la liste : « Si vous aviez téléchargé un PDF, un GIF, une vidéo ou une archive hors ligne de ces démos, refaites-les après la republication. »

### Recette des §6 à §8 — 0c0e8cb6c puis 9aa1a199c (26/12)

Tests lancés en clair et en sombre : demos-a-republier (41 vérifications), defilement-video-a-verifier (23) et bandeau-recadrage (17). Captures relues en 1440 px et en 390 px.

Conforme :
- **Bandeau de Démos.** « 2 démos en ligne sont à revoir » quand les deux raisons existent, avec « Republiez ou vérifiez-les pour que leurs images et vidéos publiées soient à jour. ». S'il n'y a que des vidéos : « 1 démo a une vidéo à vérifier », avec « Ouvrez cette démo pour vérifier sa vidéo. ». Ajout du dev accepté : « Ouvrez ces démos pour vérifier leurs vidéos. » et ses variantes.
- **Fenêtre « Démos à republier ».**
  - Section « Vidéos à vérifier » : « 1 étape vidéo à vérifier » et « Ouvrir ».
  - La note du §8 (PDF, GIF, vidéo, archive hors ligne) est sous la liste.
  - Le pied n'a que « Fermer ».
  - Icône neutre, la même pour toutes les raisons.
  - En 390 px : feuille basse, sans débordement.
- **Encart « Vérifiez cette vidéo ».**
  - « J'ai vérifié cette vidéo » vaut pour toute l'équipe et ne revient pas à la réouverture.
  - Ensuite : « Vérifiée par … le … à … », avec l'icône Check, annoncée par la zone de statut.
  - Au clavier, le focus passe sur cette ligne.
  - Sans le droit de modifier : la phrase « demandez à une personne… », sans bouton.
- **Défilement.**
  - La ligne d'aide et « Voir la page entière » sont en place.
  - La fenêtre « Page entière » défile au clavier, avec le flou à sa place.
  - Dans Publier, la ligne « 1 étape avec défilement : toute la page est visible · Voir » ne bloque pas.
  - À la fermeture de la fenêtre, le focus revient sur « Voir ».
- **Choix du dev acceptés.**
  - Seules les démos en ligne sont comptées.
  - L'encart vidéo s'affiche aussi dans un brouillon.
  - La note est masquée sans le droit de publier.

Corrigé entre les deux SHA : le focus après « J'ai vérifié cette vidéo » (P2), l'espacement de la ligne « Vérifiée par… », l'icône de la fenêtre et l'attente de l'animation dans le test (P3).

**Validé sur 9aa1a199c :** CI verte (19 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 20 h 27 UTC. Les §6, §7 et §8 sont clos.

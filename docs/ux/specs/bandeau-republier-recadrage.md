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

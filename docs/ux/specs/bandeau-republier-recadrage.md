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

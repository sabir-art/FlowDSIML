# Sandbox v2, 4b/4c refaite : « Capturer d'autres pages de ce site » (29/11)

Planche : `planche-autres-pages.png`. Les états, un par fichier, sont dans `etats/`. **À montrer au client avant tout code.** Le dev ne démarre pas 4b/4c.

**Pourquoi** : le client a jugé la première version (`../planche-pages-liees.png`) « pas très compréhensible ». Elle avait :
- 5 pastilles de compteurs et 5 sections ;
- des mots à décoder : « laissée », « jamais ouvertes », « Refusée », « un niveau », « page 1 », l'adresse technique ;
- deux verbes à apprendre, « Laisser » et « Reprendre ».

**Ce qui ne change pas** : la barre de capture, le popup et la structure du plan. Le panneau s'ouvre toujours au-dessus de la barre, au même endroit et dans le même style (`--fdb-*`). Seuls le panneau et ses mots changent.

## Commun aux deux variantes

**La barre**
- Le bouton « Pages liées » devient **« Autres pages »**. Son badge compte les pages cochées.
- Pendant la capture, elle affiche « Page 2 sur 3 · Aide », une jauge et « Arrêter ». « Arrêter » n'existe que dans la barre.
- Sous 600 px, elle ne garde que le point, « Autres pages », Pause et « Terminer ».

**Le panneau**
- Titre « Capturer d'autres pages de ce site ». Dessous, le **nom du site** (`og:site_name`, à défaut le titre, à défaut l'adresse sans port).
- Les pages déjà capturées tiennent en **une ligne repliable** : « 2 pages déjà dans votre démo ».
- Les liens jamais ouverts tiennent aussi en **une ligne repliable** : « 5 liens ignorés par sécurité (déconnexion, autre site…) ». Mêmes règles qu'avant : déconnexion, suppression, désabonnement, fichier, e-mail, autre site.
- La liste « Pages trouvées sur ce site » est **à cases à cocher, toutes cochées**. Décocher remplace « Laisser » ; recocher remplace « Reprendre ».
  - Les cases sont à gauche, toutes alignées. C'est le choix multiple ; CHOIX-01 ne vise que le choix unique.
  - « Tout décocher » est dans l'en-tête de la liste.
- **Une erreur reste sur sa ligne** : « Page introuvable » ou « Délai dépassé », avec « Réessayer ». Il n'y a plus de section « En erreur ».
- **Le bouton principal porte le nombre** : « Capturer 3 pages ».
  - Au-delà de 20 pages : « Capturer 20 pages », puis la ligne « 6 autres pages au prochain passage ».
  - Avec 0 page cochée : bouton désactivé, et « Cochez au moins une page ».
- **Aide** : « Les pages s'ouvrent une à une dans cet onglet. Rien n'est envoyé avant votre vérification. »

**Les états**
- **Vide** : « Aucune autre page trouvée pour l'instant », puis « Ouvrez d'autres pages du site : leurs liens apparaîtront ici. ». Pas de badge, pas de bouton.
- **En cours** : chaque ligne affiche Ajoutée, En cours… ou En attente.
- **Terminé** : « 3 pages ajoutées à votre démo » et « 5 pages en tout. Rien n'est encore envoyé. », avec « Vérifier et envoyer ».
- **Erreur** : « 2 pages ajoutées, 1 n'a pas pu l'être » et « Réessayez-la, ou envoyez sans elle. ». La ligne en échec porte « Réessayer ».

## Variante A : une liste à cocher

Tout est visible tout de suite. Elle convient à ceux qui veulent contrôler page par page.

## Variante B : le résumé d'abord

- Une phrase : « 3 nouvelles pages trouvées : Tarifs, Aide et Équipe. ». Puis « Capturer 3 pages ».
- Le lien « Choisir les pages » déplie la liste à cocher de la variante A, et « Revenir au résumé » la replie.
- Le premier choix est réduit à une seule décision (loi de Hick), et le contrôle reste à un clic.

**Ma recommandation : B.** Le cas courant (tout capturer) se fait en un clic, sans rien lire de plus. Le contrôle fin de A reste disponible, et la plainte du client portait justement sur la charge de lecture.

## Plan du Sandbox (4a) et « Vérifier avant l'envoi »

- **Ligne de couverture**, à la place de « 5 pages sur 6 liens · 1 laissé · Voir les liens » : « **5 pages sur 6 capturées** », une jauge, puis « **Voir la page manquante** » (ou « Voir les 3 pages manquantes »).
  - Les liens ignorés par sécurité restent hors du total.
  - Les pages décochées comptent dans le total : elles manquent à la démo.
  - À 100 % : « Toutes les pages du site sont capturées ».
- **Liste des pages manquantes** (titre « Pages du site pas encore dans la démo ») :
  - une page décochée porte la raison « Décochée lors de la capture », avec « Capturer » ;
  - une page en erreur porte « N'a pas pu être capturée : page introuvable », avec « Capturer » ;
  - les liens ignorés tiennent en une ligne : « 5 liens ignorés par sécurité (déconnexion, autre site…). Les visiteurs y verront « Page non disponible ». ».
- La décision du chef du 26/11 (bouclier, et « Ouvrir la page » gardé) reste valable. Le libellé devient « Ignoré par sécurité » au lieu de « Jamais ouverte par sécurité ».
- **Vérifier avant l'envoi** :
  - « Pages liées non capturées » devient « **Pages du site non ajoutées** », avec l'aide « Le visiteur verra « Page non disponible » s'il clique dessus. » ;
  - chaque ligne donne sa raison en clair : « N'a pas pu être capturée : page introuvable », « Décochée par vous », « 5 liens ignorés par sécurité » ;
  - « Pages copiées » dit « dont 3 ajoutées depuis « Autres pages » ».

## Textes (FR)

`Autres pages` · `Capturer d'autres pages de ce site` · `{{n}} pages déjà dans votre démo` · `Pages trouvées sur ce site` · `Tout décocher` / `Tout cocher` · `{{n}} liens ignorés par sécurité ({{raisons}})` · `Capturer {{n}} pages` · `Cochez au moins une page` · `Les pages s'ouvrent une à une dans cet onglet. Rien n'est envoyé avant votre vérification.` · `Aucune autre page trouvée pour l'instant` · `Ouvrez d'autres pages du site : leurs liens apparaîtront ici.` · `Page {{i}} sur {{n}} · {{titre}}` · `Ajoutée` · `En cours…` · `En attente` · `« Arrêter », dans la barre, garde les pages déjà ajoutées.` · `{{n}} pages ajoutées à votre démo` · `{{t}} pages en tout. Rien n'est encore envoyé.` · `Page introuvable` · `Délai dépassé` · `Réessayer` · `{{k}} pages ajoutées, {{e}} n'a pas pu l'être` · `{{n}} nouvelles pages trouvées : {{titres}}.` · `Choisir les pages` · `Revenir au résumé` · `{{c}} pages sur {{t}} capturées` · `Voir la page manquante` · `Pages du site non ajoutées`.

Les nombres et leurs unités sont séparés par une espace insécable (NUM-01), et l'espace avant « : » est insécable. Les icônes sont des Lucide : `files`, `circle-check`, `shield`, `circle-alert`, `rotate-ccw`, `loader-circle`, `square`, `send`.

La spec précédente (`../spec.md`) reste en place jusqu'au choix du client. Elle sera réécrite d'après la variante retenue.

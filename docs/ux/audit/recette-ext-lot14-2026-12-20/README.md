# Recette extension — reprise a676cf12 et lot 14 « vrais sites » (3805a60a), 20/12

## 1. Reprise a676cf12 : OK

Tests rejoués (build e2e, faux Supabase) :
- demarrage-sans-barre 25 ok ;
- ajout-popup 4 ok ;
- guided 19 ok ;
- popup 157 ok ;
- a11y 56 ok.

Ce qui est conforme :
- **Pendant l'attente :** « Retour », « Changer », les interrupteurs, la taille de l'onglet et le cadre sont grisés (opacité 0,45) et portent `aria-disabled`. Tout revient ensuite.
- **Vérification d'un ajout :** le libellé « Type » a disparu. L'icône est `code` pour une démo HTML guidée, `box` pour un Sandbox. J'ai lu le test external.e2e sans le rejouer : il demande un build sans débogage.

![Attente : réglages grisés](attente-reglages-grises.png)

## 2. Lot 14 : OK sur le rapport

J'ai lu le rapport `docs/tech/extension-vrais-sites.md`. Les images de sites tiers ne sont pas dans le dépôt, qui est public. Je juge donc sur la description du dev et sur les tests locaux des 5 correctifs. Ces 5 défauts (D1 à D5) étaient de vrais trous : clics perdus, barre disparue, copie HTML avec un menu ouvert. Ils sont corrigés et testés.

Le dev signale un nouveau comportement : la carte « La dernière étape n'a pas été capturée » s'affiche **tout de suite** quand une capture échoue sur la page en cours. Validé : c'est la carte du lot 8, et la dire plus tôt est mieux.

## 3. Décisions sur les limites

### L1, état coché perdu : réglé

C'est réglé côté dev principal (4dc71b07, décision du chef) : `checked` et `selected` sont gardés, le texte tapé reste retiré. À revérifier sur Wikipédia au prochain passage du banc.

### L4, « 423 données personnelles » sur TodoMVC

On garde le masquage tel quel : mieux vaut masquer trop. Seul l'**affichage** change.
- Le chiffre du haut (« n données personnelles ») ne compte que ce qui est **visible dans les pages copiées**.
- Les valeurs remplacées dans les **données chargées par la page** (réponses réseau de l'enregistrement vivant) sont comptées à part. On les affiche dans la carte « Données personnelles remplacées », sur une ligne en dessous : « Et 423 valeurs dans les données chargées par la page, remplacées par précaution. »
- Pourquoi : le chiffre du haut doit parler de ce que la personne voit. Un chiffre gonflé fait croire que la page est pleine de données réelles.

### L3, L5 et L8 : aide du mode HTML et du Sandbox

**Dans le popup**, vue du mode HTML et vue Sandbox, sous les réglages : une seule ligne d'aide en texte atténué, avec l'icône `info` :
> « Acceptez les cookies et fermez les fenêtres avant de démarrer : la première page est copiée telle quelle. »

**Dans le Centre d'aide**, article « Capturer en HTML », section « Ce qui devient une étape ». À transmettre au dev principal :
> « Chaque page copiée devient une étape. Un changement à l’intérieur de la page (une fenêtre qui se ferme, un élément déplacé, un texte qui arrive plus tard, un dessin) ne crée pas de nouvelle page. Pour garder cet état, cliquez sur « Ajouter cette page » dans la barre.
>
> Le bandeau de cookies fait partie de la page copiée. Acceptez-le avant de démarrer la capture.
>
> Un Sandbox montre le site lui-même, tel qu’il se charge. Ce que vous avez saisi pendant la capture (une tâche ajoutée, un panier rempli) n’y est pas repris. »

### L7, image d'après le clic sur une page lourde

On le vérifie à la main sur un poste réel avant la 0.4.0, comme le prévoit le rapport. Si c'est confirmé, l'image doit être prise à l'appui (`pointerdown`), pas après. Une étape « Accepter et fermer » doit montrer le bandeau.

### L9, clic dans un cadre : il faut le dire (P2)

Ne rien dire est le pire : la personne croit que son clic est capturé. Avant même le lot qui étendra la capture aux cadres du même site :
- Quand le focus entre dans un cadre pendant une capture (la page principale perd le focus au profit d'un `iframe`), une bulle s'affiche une fois par cadre au-dessus de la barre. Elle reprend le style des bulles d'information de la barre :
  > « Les clics dans ce cadre ne sont pas capturés. Utilisez « Ajouter une capture » pour garder l’écran. »
- En HTML, le libellé du bouton devient « Ajouter cette page ».
- Il ne faut aucune nouvelle permission. La détection se fait dans la page principale.

### L6, L10 et L11 : rien à faire

- **L6 :** « Cliquez ici » reste le libellé de repli, l'auteur le renomme dans l'éditeur.
- **L10 :** même cause que L3, couvert par l'aide.
- **L11 :** voulu, c'est le réglage « Suivre les nouveaux onglets ».

### L2, composants de MDN

C'est un chantier à part (nettoyage commun). C'est noté, et on ne promet rien dans l'interface.

## 4. Passage à la main avant la 0.4.0

Je reprends la liste du §6 du rapport. Le popup réel, l'autorisation de Chrome, L7 et une vraie vidéo seront vérifiés par une personne sur un poste réel. Je ferai la recette visuelle des captures qu'elle fournira, sur données fictives.

## Complément dfebea99 — état des formulaires dans la copie (D6) : OK

Ce correctif était la limite L1. Tests rejoués :
- `html-etat-formulaire` 4 ok : case cochée par script, radio « Large », liste sur « Sombre », même état sur la copie. Nom, mot de passe et note sont vides.
- `html-composants` : OK.

Le texte tapé ne sort jamais, et l'état choisi, qui n'est pas une donnée personnelle, est gardé. C'est la règle voulue. Il reste à revérifier sur Wikipédia (« Standard », « Clair ») au prochain passage du banc.

## Limites codées — f7b8998e, ab75f30c, a06f7a79, 5d4bc418 (20/12)

Verdict : **OK**, avec 1 P3.

Tests rejoués sur 5d4bc418 :
- html-donnees-chargees 4 ok ;
- cadres 6 ok ;
- html-composants 6 ok ;
- html-etat-formulaire 4 ok ;
- popup 157 ok ;
- a11y 56 ok ;
- guided 19 ok ;
- barre-etroite 274 ok.

Ce qui est conforme :
- **L4 :** le chiffre du haut ne compte que le visible. La ligne « Et 40 valeurs dans les données chargées par la page, remplacées par précaution. » est sur la carte. À 0 donnée visible, la carte reste, sans « Voir », avec « Pourquoi ? ». C'est juste : la ligne de précaution a besoin de sa carte.
- **L3, L5, L8 :** la ligne d'aide est présente dans les vues HTML et Sandbox seulement.
- **L2 :** les composants à arbre caché sont recopiés (MDN de 66–72 % à 97,4 %). C'est mieux que mon classement en « chantier à part ».
- **L9 :** les clics dans un cadre du même site sont réellement capturés, sans annonce. Pour un cadre d'un autre site, une annonce s'affiche une fois par cadre.

**Texte L9 en captures d'écran :** « Cliquez à côté du cadre pour garder l’écran. » est validé. Le bouton « Ajouter une capture » n'existe pas dans la barre, et mon texte était faux. Le nouveau dit ce qui marche aujourd'hui. On ne crée pas de nouveau contrôle pour un cas rare.

![Annonces de cadre : captures, HTML, vidéo](l9-annonces-cadre.png)
![L4 : 0 donnée visible, 40 valeurs chargées](l4-donnees-chargees.png)

### P3

- **Bulle vidéo :** « Les clics dans ce cadre ne sont pas repérés. » n'a pas d'icône, alors que la bulle HTML a `info`. Il faut ajouter `info` en tête, pour que les deux bulles d'information de la barre se ressemblent. La carte des captures garde son modèle : tuile d'icône et « Compris », comme au lot 8.

## 7925cd28 et relecture de la page « vérifications à la main avant 0.4.0 » (327eb17b), 20/12

- **7925cd28 :** OK. Le test cadres passe ses 6 contrôles, et la bulle vidéo a l'icône `info`.
- **Page pour le propriétaire :** elle est claire, en français simple, et vérifiable ligne par ligne. Les libellés cités ont été comparés à `lib/frStrings.ts`. Il reste 5 retouches avant envoi :
  1. ~~**2.1 :** le bouton s'appelle « Démarrer »~~ : **retiré**, c'était mon erreur. La vue du mode affiche bien « Démarrer la capture » (`frStrings.start`). « Démarrer » (`startShort`) est un autre libellé.
  2. **Avant de commencer :** remplacer « Un compte TutoClick de test » par « Votre compte TutoClick, dans un espace réservé aux essais (créez un espace « Essais » si besoin) ». On ne crée pas de compte de test en production.
  3. **5.5 :** préciser « avec un identifiant d’essai, jamais le mot de passe d’un client ».
  4. **6.6 :** dire comment faire. « Ouvrez une page qui affiche un nom et une adresse fictifs (par exemple jean.dupont@example.com), puis filmez-la. »
  5. **7.1 :** ajouter la seconde ligne de la carte, « Cliquez à côté du cadre pour garder l’écran. », pour que le propriétaire reconnaisse la carte entière.

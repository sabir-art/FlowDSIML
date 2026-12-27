# Extension 0.4.25 : le parcours d'un nouvel utilisateur — spec UX (27/12)

Source : le passage « nouvel utilisateur » fait par le dev extension sur la 0.4.24, demandé par le chef. Les identifiants P1-1, P2-1, etc. sont les siens.

Règles : textes en français, « e‑mail » avec le trait d'union insécable, icônes Lucide, en clair et en sombre, et au zoom de 125 % et 150 % (spec extension-popup-zoom).

## Dans la 0.4.25

### P1-1 — La première vidéo n'a pas de voix

**Constat.** La carte du mode dit « L’onglet filmé, avec votre voix », mais le micro est coupé par défaut. Rien ne le signale.

**Décision.** On garde le micro coupé par défaut, parce que Chrome demande une autorisation. Mais on le dit partout.

- **Sous-titre de la carte « Vidéo » :** « L’onglet filmé, avec ou sans votre voix ».
- **Vue du mode Vidéo :** « Enregistrer ma voix » passe en premier réglage, avant « Taille de l’onglet ».
- **Pied de la vue, au-dessus du bouton**, quand le micro est coupé : une ligne de 12 px atténuée, avec l'icône `mic-off` : « Micro coupé · Activer ». « Activer » est un bouton-lien qui allume le réglage. La ligne disparaît dès que le micro est allumé.
- **« Vérifier la vidéo »**, si la vidéo n'a pas de voix : sous le titre, une ligne d'information avec l'icône `mic-off` : « Cette vidéo n’a pas de voix : le micro était coupé. Vous pourrez ajouter une voix off dans l’éditeur. » Ce n'est pas une erreur, et elle ne bloque rien.

### P2-1 et P3-6 — Les captures partent seules

**Constat.** Quand rien n'est repéré, l'envoi part tout seul, sans laisser le temps de retirer un clic raté. La vidéo et le HTML, eux, attendent « Envoyer ».

**Décision.** Rien ne part jamais sans un clic. Les trois modes se comportent de la même façon.

- **Captures sans donnée repérée :** la page « Vérifier les données avant l’envoi » s'affiche normalement, avec « Aucune donnée repérée. Vérifiez vos captures, puis envoyez-les. » et le bouton « Envoyer 4 captures ».
- **Légende des masques (P3-8) :** elle est masquée quand rien n'est détecté. Elle revient dès qu'une zone est ajoutée.

### P2-3 — Connexion

**Constat.** « Se connecter avec TutoClick » (bouton plein) et « Se connecter » (bouton en contour) se ressemblent trop. L'erreur « E-mail ? » est trop courte.

**Décision.**
- **Si une session TutoClick existe :** « Se connecter avec TutoClick » est le seul bouton principal. Le formulaire est replié derrière un bouton-lien, « Utiliser une autre adresse e‑mail ».
- **Sinon :** le formulaire seul, avec un seul bouton principal, « Se connecter ».
- **Erreurs,** sous le champ, reliées par `aria-describedby`, le champ en `aria-invalid` :
  - champ vide : « Saisissez votre adresse e‑mail. » ;
  - adresse incomplète : « Cette adresse e‑mail est incomplète. » ;
  - mot de passe vide : « Saisissez votre mot de passe. ».

### P2-4 — Trois secondes sans barre après « Démarrer la capture »

**Décision.** Le popup ne dit « Capture en cours » qu'une fois la barre affichée dans la page.

- **Avant :** le bouton passe en « Démarrage… », avec `aria-busy` et un indicateur. Le reste du popup ne change pas.
- **Au-delà de 6 s sans barre :** une ligne s'ajoute sous le bouton : « La page met du temps à répondre. Si rien ne vient, rechargez-la puis recommencez. ».

### P2-5 — « 0 clic repéré » en vidéo

**Décision.** Le compteur est masqué à 0. Ensuite, il affiche « 3 clics ». Son nom accessible et son infobulle disent : « 3 clics enregistrés : ils serviront de repères dans la vidéo ».

### P2-8 — Bouton coupé pendant l'envoi HTML

**Décision.** Le bouton ne porte qu'un mot court, et le texte voisin dit où en est l'envoi.

- **Bouton :** « Envoi… », avec `aria-busy`, désactivé. Sa largeur minimale est celle de « Envoyer », et il ne se coupe jamais.
- **Texte voisin :** « Préparation de la page 1 sur 3… », puis « Envoi de la page 1 sur 3… ». Il y a toujours un compteur, même pendant la préparation.

### P3-1 — « Données vérifiées » en bas du popup

**Décision.** Le texte devient « Vérification avant l’envoi », avec l'icône `shield-check`. Son infobulle dit : « Avant chaque envoi, vous vérifiez les données repérées et vous pouvez les masquer. »

### P3-7 — Après l'envoi, plus de lien vers la démo

**Décision.** Au retour sur l'accueil du popup, un encart de succès s'affiche : « Démo envoyée : Nouvelle démo · Ouvrir dans TutoClick ». Il disparaît à la capture suivante, ou avec sa croix « Fermer ».

## Plus tard, avec raison

- **P2-2, rien ne s'ouvre après l'installation :** il faut une page d'accueil de l'extension. C'est une page nouvelle, à faire dans un lot à part, avec sa spec.
- **P2-6, la webcam absente de « Vérifier la vidéo » :** il faut décider si on la montre dans l'aperçu, ce qui demande la composition des deux flux. Lot à part.
- **P2-7 et P2-10, le vocabulaire « HTML » et « Sandbox » et la vérification technique :** c'est une décision de produit sur les noms des modes. Je proposerai une spec à part au chef.
- **P2-9, l'attente de la capture HTML :** c'est une question de performance, à mesurer d'abord. Le message d'attente reste juste.
- **P2-11, le refus de Chrome en vidéo :** à confirmer d'abord sur un vrai Chrome.
- **P3-2, P3-3, P3-4, P3-5 :** retouches mineures, à regrouper avec le lot HTML et Sandbox.

## Recette attendue

- Une vidéo micro coupé : la ligne « Micro coupé · Activer » avant le démarrage, puis la ligne d'information à la vérification.
- Des captures sans donnée repérée : rien ne part sans « Envoyer », et la légende est masquée.
- La connexion dans les deux cas (session TutoClick ou non), avec les trois erreurs.
- Le démarrage lent : « Démarrage… », puis la ligne à 6 s.
- L'envoi HTML sur réseau ralenti : un compteur toujours visible, et un bouton jamais coupé.
- Tout en clair et en sombre, à 100 %, 125 % et 150 %.

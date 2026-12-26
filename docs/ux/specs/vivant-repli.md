# Page vivante qui ne démarre pas : repli sur la copie fixe — spec UX (P2)

- **Date :** 25/12/2026.
- **Origine :** le banc des vrais sites du 25/12 (`docs/tech/extension-vrais-sites.md` sur `claude/dev-extension`). Sur 5 sites, 4 pages vivantes échouent :
  - Grafana affiche son erreur ;
  - Plausible affiche son écran d’erreur ;
  - Sakai montre toujours le tableau de bord ;
  - Ant Design Pro reste sur son écran de chargement.
- **La copie fixe est fidèle** sur les 5 sites (99,6 à 100 %). Aujourd’hui, le visiteur voit l’erreur du site à la place d’une copie qui est bonne.

## 1. Principe

**La page vivante ne remplace la copie fixe que si elle ressemble à la capture.** Sinon, la copie fixe reste. Le visiteur ne voit jamais l’erreur d’un site à la place d’une page qui était bonne à la capture.

Le lecteur montre déjà la copie fixe un instant avant la page vivante (voir VV-01). On garde cet ordre et on ajoute une condition au passage.

## 2. Quand passer à la page vivante

Le lecteur prépare la page vivante cachée, comme aujourd’hui, et la compare à la copie fixe. Il ne la montre que si les trois conditions sont remplies dans les **6 secondes** :

1. **Elle a démarré :** son contenu visible a changé depuis le premier rendu, et aucun écran de chargement ne couvre plus la moitié de la scène.
2. **Elle ressemble à la capture :** au moins 80 % du texte visible de la copie fixe se retrouve dans la page vivante, à l’ordre des mots près. C’est la mesure de « ressemblance » du banc. Le dev fixe le seuil exact au banc ; je propose 80 %.
3. **Elle ne montre pas d’erreur :** pas d’erreur non rattrapée au démarrage qui arrête l’application.

Si une condition manque au bout de 6 secondes, la copie fixe reste. La page vivante est abandonnée pour cette étape et n’est pas réessayée. Le suivi des visites compte un « repli », pour l’éditeur seulement.

## 3. Ce que voit le visiteur

- **Démo HTML guidée :** rien ne change. Elle montre toujours la copie fixe.
- **Sandbox en repli :** la copie fixe, sans fenêtre ni toast. Une ligne neutre s’affiche sous la scène, dans la rangée de « Pages clés vues ». Elle reste tant que la page est affichée :
  - icône Lucide `info`, 14 px, texte `--fd-color-text-muted` ;
  - « Cette page s’affiche telle qu’à la capture : certains éléments ne réagissent pas. »
  - Bulle d’aide sur l’icône : « La version interactive de cette page n’a pas pu démarrer. »
  - À 390 px, la ligne passe sous « Pages clés vues », sur deux lignes au plus.
- **Pendant les 6 secondes :** aucune roue, aucun message. La copie fixe est déjà là et se lit. Le passage à la page vivante, s’il a lieu, garde la position de défilement.
- **Les liens entre pages capturées** restent utilisables dans la copie fixe, comme dans une démo guidée.

## 4. Ce que voit l’auteur, dans l’éditeur

La vérification de la page vivante (`liveCheck`) ajoute une ligne d’attention, une par page concernée :

« La version interactive de cette page ne démarre pas : les visiteurs verront la page telle qu’à la capture. »

- Sous la ligne, la raison, quand on la connaît, en `text-muted` :
  - « Le site redemande des données qui n’ont pas été enregistrées. » (cas Grafana, Plausible) ;
  - « Le site affiche une autre page que celle capturée. » (cas Sakai) ;
  - « Le site ne finit pas de charger. » (cas Ant Design Pro).
- Pas d’adresse, pas de code d’erreur. L’auteur peut garder la démo telle quelle ; il n’y a rien de bloquant.

## 5. Critères de recette

Avec le banc des vrais sites (Grafana, Plausible, Sakai, Ant Design Pro, OrangeHRM), en Sandbox, à 1440 et 390 px, en clair et en sombre :

- les quatre sites en échec montrent leur copie fixe, jamais l’erreur, avec la ligne « Cette page s’affiche telle qu’à la capture… » ;
- OrangeHRM passe à sa page vivante, sans la ligne ;
- le passage, quand il a lieu, ne fait pas sauter la page ;
- l’éditeur montre la ligne d’attention et la bonne raison pour chacun des quatre sites.

## 6. Autres constats du même banc

- **Noms de produits floutés (Sakai, 503 détections) — P3.** La prudence de la détection est juste, mais décocher 503 cases une à une n’est pas faisable.
  - À l’écran de vérification, quand plus de 20 détections viennent d’une même colonne de tableau, l’extension propose une seule ligne : « 503 valeurs de la colonne « Name » : tout garder / tout flouter ». Par défaut, tout est flouté.
  - La détection elle-même ne change pas.
- **Données réelles à la relecture (Sakai) — à traiter en sécurité, avant tout.** D’après le banc, la page vivante de Sakai laisse sortir 145 demandes, et « les noms affichés viennent du vrai site à la relecture, sans remplacement ». C’est une question de sécurité et de confidentialité, pas d’interface. Je la signale au chef pour décision.
  - Le repli du §2 réduit le cas, puisque cette page ne ressemble pas à la capture et ne serait pas montrée.
  - Il ne le règle pas : une page vivante qui ressemble assez à la capture pourrait quand même afficher des données venues du site.

## 7. Décisions du 25/12, après les questions du dev (r076 et banc réel)

- **Visiteur :** la ligne du §3 est gardée en Sandbox, même texte, même place, visible tant que la page est affichée. Le chef a adopté cette spec.
  - **Pourquoi pas le silence de r076 :** dans un Sandbox, le visiteur s’attend à cliquer partout. Une copie fixe fidèle, mais qui ne réagit pas, ressemble à une panne si rien ne l’explique.
  - En démo guidée, rien ne change.
- **Auteur, texte de la bande :** les textes du dev remplacent la ligne du §4.
  - Bande : « Cette page ne fonctionne pas hors de son site : l’aperçu montre sa copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose. »
  - « Pourquoi ? » : « Certains sites ont besoin de leur serveur pour s’afficher. Quand la page rejouée montre une erreur ou reste bloquée, la démo montre la page telle que vous l’avez capturée. »
  - Les raisons du §4 (données non enregistrées, autre page, chargement sans fin) restent en option, sous la bande, quand elles sont connues.
- **Deux textes :** le texte actuel « Cette page demande une connexion… » reste seulement si la page est partie vers une autre adresse ou montre un champ de mot de passe. Dans tous les autres cas, c’est le texte ci-dessus.

## 8. Page en copie fixe à cause d’un élément flouté, masqué ou supprimé (décision de sécurité du chef, 25/12)

- **Visiteur :** la même ligne que le §3, « Cette page s’affiche telle qu’à la capture : certains éléments ne réagissent pas. »
  - **Une seule info-bulle pour tous les cas** de copie fixe en Sandbox, repli compris : « La version interactive de cette page n’est pas disponible dans cette démo. »
  - Elle remplace « …n’a pas pu démarrer. ». Elle est vraie dans tous les cas et ne dit pas au visiteur qu’un contenu est masqué.
- **Auteur, bande :** « Un élément de cette page est flouté, masqué ou supprimé : la page s’affiche en copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose. »
  - « Pourquoi ? » : « La version interactive contient encore le contenu d’origine. Pour le protéger, la démo montre seulement la page telle que vous l’avez capturée et modifiée. »
- **Cas de l’extension** (un texte masqué à la capture se retrouve dans le code du site) : le même texte sert. Ce texte est bien masqué, et la phrase dit « flouté, masqué ou supprimé » sans dire qui l’a fait.
- **Plusieurs causes sur une même page :** une seule bande, celle-ci, car la cause de sécurité passe avant le repli technique.
- **Mise à jour du 25/12 :** un élément **remplacé** dans l’éditeur (texte, image, graphique) impose aussi la copie fixe, sur décision du chef. La bande devient : « Un élément de cette page est flouté, masqué, remplacé ou supprimé : la page s’affiche en copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose. » Le « Pourquoi ? » ne change pas.

## 9. Prévenir l’auteur à la publication (Sandbox), lot à part — décision UX du 25/12

**Fenêtre « Publier », Sandbox seulement, si au moins une page sera en copie fixe pour une cause de contenu :**

- **Ligne d’information** neutre, icône Lucide `info`, dans le bloc des vérifications de la fenêtre, sous « À compléter » s’il existe.
  - « 3 pages s’afficheront en copie fixe, sans menus ni onglets animés. » Au singulier : « 1 page s’affichera en copie fixe, sans menus ni onglets animés. »
  - Le lien « Voir les pages » ouvre la liste sur place.
- **Le compte :** toutes les pages en copie fixe pour cause de contenu, qu’elles aient été retouchées ou non. Les pages en repli technique (§2) n’en font pas partie : on ne les connaît qu’à la lecture.
- **La liste :** une ligne par page, son nom puis la raison.
  - « Un élément de cette page est flouté, masqué, remplacé ou supprimé. »
  - « Son code contient encore un texte masqué ou remplacé sur la page « Accueil ». » On nomme la page d’origine, **pas le texte** : il peut être sensible.
  - Chaque nom de page est un lien qui ouvre la page dans l’éditeur.
- **L’attente :** « Publier » n’est jamais bloqué. La ligne apparaît dès que la recherche est finie, en `role="status"`, sans faire bouger les boutons : elle se place au-dessus d’eux. Pendant la recherche, rien ne s’affiche. Si l’auteur publie avant la fin, la démo publiée reste correcte ; seul l’avis manque.

**Éditeur, bande des pages touchées par un autre** (validée, avec le nom de la page d’origine) :

- « Le code de cette page contient encore un texte masqué ou remplacé sur la page « Accueil » : la page s’affiche en copie fixe, sans menus ni onglets animés. Vos visiteurs verront la même chose. »
- Le « Pourquoi ? » est le même qu’au §8.
- Le nom de la page est un lien vers elle.
- Si une page a les deux causes, la bande du §8 passe en premier et celle-ci ne s’affiche pas.

## 10. Ligne groupée « tout garder / tout retirer » (§6), réponses au dev extension, 25/12

Correction du §6 : ces valeurs sont **remplacées** par des données fictives, pas floutées. On garde donc le vocabulaire de l'écran de vérification : « Garder » et « Retirer », statuts « Remplacée » et « Gardée ». Le mot « flouter » n'apparaît pas sur cette ligne.

- **a. Nom de la ligne :**
  - avec un en-tête : « 503 valeurs de la colonne « Name » » ;
  - sans en-tête : « 503 valeurs d'une même colonne de tableau » ;
  - sous le nom, en `text-muted`, le nombre de pages : « sur 5 pages », ou « sur cette page ».
- **b. Statut :** « Remplacées », ou « Gardées » après « Tout garder », ou « 12 gardées sur 503 » en cas de choix partiel.
- **c. Boutons :** « Tout garder » et « Tout retirer », le même vocabulaire que les lignes simples. Noms accessibles : « Tout garder : 503 valeurs de la colonne « Name » », et de même pour « Tout retirer ».
- **d. Valeurs une à une :** la ligne se déplie avec « Voir les 503 valeurs ». Dans une zone qui défile (320 px au plus), chaque valeur reprend la ligne simple, avec « Garder » ou « Retirer ». Le statut de la ligne groupée se met à jour (« 12 gardées sur 503 »).
- **e. Regroupement :** d'accord. On regroupe par en-tête identique sur toutes les pages de la capture, et le nombre de pages est dit en (a).
- **f. « Pourquoi ? » :** « Ces valeurs viennent de la même colonne d'un tableau. TutoClick les remplace par des données fictives, par précaution. Gardez-les seulement si ce sont des données d'exemple. »
- **g. Confirmation avant « Tout garder » :** oui, avec une fenêtre MODAL-01.
  - Titre : « Garder les 503 valeurs ? ».
  - Texte : « Elles seront envoyées et publiées telles quelles. Vérifiez qu'il s'agit de données d'exemple. ».
  - Boutons : « Annuler » et « Garder les 503 valeurs ».
  - « Tout retirer » ne demande pas de confirmation, puisqu'il revient à l'état sûr.
- **h. Seuil :** strictement plus de 20, donc à partir de 21 valeurs. En dessous, ce sont des lignes simples.

### 10 bis. Recette de d1a5442d, réponses aux écarts (25/12)

- **Conforme :**
  - le nom de la ligne, « sur cette page », et les statuts « 1 gardée sur 25 » et « Remplacées » ;
  - « Tout garder », la confirmation (titre, texte, boutons), et les valeurs masquées dans la liste (« C•••••• D••••• ») ;
  - le dépliage en lignes simples, et le compteur 51 / 50 remplacées / 1 gardée cohérent.
- **VR-10a (P2) :** en état partiel (« 1 gardée sur 25 »), seul « Tout garder » est proposé. Il faut aussi « Tout retirer ».
  - Règle : « Tout garder » s'affiche s'il reste au moins une valeur remplacée.
  - « Tout retirer » s'affiche s'il y a au moins une valeur gardée.
  - En état partiel, les deux s'affichent, « Tout retirer » en premier (l'action sûre).
- **Écart (1) :** une fois la ligne dépliée, le bouton devient « Masquer les 25 valeurs », avec le chevron vers le haut et `aria-expanded`.
- **Écart (2) :** d'accord sur le principe. Il faut un test automatique pour le cas sans en-tête (P3).
- **Écart (3), VR-10b (P3) :** le filtre cherche aussi dans les valeurs d'une colonne repliée. S'il en trouve, la ligne de colonne se déplie d'elle-même et ne montre que les valeurs trouvées : « 2 valeurs trouvées sur 25 ».
- **Écart (4) :** d'accord, le compteur compte les valeurs.
- **VR-10c (P3) :** la fenêtre de confirmation reprend le gabarit MODAL-01, avec son icône (Lucide `triangle-alert`, couleur d'avertissement).
- **A4, échec :** les textes sont conformes. Il faut un test pour « L'envoi s'est arrêté après 12 images sur 26. ».
- **Validation :** OK quand la CI de d1a5442d sera verte, sauf VR-10a, qui va dans le prochain lot.
- **Mise à jour du 25/12, sur bc906168 :**
  - VR-10a, VR-10b et les écarts (1) et (2) sont livrés. Le filtre cherche dans le texte masqué, jamais dans la vraie valeur : c'est voulu.
  - VR-10c est corrigé : la confirmation suit MODAL-01 en entier (composants.md §19). Dans la tuile de 40 px, l'icône `triangle-alert` est dans la couleur `text`. Il y a une croix Fermer, et le pied est teinté avec « Annuler » puis « Garder les 25 valeurs » en primaire. Le focus est sur « Annuler » à l'ouverture.
- **Images de bc906168, relues le 25/12 :**
  - VR-10a est conforme : en état partiel, « Tout retirer » vient d'abord, puis « Tout garder ».
  - Le bouton déplié dit « Masquer les 25 valeurs ».
  - Le filet de 1 px est permis.
  - La confirmation a son icône, mais pas encore le gabarit MODAL-01 complet (tuile, croix, pied teinté). C'est le prochain commit.
- **A4-b (envoi automatique) :**
  - les outils sont atténués, « Arrêter l'envoi » est présent, et la ligne d'aide est conforme ;
  - « Tout flouter sur cette capture » est atténué lui aussi. Son état inactif reste à vérifier par le test (aria-disabled).
- **Images de e8171392 :**
  - la zone dépliée est conforme : fond doux, retrait, aucun trait à gauche, et l'état partiel avec deux boutons ;
  - VR-10c reste ouvert : la confirmation n'a toujours que l'icône devant le titre, sans le gabarit MODAL-01. Ce n'est pas bloquant pour la validation du reste.
- **Validé sur e8171392 (CI verte, 15 succès, vérifiée par l'UX) :** A1 à A4, A2-b, A4-b, et la ligne de colonne (VR-10a, VR-10b, zone dépliée).
- **VR-10c** est livré sur b1b5d97d. La tuile suit `packages/ui` (choix du client du 24/11, noté dans composants.md §19.1). Il sera validé quand sa CI sera verte, après relecture des trois confirmations en clair et en sombre.
- **VR-10c, banc des confirmations sur 139883e3 (6 images, clair et sombre) : conforme.**
  - Même gabarit MODAL-01 partout : tuile `packages/ui`, titre, croix, filets, corps, pied teinté, puis « Annuler » et l'action à droite.
  - Tuiles : `triangle-alert` pour garder la colonne, `external-link` pour garder le lien, `trash-2` en danger pour supprimer.
  - La suppression a son bouton en danger, les deux autres leur bouton primaire.
  - Validation quand la CI de 139883e3 sera verte.
- **VR-10c validé sur 17301b38 :** CI verte (15 succès), vérifiée par l'UX le 25/12 à 20 h 36 UTC. Le code de l'extension est identique à a9bd4bbb, avec main fusionné. La ligne de colonne (vivant-repli §10) est close.

## 11. Page vivante vide ou cassée dans le lecteur (854af07d, 25/12)

- **Règle :** si la page vivante reste vide, s'efface, reste invisible, montre une erreur, ou se vide après un clic, le lecteur affiche la copie fixe avec la ligne du §3. Il n'y a jamais d'écran blanc, ni de nouveau texte.
- **Décision du chef, prise avec le dev :** la page vivante ne va plus chercher de scripts sur le site d'origine. Si un clic attend un script absent, ou si un bouton reste sans effet faute de script, la copie fixe prend la place environ 1,5 s après, avec la même ligne.
- **Accessibilité :**
  - la ligne est annoncée une seule fois par visite (role=status), puis reste visible sans être réannoncée ;
  - le focus reste dans la page ;
  - le visiteur reste sur la même étape.
- **Recette locale :** e2e/vivant-vide, 38 contrôles passent en clair et en sombre (cas 1 à 10, avec des témoins qui restent vivants). Le test ne produit pas d'images.
- **Validation :** quand la CI de 854af07d sera verte.
- **Recette de 1c34ca6e (captures avant et après, clair et sombre) :**
  - e2e/vivant-vide passe ses 43 contrôles dans les deux thèmes ;
  - cas 5 et 8 : l'écran d'après garde la page en place, sans blanc. La ligne du §3 apparaît sous la scène, et rien ne saute ;
  - les témoins du cas 10 restent vivants.
  - **VR-11a (P3) :** en copie fixe, le bouton « Zones cliquables 0 » apparaît à côté de la ligne. Avec 0 zone, il n'apporte rien et intrigue. Il faut le masquer quand le nombre est 0.
  - **Validation :** quand la CI de 1c34ca6e sera verte.
- **§11 validé sur bb856c3a** (CI verte, 15 succès, 26/12 à 1 h 25 UTC), avec VR-11a.

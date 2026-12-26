# Passage « premier visiteur sur téléphone » — 26 décembre 2026

Demande du chef, dans la ligne « améliorer l'UI/UX » du propriétaire. Un premier visiteur, sur téléphone, ouvre un lien partagé. Il suit une démo d'images, avec un formulaire de leads et un quiz, puis une démo HTML. On regarde aussi la fin de démo, l'appel à l'action et une connexion lente ou coupée.

## Méthode

- Code : `claude/dev-mvp` à 500c4c65. Lecteur sur 5174, réponses du serveur simulées, données fictives (`visiteur@example.com`, Acme).
- Écran : 390 × 844, tactile, en clair et en sombre.
- Parcours :
  - lien `#/l/…` : démo d'images de 6 étapes, formulaire à l'étape 3, quiz de 2 questions ;
  - démo HTML guidée de 2 étapes, avec un appel à l'action ;
  - ouverture lente : 6 s pour la démo, 5 s pour l'image ;
  - connexion coupée.

Planches :

- `planche-html-et-connexion.png` : démo HTML, attente en clair et en sombre, image lente, hors ligne.
- `planche-formulaire-quiz-fin.png` : formulaire en clair et en sombre, quiz en clair et en sombre, fin de la démo HTML, hors ligne en sombre.

## Ce qui est conforme

- **Démo d'images.**
  - L'image est cadrée sur l'élément, et la bulle est en bas, entière.
  - « Suivant » est bien à portée du pouce, avec le compteur « 1 / 6 ».
  - « Voir tout l'écran » est présent.
- **Formulaire de leads.**
  - Il s'ouvre en feuille basse : titre, une phrase, « E‑mail professionnel * » et le consentement.
  - Le texte « Données traitées par … Politique de confidentialité » est présent.
  - Le bouton « Continuer » est à portée, et le focus est dans le champ.
- **Quiz.**
  - On voit « Question 1 sur 2 » et le seuil.
  - La correction est claire (« Votre réponse », « Bonne réponse »), avec l'explication.
  - Le bouton pleine largeur est en bas de la carte.
- **Fin de démo.**
  - « Tutoriel terminé » est suivi d'une phrase.
  - L'appel à l'action est le bouton principal (« Demander un essai », avec l'icône de lien externe).
  - Viennent ensuite « Recommencer » et « Revoir la dernière étape ».
- **Connexion coupée.** On lit « Connexion impossible », la cause et quoi faire, avec « Réessayer ». C'est correct en clair et en sombre.

## Liste priorisée pour le dev principal

### P1

**VT-01 — La démo HTML est illisible sur téléphone.**

- **Ce qu'on voit.** La page est rendue en 1280 px, puis réduite à la largeur de l'écran, soit environ 0,28. Le texte fait 4 à 5 px, et le bouton visé (« Exporter ») est un trait de quelques pixels.
- **Les écarts avec la démo d'images.**
  - Le cadre ne prend que le tiers haut de l'écran, avec un grand vide jusqu'à la bulle.
  - Il n'y a pas de « Voir tout l'écran ».
  - La démo d'images, elle, cadre l'élément montré au centre (LM‑02).
- **Ce qu'il faut sous 768 px**, le même principe que LM‑02 :
  - **Cadrage sur l'élément visé.** On agrandit la page pour que l'élément visé (`sel` du hotspot, sinon sa zone x/y/w/h) occupe au moins 40 % de la largeur. Le zoom est plafonné à 1 : jamais plus grand que la page réelle. L'élément est centré dans la place libre entre l'en-tête et la bulle.
  - **Hauteur.** Le cadre prend toute la hauteur libre jusqu'à la bulle, comme pour les images.
  - **Sans élément visé** (étape de lecture) : on cadre le haut de la page au zoom 0,5, et la page défile dans le cadre.
  - **« Voir tout l'écran »** est présent, comme pour les images. Il montre la page entière, et on peut la zoomer avec deux doigts.
  - **Défilement.** Les gestes dans le cadre font défiler la page. Ils ne changent pas d'étape.
- **Recette.** Démo HTML à 390 px, en clair et en sombre :
  - le texte de l'élément visé fait au moins 12 px à l'écran, l'élément est entier et au centre de la place libre ;
  - pas de défilement horizontal du lecteur ;
  - « Voir tout l'écran » est présent.

### P2

**VT-02 — Connexion lente : un écran d'attente qui ressemble au lecteur.**

- **Ouverture.** Aujourd'hui, on ne voit que « Chargement de la démo… » au milieu d'un écran vide. En sombre, cet écran est clair : on a un éclair blanc avant le lecteur sombre.
  - À faire : un squelette du lecteur (bande d'en-tête, cadre, bulle grisés, sans animation si `prefers-reduced-motion`).
  - Il doit être dans le thème du visiteur dès la première image : le fond vient de `prefers-color-scheme` dans le CSS posé dans le HTML, pas du JS.
  - Après 8 s, une ligne s'ajoute sous le squelette : « La connexion est lente. La démo arrive. »
- **Image lente.** Aujourd'hui, la bulle et le point pulsant s'affichent sur un cadre blanc vide, et le point montre un endroit qui n'existe pas encore.
  - À faire : un fond grisé dans le cadre tant que l'image n'est pas décodée.
  - Le point et le contour n'apparaissent qu'avec l'image. La bulle peut s'afficher tout de suite.
- **Recette.** Démo retardée de 6 s, image de 5 s, en clair et en sombre :
  - pas d'écran clair en sombre ;
  - la phrase « connexion lente » apparaît après 8 s ;
  - aucun point sur un cadre vide.

**VT-03 — Thème sombre : les surfaces du lecteur restent blanches.**

- **Ce qu'on voit.** En sombre, l'en-tête, le fond et la feuille « Connexion impossible » sont sombres. Mais la feuille du formulaire, la carte du quiz et la feuille de fin restent blanches sur fond noir.
- **À faire.** Ces surfaces suivent le thème sombre, comme la feuille d'erreur.
- **Ce qui ne change pas.** La bulle de l'étape garde les couleurs choisies par l'auteur. C'est son thème, pas celui du lecteur.
- **Recette.** Formulaire, quiz et fin en sombre, avec un contraste AA (axe à 0) et pas de surface blanche, sauf la bulle quand l'auteur l'a choisie claire.

**VT-04 — En-tête : l'appel à l'action devient une icône seule.**

- **Ce qu'on voit.** Sur téléphone, le bouton prune en haut à droite ne montre qu'une icône de lien externe. Le visiteur ne sait pas ce qu'il fait : le `title` ne se voit pas au doigt.
- **À faire sous 480 px.**
  - Pendant les étapes, l'appel à l'action n'est pas dans l'en-tête. Il reste à la fin, où il est bien posé.
  - Si l'auteur l'a voulu visible pendant toute la démo (réglage existant, s'il y en a un), on garde son libellé en texte, coupé à une ligne, avec l'icône à la suite.
- **Recette.** À 390 px, aucun bouton d'en-tête sans texte visible, à part l'information (i), qui porte un nom accessible.

### P3

**VT-05 — Quiz à 390 px : le repère « Bonne réponse » serre la réponse.**
« Avec « + Ajouter » » passe sur deux lignes, et le « » » se retrouve seul. Sous 480 px, le repère (« Bonne réponse », « Votre réponse ») passe sous le libellé, aligné à gauche. Le libellé garde toute la largeur.

**VT-06 — Guillemets sans espace visible.**
Dans « Vous avez parcouru les 2 étapes de «Découvrir le tableau de bord» », l'espace fine insécable (U+202F) ne se voit pas avec la police du lecteur. On voit le même défaut dans l'application (« Supprimer «Acme» ? »). À faire : utiliser l'espace insécable U+00A0, ou vérifier que la police a la glyphe U+202F avec une chasse. Une seule correction dans les deux textes `i18n` qui servent ce motif, puis un test qui mesure la largeur de l'espace.

## Non couvert dans ce passage

- Démo vidéo et Sandbox sur téléphone.
- Paysage (déjà traité en LM‑01).
- Formulaire avec plusieurs champs et clavier ouvert.

À faire dans un prochain passage si le chef le souhaite.

## Suite du passage : vidéo, Sandbox, formulaire à plusieurs champs (26/12, demande du chef)

Même méthode : 390 × 844, tactile, en clair et en sombre. Pour simuler le clavier ouvert, la fenêtre passe à 500 px de haut une fois le champ sélectionné. Planche : `planche-video-sandbox-formulaire.png`.

### Ce qui est conforme

- **Vidéo.** Les commandes sont lisibles et à portée : lecture, temps, barre, sous-titres, son, plein écran.
- **Sandbox.** « Pages clés vues : 1 sur 2 » et « Zones cliquables » sont lisibles.
- **Formulaire à 5 champs.**
  - La feuille tient sur l'écran, avec « Passer » et « Continuer » en bas.
  - Avec le clavier ouvert, la feuille passe en plein écran et le champ actif reste visible.
  - Les types sont justes (`email`, `tel`), avec l'autocomplétion de l'e-mail, du téléphone et de l'entreprise.

### À ajouter à la liste

**VT-01-b (P1, avec VT-01) — Sandbox sur téléphone : rien n'est touchable.**
La page de 1280 px est réduite à environ 0,28, comme la démo HTML. Les liens du menu font 2 à 3 px de haut : le visiteur ne peut pas explorer.
À faire sous 768 px :
- **Zoom.** La page s'ouvre au zoom 0,5, cadrée en haut à gauche, sur toute la hauteur libre.
- **Gestes.** On la déplace dans les deux sens au doigt, et on peut la zoomer avec deux doigts entre 0,3 et 1.
- **Zones cliquables.** Le bouton « Zones cliquables » les entoure à ce zoom.
- **Recette.** Un lien du menu fait au moins 24 px de haut à l'écran, et un toucher dessus change de page.

**VT-07 (P2) — Vidéo : la pause d'étape cache toute la vidéo.**
Sur téléphone, la vidéo ne fait que 180 px de haut. La carte « Pause 1 sur 1 · Le formulaire » se pose dessus et la couvre entièrement, sous-titres et « Activer le son » compris. Le reste de l'écran est vide.
À faire sous 768 px :
- **La carte de pause.** Elle passe sous la vidéo, en feuille basse, comme la bulle des étapes d'images : titre, texte, « Continuer ».
- **La vidéo.** Elle reste visible, arrêtée sur l'image de la pause, et prend la hauteur libre au-dessus de la feuille.
- **Recette.** À la pause, la vidéo et la carte sont visibles en entier, sans se chevaucher. « Continuer » reprend la lecture.

**VT-08 (P2) — Formulaire : erreurs du navigateur, en anglais ici, et une à la fois.**
À l'envoi, le formulaire laisse le navigateur afficher sa bulle (« Please fill out this field. » dans notre navigateur de test). La bulle ne vise qu'un seul champ, ne suit pas le thème et disparaît seule.
À faire :
- **Validation.** `noValidate` sur le formulaire, puis nos propres messages sous chaque champ en faute, en rouge d'erreur, liés par `aria-describedby`, avec `aria-invalid`.
- **Textes.** Champ obligatoire vide : « Indiquez votre prénom. » (le libellé du champ en minuscules : « Indiquez votre entreprise. »). E-mail mal formé : « Cette adresse e‑mail n'est pas valide. »
- **Focus.** Le focus va au premier champ en faute. Un message court annonce le nombre d'erreurs : « 2 champs à compléter ».
- **Effacement.** Le message d'un champ s'efface dès qu'il est corrigé.
- **Recette.** En 390 px, en clair et en sombre : envoyer vide, puis avec une adresse mal formée. Axe à 0.

**VT-09 (P3) — Formulaire avec le clavier ouvert.**
- **Touche du clavier.** `enterkeyhint="next"` sur chaque champ, et `"send"` sur le dernier. « Entrée » passe au champ suivant ; sur le dernier, elle envoie.
- **Autocomplétion.** `autocomplete="given-name"` pour Prénom et `"organization-title"` pour Poste. Aujourd'hui c'est `on` : le téléphone ne propose rien. Le choix se fait par le libellé (Prénom, Nom, Poste, Fonction), sinon on garde `on`.
- **Bouton d'envoi.** Avec le clavier ouvert, « Continuer » reste dans la feuille, sous le dernier champ. C'est accepté avec « Entrée » ci-dessus. Pas de barre fixe au-dessus du clavier : elle masquerait le champ sur les petits écrans.

Rappel : en sombre, la feuille du formulaire reste blanche (VT-03).

## Recette de VT-01 à VT-09 — a699c2a0 (26/12)

Tests visiteur-telephone, visiteur-attente et visiteur-surfaces : tous verts en clair et en sombre. Captures relues : 19 en clair, 19 en sombre.

- **VT-01 et VT-01-b, conformes.**
  - Démo HTML : l'élément visé est lisible et entier (« Exporter », « Nouveau rendez-vous »). Le cadre prend la hauteur libre, avec « Voir tout l'écran » et « Agrandir autour du point ».
  - Sandbox : il s'ouvre au zoom 0,5, et le menu est touchable.
  - Choix du dev acceptés :
    - le seuil est 639 px, celui des captures sur téléphone ;
    - un élément au bord de la page reste au bord ;
    - un élément plus large que l'écran garde le zoom 0,5 et montre son début.
- **VT-02, conforme.**
  - Le squelette du lecteur est dans le thème dès la première image (pas d'éclair clair en sombre). « La connexion est lente. La démo arrive. » s'affiche après 8 s.
  - L'image en cours de chargement est grisée, sans point ni contour. Le point et le contour attendent aussi l'image au changement d'étape : c'est bien.
  - Le Centre et la page publique montrent seulement le fond : accepté.
- **VT-03, conforme.** Le formulaire, le quiz, la fin, l'étape de texte, la liste des étapes et la barre de la vidéo passent en sombre. La bulle et la carte de pause gardent le thème de l'auteur. Une démo aux couleurs du client garde ses couleurs partout : accepté.
- **VT-04, conforme, avec une décision.** À 390 px, l'en-tête n'a plus l'appel à l'action pendant les étapes. Le Sandbox, qui n'a pas d'écran de fin, le garde avec son texte coupé sur une ligne : accepté.
  - Le bouton Glossaire reste une icône seule à 390 px, comme dans la spec §6. La recette de VT-04 se lit donc ainsi : « aucun bouton qui mène hors de la démo sans texte visible ; (i) et Glossaire, qui restent dans la démo, portent un nom accessible ».
- **VT-05, conforme.** Le repère « Bonne réponse » ou « Votre réponse » est sous le libellé.
- **VT-06, conforme.** On lit « Créer une fiche » avec une espace fine visible. La police d'un seul caractère (304 octets) est acceptée. L'espace élargie devant ; ! et ? suit la règle typographique.
- **VT-07, conforme.** La carte de pause est sous la vidéo, et la vidéo reste visible.
- **VT-08, conforme.**
  - Les messages s'affichent sous chaque champ : « Indiquez votre prénom. », « Cette adresse e‑mail n'est pas valide. », « Cochez cette case pour continuer. ».
  - Choix du dev acceptés : « Complétez ce champ. » pour un libellé en forme de question, et le consentement compté dans le nombre de champs à compléter.
- **VT-09, accepté.** « Entrée » passe au champ suivant, aussi sur ordinateur. « Nom » seul propose le nom complet.

**Validé sur 81b7cea8 :** CI verte (15 réussis, 1 ignoré), vérifiée par l'UX le 26/12 à 9 h 33 UTC. Le rouge de a699c2a0 et de 4bc3e8a9 venait d'un test d'extension instable, corrigé entre-temps. VT-01 à VT-09 sont clos.

# Extension : page quittée avant la fin de sa copie (HTML et Sandbox) — textes UX

- **Date :** 25/12/2026.
- **Décision du chef :** on ne retient pas le clic de l’auteur, pour ne pas modifier le site capturé. En contrepartie, l’auteur doit savoir clairement, à l’étape concernée, qu’une page manque.

## Ton et règle

- **Ton :** attention (ambre, icône `triangle-alert`), comme « Page trop lourde ».
- **Rien n’est bloqué :** on informe seulement, et l’envoi reste possible.
- **Adresse de la page manquante :** on la montre, réduite au domaine et au chemin, sans paramètres. Elle passe par le même masquage que les autres adresses (`safeUrl`) et elle est coupée à 48 caractères avec « … ». Elle aide l’auteur à retrouver la page.

## 1. Barre de capture, à l’arrivée sur la page suivante

Carte d’alerte, même forme que « La dernière étape n’a pas été capturée ». Elle reste jusqu’à « Compris ».

- **Titre :** « La page précédente n’a pas été copiée »
- **Texte :** « Vous avez cliqué avant la fin de la copie. Pour l’ajouter, revenez-y et attendez la fin de la copie avant de cliquer. »
- **Ligne d’adresse,** en `text-muted` : « app.example.com/clients »
- **Bouton :** « Compris »
- **Annonce :** `role="alert"`, une seule fois.

## 2. Écran « Vérifier avant l’envoi »

- **(a) Bilan en haut :** « 1 page n’a pas été copiée » ; au pluriel, « 3 pages n’ont pas été copiées ». Ton attention.
- **(b) Ligne de la page qui suit le manque,** dans « Pages copiées » :
  - **Statut :** « Une page manque juste avant »
  - **Explication :** « La page ouverte juste avant celle-ci n’a pas été copiée, car le clic a eu lieu avant la fin de la copie. Pour l’ajouter, refaites ce passage et attendez la fin de la copie. »
  - **Adresse :** « Page manquante : app.example.com/clients »

## Recette du 25/12 — 57090eff (claude/dev-extension)

- **Test :** `html-attente-donnees` donne 13 ok. Textes lus par le test, conformes : la carte de la barre (`role="alert"`, adresse, « Compris »), le bilan « 1 page n’a pas été copiée », le statut « Une page manque juste avant » et l’adresse dans « Pourquoi ? ».
- **Écart accepté :** la carte apparaît à la fin de la copie de la page suivante, pas dès l’arrivée. Pendant la copie, la barre affiche « Capture de la page… » ; une carte par-dessus brouillerait les deux messages.
- **Pas encore vu en image :** le dev ajoute les deux états (carte de la barre, ligne de l’écran de vérification) à son banc de captures, en clair et en sombre.
- **Texte ajouté, « scripts gardés et rejoués » :** cette phrase est fausse quand une page part sans version vivante.
  - Si toutes les pages ont leur version vivante : texte actuel.
  - Sinon : « Scripts gardés pour 3 pages sur 4 : les autres s’afficheront telles qu’à la capture. »
  - Si aucune page n’a de version vivante : « Les pages s’afficheront telles qu’à la capture. »

## Recette du rendu — 0f98a917 (banc `e2e/banc/page-non-copiee-captures.cjs`, clair et sombre)

- **Barre :**
  - carte « La page précédente n’a pas été copiée » : texte conforme ;
  - adresse sur une ligne, largeur adaptée au texte ;
  - lisible dans les deux thèmes.
- **Vérification :**
  - « 1 page n’a pas été copiée » sous « Pages copiées » ;
  - statut « Une page manque juste avant » non coupé ;
  - « Pourquoi ? » ouvert, avec le texte et l’adresse de la page manquante ;
  - contrastes corrects en clair et en sombre.
- **PNC-01 (P3), à corriger :** dans la carte de la barre, l’icône d’alerte est posée dans un bloc gris de 72 × 44 px, celui de la vignette. Sans vignette, ce bloc paraît vide et cassé.
  - Attendu : l’icône seule, 20 px, dans la couleur d’avertissement, alignée sur le titre, sans bloc gris. Le bloc reste réservé aux cartes qui ont une vraie vignette.
- **Validation :** OK sous réserve de PNC-01. La validation finale attend que la CI de la branche soit verte.
- **Case des scripts :**
  - la forme du dev est acceptée : le nombre reste devant (« 10 scripts · gardés pour 3 pages sur 4 : les autres s’afficheront telles qu’à la capture ») ;
  - **PNC-02 (P2) :** avec 0 script, le banc montre « gardés et rejoués : menus et onglets réagissent comme sur le site ». Ce texte est faux. Attendu : « les pages s’afficheront telles qu’à la capture », couvert par un test automatique ;
  - **PNC-03 (P3) :** pendant le calcul (environ 0,3 s), aucun texte provisoire. Le sous-texte reste vide, à hauteur réservée, sans annonce aux lecteurs d’écran.
- **Contrôle sur eb116332, avec le banc :**
  - **PNC-01 : corrigé.** L'icône est seule et alignée sur le titre, en clair comme en sombre.
  - **PNC-02 : corrigé.** Avec 0 script, la case dit « les pages s'afficheront telles qu'à la capture ».
  - **PNC-03 :** à confirmer par le test du dev.
  - **Règle étendue :** une carte de la barre sans vraie vignette montre l'icône seule, jamais un bloc gris vide. Cela vaut pour « étape non capturée » et pour les autres cartes.
  - **Validation finale :** quand la CI d'eb116332 sera verte.
- **Validé sur eb116332 :** CI verte (tous les contrôles passent ; l'instantané des styles est sauté, comme d'habitude). PNC-01, PNC-02 et PNC-03 sont clos. Reste, en P3, la règle des vignettes à étendre aux autres cartes de la barre.

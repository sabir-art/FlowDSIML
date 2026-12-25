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

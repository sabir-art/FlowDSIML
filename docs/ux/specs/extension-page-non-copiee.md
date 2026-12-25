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

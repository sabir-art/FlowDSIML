# Carte de partage générique (Teams, Slack, WhatsApp) — décision UX du 24/12/2026

Cette carte vaut pour tous les liens du lecteur : démos, centre de formation et pages publiques. Elle est la même pour tous les espaces.

## Textes

- **Titre (`og:title`) :** « Parcours interactif ».
  - Je ne retiens pas « Démo interactive » : le mot ne convient pas au centre de formation.
  - « Parcours » couvre les trois cas.
- **Phrase (`og:description`, 61 caractères) :** « Ouvrez le lien pour le suivre à votre rythme, étape par étape. »
- **Texte de l’image (`og:image:alt`) :** « Aperçu d’une page avec une bulle d’étape ».
- **`og:site_name` :** absent, car certains espaces ont retiré la marque.

## Image

- Fichier : `carte.svg`. Rendu de contrôle : `carte.png`, 1200 × 630.
- L’image ne contient ni marque, ni nom de client, ni texte. Le titre et la phrase sont dans la carte de la messagerie, et un texte dans l’image ne se lit pas en petit.
- Elle est en gris neutres, sans la couleur primaire de la marque. Elle montre une fenêtre, un bouton ciblé, une bulle d’étape et un curseur.
- Le sujet est au centre : WhatsApp recadre en carré, et la fenêtre reste lisible dans un carré de 630 px centré.
- Le dev fabrique le PNG à partir du SVG, tel quel, et l’optimise : moins de 100 Ko, `og:image:width` 1200 et `og:image:height` 630.

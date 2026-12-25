# Passage d'un auteur régulier : l'extension (0.4.7, c4c0d27a)

Les 4 points sont remontés par le dev extension et arbitrés par l'UX le 2026-12-25. Les textes sont prêts à copier.

## A1 — P2 — « La dernière étape n'a pas été capturée » après un lien

- **Cas :** la page est partie avant l'image (lien cliqué, ou limite de 2 images par seconde). L'auteur est déjà sur la page suivante.
- **Carte propre à ce cas :**
  - titre inchangé : « La dernière étape n'a pas été capturée » ;
  - texte : « La page a changé avant l'image. Revenez à la page précédente et refaites le clic. » ;
  - dessous, l'adresse de la page précédente sur une ligne, avec des points de suspension si elle est trop longue, comme pour la page non copiée ;
  - bouton : « Compris ».
- **Les autres cas** gardent « Refaites le clic. ».
- **Règles reprises :** icône seule, une seule carte à la fois (CB-01), et bouton sous le texte en barre réduite (CB-02).

## A2 — P2 — Espace actif invisible dans le popup

- **Attendu :** avec 2 espaces ou plus, l'accueil du popup montre sous l'en-tête une ligne « Espace : Acme », avec l'icône Lucide `building-2`.
  - La ligne est un bouton. Il ouvre le choix de l'espace, comme le menu « ⋯ ».
  - Son nom accessible est « Espace actif : Acme. Changer d'espace ».
- **Avec un seul espace :** pas de ligne.
- **Nom long :** une ligne, avec points de suspension, comme en A3.

## A3 — P3 — Noms d'espace longs dans le menu « ⋯ »

- **Attendu :**
  - le nom tient sur une ligne, avec des points de suspension ;
  - le nom complet est donné en infobulle et dans le nom accessible.
- **Liste de 240 px :** d'accord sur la hauteur. Elle doit laisser voir la moitié du 5ᵉ espace, pour montrer qu'elle défile. Ajuste la hauteur à la ligne près si besoin.

## A4 — P2 — Textes faux pendant l'envoi automatique

- **Attendu :** dès que l'envoi automatique commence, les deux phrases « rien n'a encore quitté votre navigateur » et « aucune image n'est envoyée avant votre validation » disparaissent.
- **Elles sont remplacées par :** « Aucune donnée personnelle repérée : l'envoi a commencé. » Le bouton de progression « Envoi 12 sur 26… » reste.
- **Après l'envoi :** le texte de fin habituel.
- **Principe :** un texte ne décrit jamais un état passé ou futur comme s'il était actuel.

## Banc

Oui, avec une image par cas, en clair et en sombre :
- A1 : ajouter la carte « page changée » au banc des cartes de la barre ;
- A2 et A3 : ajouter « 12 espaces » et « nom long » au banc du popup ;
- A4 : une image de l'onglet de vérification pendant l'envoi automatique.

## Compléments du 25/12 (livraison 7533355a)

- **A1, application à page unique :** même carte quand l'adresse a changé avant l'image.
- **A4, envoi automatique en échec :** le bandeau « l'envoi a commencé » est retiré.
  - Il est remplacé par « L'envoi s'est arrêté. Rien d'autre n'a été envoyé après l'erreur. », puis l'erreur et « Réessayer ».
  - Si une partie est déjà envoyée, le texte devient « L'envoi s'est arrêté après 12 images sur 26. », puis l'erreur et « Réessayer ».

## Recette de 7533355a (bancs : cartes 24 images, popup 112, envoi automatique 2)

- **A1 : conforme.**
  - La carte « La page a changé avant l'image. Revenez à la page précédente et refaites le clic. » s'affiche avec l'adresse.
  - En barre réduite, le bouton passe sous le texte.
  - C'est bon en clair et en sombre.
  - L'image 3 garde bien « Refaites le clic. ».
- **A2 : conforme.**
  - La ligne « Espace : Acme » est présente, et un nom long est coupé.
  - **A2-b (P3) :** la ligne ressemble à du texte simple. Ajouter l'icône Lucide `chevron-down` après le nom, pour montrer qu'elle s'ouvre.
- **A3 : conforme.**
  - Les noms sont sur une ligne, avec points de suspension.
  - Le 5ᵉ espace est à moitié visible.
  - L'espace sans droit de capture est grisé, avec sa raison.
- **A4 : texte conforme.** Le bandeau dit « Aucune donnée personnelle repérée : l'envoi a commencé. », et le bouton « Envoi 0 sur 3… ».
  - **A4-b (P2) :** pendant l'envoi, les outils restent actifs (« Tout flouter sur cette capture », « Glissez sur la capture pour ajouter une zone », les modes Page, Élément et Zone). L'auteur peut croire que sa modification sera envoyée.
  - Attendu, dès le début de l'envoi automatique :
    - ces outils sont inactifs, avec `aria-disabled` ;
    - la ligne d'aide devient « L'envoi est en cours : les captures ne peuvent plus être modifiées ici. Vous pourrez les reprendre dans l'éditeur. » ;
    - « Annuler la capture » devient « Arrêter l'envoi ».
- **Validation :** A1, A2 et A3 sont OK quand la CI de 7533355a sera verte. A4 attend A4-b.

## A4-b, arrêt voulu de l'envoi (3954b11b), décisions du 25/12

- Textes du dev validés :
  - « Vous avez arrêté l'envoi après 1 image sur 3. » ;
  - « Vous avez arrêté l'envoi. Rien n'a été envoyé. ».
- Après un arrêt voulu, le bouton dit « Reprendre l'envoi ». « Réessayer » reste réservé à l'échec.
- Les outils restent inactifs dès qu'au moins une image est partie. Si rien n'a été envoyé, l'écran revient à son état normal : « Envoyer », « Annuler la capture » et les outils actifs.
- Un arrêt demandé pendant la dernière image laisse l'envoi se terminer normalement.
- Le singulier est accordé (« 1 image sur 26 »).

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

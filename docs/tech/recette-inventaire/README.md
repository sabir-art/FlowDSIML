# Recette de l'inventaire UX du 01/12 : captures de l'application

Chaque image met côte à côte la maquette de la spec (à gauche) et l'application (à droite), à 1 440 px, en thème
clair, sur le faux Supabase et des données fictives.

| Écart de l'inventaire | Capture | Ce qu'on y voit |
| --- | --- | --- |
| L46 : titre de la page personnalisée sans « + Variable » | `01-l46-titre-page-personnalisee.png` | champ sur une ligne de la maquette L46 ; dans l'app, le titre de la page personnalisée avec « Variable » et la pastille, et l'aperçu calculé |
| L65 §3 : pastille d'accès dans l'en-tête d'Intégrer, Liens personnalisés et Page de la démo | `02-l65-bandeau-acces.png` | bandeau d'accès de la planche (Lien) ; dans l'app, le même bandeau en tête d'Intégrer, et plus de pastille dans l'en-tête |
| Retours 24/11 §3.1 : « Médiathèque » au lieu de « Choisir dans la médiathèque » (logo de Design) | `03-retours-2411-logo-mediatheque.png` | panneau Design, Logo et mention, sans logo : « Importer… » et « Choisir dans la médiathèque », libellé entier (pas de maquette du bloc : la spec fixe le texte) |
| Retours 24/11 (2e série) §0 et §1 : « Exporter (PDF, GIF) » encore dans les menus ⋯ | `docs/tech/conformite/L15-0*.png` (refaites) | l'export s'ouvre par Partager › Exporter : la fenêtre d'export est au-dessus de l'éditeur |
| Recette lot 1 : Suite du parcours | `04-l46-suite-du-parcours.png` | « Si » suivi de la variable en pastille, par son libellé du catalogue « Nom de l’entreprise », entier |
| Recette lot 1 : Assistant | `05-l46-assistant.png` | texte barré avec la variable en pastille |
| Recette lot 1 : Réglages › Variables | `06-l46-reglages-variables.png` | résumé en nombre de variables |
| Recette lot 1 : Rechercher et remplacer | `07-l46-rechercher-remplacer.png` | recherche « entreprise » : la variable trouvée en pastille surlignée en entier, portée « Tout le texte », « Tout remplacer (0) », aide avec « Prénom du visiteur » |
| L12 : raccourci Z | `08-l12-raccourcis-z.png` | fenêtre des raccourcis : « Outil zoom » Z dans Canevas, note « (H, B, Z, ?) inactifs pendant la saisie » |
| L12 : outil « Flou ou masque » | `09-l12-z-zoom-rail-flou-ou-masque.png` | Z a ouvert le panneau Zoom (bouton du rail enfoncé) ; infobulle « Flou ou masque » avec la touche B ; titre « Zoom » sans anneau |
| L48-B : QuotaDialog sur l'ancien gabarit | `10-l48b-limite-atteinte.png` | avant (`.dialog`), après sur `Modal` (MODAL-01 : tuile d'icône, titre, Fermer, pied teinté), en clair et en sombre ; « Demander plus à la DSI » n'apparaît qu'avec un lien de support (absent des données fictives) |
| L48-B : lien de support et quota mensuel | `11-l48b-limite-atteinte-dsi-et-mensuel.png` | « Voir l'utilisation » en secondaire puis « Demander plus à la DSI » en principal, à droite ; quota IA du mois : « Assistance IA : 16 sur 500 requêtes » et « Disponible à nouveau le 1er décembre. » |
| MOTION-01 : le panneau d'outil disparaissait d'un coup | `12-motion-01-sortie-panneau.png` | panneau ouvert ; sortie en cours (glisse de 16 px et s'estompe, 240 ms ease-exit, pendant que la scène s'agrandit) ; fermé |

Captures 01 et 02 refaites le 02/12 : pastille « { } » et « + Variable » ; aide du bandeau sans point final.
Captures 04 et 07 refaites le 02/12 (contre-recette) : libellé du catalogue, pastille surlignée, portée non tronquée.
Captures 08 et 09 refaites le 02/12 (recette L12) : infobulle « B », titre sans anneau ; on y voit aussi « Afficher « Précédent » ? » sur une ligne et « { } » dans le champ Nom.

# Recette du 12/12 : sécurité des liens (§1 bis, lot 1) et popup A (partiel)

## Lot 1, sécurité des liens

- Branche claude/dev-mvp, commits 5e46b5a7..4dfa8137, testés au commit 4dfa8137.
- App locale avec `VITE_AGENT=1`, faux backend, données fictives.
- e2e `agent-injection` : 24/24 en clair et en sombre.

**Verdict : OK.**

- La fenêtre « Ajouter ce lien au bouton ? » est conforme à la maquette `lien-inconnu.html`, en clair et en sombre :
  - la tuile, le corps du message et la ligne d'origine ;
  - l'adresse en chasse fixe, sur fond creusé, avec le domaine en gras et sans lien cliquable ;
  - le bouton « Copier l’adresse » ;
  - la ligne « Adresse réelle : xn--… » pour un nom international ;
  - le focus sur Annuler, et Échap qui vaut Annuler.
- Les cartes sont conformes : « À confirmer · Bouton d’action · Ajouter un lien », puis « Lien ajouté · domaine » avec « Confirmée par vous », ou « Annulée par vous », barrée, avec « Aucun lien n’a été ajouté. ».
- Une adresse tapée par la personne passe sans fenêtre. La fenêtre s'ouvre aussi en mode Appliquer.
- 390 px : l'éditeur n'existe pas à cette largeur. Le dev a vérifié à 1 024 px, et la fenêtre ne déborde pas.
- « Une fenêtre par adresse » : chaque appel à `set_cta` porte une seule adresse et a sa propre fenêtre de classe C. Le cas de plusieurs adresses dans un même appel n'arrivera qu'avec les liens Markdown (§1 bis, 1f380e52), qui ne sont pas encore livrés.
- J'accepte les textes ajoutés hors spec : « Adresse copiée » (annonce d'état) et « Texte de l’étape » (origine).

## Lot 3, popup A (partiel)

- Commits 18bfa971..5e46b5a7.
- e2e `popup` en clair et en sombre : tous les contrôles sont au vert. Le compte de 153 inclut une étape de capture d'écran que j'ai ajoutée.

**Verdict : OK.**

- Quand l'engrenage est enfoncé et reçoit le focus, il a un anneau extérieur de 2 px, décalé de 2 px. Il n'a pas de trait intérieur et garde son fond gris. L'anneau n'est pas coupé (`engrenage-focus-*.png`).
- Échap dans les Réglages ramène à l'accueil, la popup reste ouverte et le focus revient sur l'engrenage.

# Recette UX après coup — main 12897c16 (carte de partage, VC-01, popup 0.4.4)

- **Date :** 24/12/2026.
- **Demande du chef :** recette après intégration. Le paquet 0.4.4 part au propriétaire après la recette du popup.
- **Banc :** données fictives, faux serveur, aucune vraie clé.

## Verdict

- **Carte de partage :** OK.
- **VC-01 :** OK.
- **Popup 0.4.4 :** OK sur le fond, avec **1 P2** à corriger avant d’envoyer le paquet. C’est un petit changement de style.

## Carte de partage

- Les balises du lecteur construit, avec une origine fictive, sont conformes à la décision (`docs/ux/propositions/carte-partage/`) :
  - `og:title` « Parcours interactif » ;
  - `og:description` « Ouvrez le lien pour le suivre à votre rythme, étape par étape. », reprise dans `description` ;
  - `og:image` en adresse complète, `image/png`, 1200 × 630, avec son `og:image:alt` ;
  - `twitter:card` ;
  - pas de `og:site_name`.
- `carte-partage.png` fait 1200 × 630 et 8 Ko. Il est identique au rendu de la planche, sans marque ni texte.
- Sans origine en https, la carte n’a pas d’image : c’est voulu, car une messagerie demande une adresse complète.

## VC-01, à 390 px

- `vivant-cadres` donne 35 ok en clair et 35 ok en sombre.
- « Pages clés vues : 1 sur 1 » tient sur une ligne. « Zones cliquables » passe à la ligne suivante au lieu de couper le compteur.
- Capture : `captures/vc01-390.png`.

## Popup 0.4.4 : « Se connecter avec TutoClick »

- `connexion-app` donne 34 ok, et `popup-recette-043` 19 ok. Build de test de l’extension avec le faux serveur.
- Conforme à la spec `extension-connexion-app.md` :
  - le bouton principal est en tête, en pleine largeur ;
  - le séparateur « ou avec votre e-mail » est présent, avec « Mot de passe oublié ? » ;
  - la ligne Google est retirée quand le bouton est présent ;
  - l’attente montre « Autorisez la connexion », « dans l’onglet TutoClick qui vient de s’ouvrir. » et « Annuler ».
- Capture : `captures/popup-044.png`. Les deux premières vues ont le bouton ; les deux suivantes sont le repli sans bouton de la recette 043.

### EXT-044-01 — P2 — Deux boutons principaux identiques dans la même vue

- **Constat :** quand « Se connecter avec TutoClick » est présent, le bouton du formulaire « Se connecter », en bas, reste aussi en primaire plein. On voit deux boutons roses aux libellés presque identiques, et on ne sait pas lequel choisir.
- **Correction :** quand le bouton « Se connecter avec TutoClick » est affiché, le bouton du formulaire passe en **secondaire** (contour), avec le même libellé et la même place. La touche Entrée dans le formulaire envoie toujours le formulaire. Sans le bouton (repli), le bouton du formulaire reste primaire.
- **Critère :** un seul bouton primaire plein dans la vue de connexion, quel que soit le cas.

## EXT-044-01 corrigé (761043c2, claude/dev-extension)

- `connexion-app` donne 35 ok, et `popup-recette-043` 20 ok.
- Avec « Se connecter avec TutoClick », le « Se connecter » du formulaire est en secondaire (contour), avec le même libellé, la même icône et la même place. Sans le bouton de l’app, il reste primaire.
- Il n’y a plus qu’un seul primaire plein dans la vue. Capture : `captures/ext-044-01-corrige.png`.
- **Verdict : OK.** Le paquet 0.4.4 peut partir au propriétaire, une fois la CI de 761043c2 verte.

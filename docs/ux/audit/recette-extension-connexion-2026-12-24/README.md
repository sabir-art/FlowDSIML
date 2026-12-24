# Recette UX — page /extension/connexion et reprises du lot C (tête b40d80ee)

Date : 24/12/2026. Branche testée : `claude/dev-mvp`, tête `b40d80ee`.
Spec de référence : `docs/ux/specs/extension-connexion-app.md`.
Banc : faux Supabase, données fictives (Camille Martin, `camille@acme.example`).

## Verdict

**OK sur le fond, sans P1 ni P2.** La recette sera close quand la CI de `b40d80ee` sera verte. Elle tournait encore au moment de cette recette.

## Ce qui a été vérifié

| Point | Commits | Résultat |
| --- | --- | --- |
| Page /extension/connexion, 12 états | 3c06c080, b40d80ee | 37 ok × 4 (clair et sombre, 1440 et 390), 0 ko |
| Gris `#8A95A3` en sombre, contraste mesuré | 4aeef526 | 109 ok en clair, 109 ok en sombre |
| Premier lancement selon le rôle (C2) | 8473fd99 | 152 ok |

### Textes de la page, comparés à la spec

Tous les états ont le texte prévu :
- 02 : la question, le bloc du compte, Autoriser et Annuler, « Ce n’est pas vous ? Changer de compte ».
- 03 : Connexion….
- 04 : la réussite, avec la ligne sur la déconnexion.
- 05 : annulée.
- 06 : expirée, déjà utilisée ou remplacée. C’est la même phrase partout : « Elle n’est valable que 5 minutes, une seule fois, et seule la plus récente compte… ».
- 07 : non valable (incomplète, autre extension, mauvaise origine).
- 08 : extension absente.
- 09 : trop d’essais.
- 10 : réseau, serveur ou code, avec Réessayer.
- 11 : lien e-mail en attente, avec la raison de sécurité et Réessayer.
- 12 : compte visiteur, avec Changer de compte.

Points de comportement :
- Après Google ou un lien e-mail, on revient sur la même demande. Le paramètre `next` est gardé.
- « Changer de compte » ramène sur la question, avec l’autre compte.
- Aucune erreur JS.
- Le bloc fait 420 px à 1440 px. Rien ne déborde à 390 px.

Captures :
- `captures/question-1440.png`
- `captures/etats-02-03-04-06-10-08-390.png`
- `captures/etats-05-06-07-09-11-12-390.png`

## Remarque (P3, non bloquante)

- **CNX-01 P3, état 03 « Connexion… ».** Le bouton est pâli, comme un bouton désactivé. En clair, le texte blanc sur ce rose pâle est peu lisible.
  - Correction proposée : garder la couleur primaire pleine avec le spinner, et `aria-busy="true"` sur le bouton. Le bouton reste bloqué, mais lisible (≥ 4,5:1).

## Suites décidées le 24/12, après le retour du dev

- **CNX-01 corrigé** (b6611c15). Contraste mesuré : 7,4:1 en clair, 7,3:1 en sombre.
- **Bouton occupé, même règle partout** (composant commun d’A5) :
  - pendant une action, le bouton garde sa couleur pleine, avec la roue et le texte en cours (« Enregistrement… ») ;
  - il porte `aria-busy="true"` et ne réagit pas aux clics ;
  - l’aspect pâli est réservé aux boutons vraiment indisponibles.
- **Phrases d’aide sans code (esprit de Z2-04)** :
  - Réglages de la démo, sans variable : « Ajoutez une variable à un texte avec « + Variable », par exemple le nom de l’entreprise. Sa valeur vient du lien partagé, sinon de sa valeur par défaut. Les variables sont communes à tout l’espace. »
  - Partager, sans variable : « Cette démo n’utilise pas de variable. Ajoutez-en dans les textes de l’éditeur, avec « + Variable ». »
  - Saisie animée : c’est aujourd’hui un champ simple, sans « + Variable ». Il devient le même champ à variables que les autres (VarTextField, texte simple, une ligne, « + Variable » et pastilles). On garde la limite de 200 caractères et le contrôle des données. Aide : « Vous pouvez y mettre une variable avec « + Variable », comme le nom de l’entreprise. »

### Bouton occupé : règle précisée après la livraison f714d6ef

- **Le libellé ne change pas et la largeur non plus.** La roue prend la place de l’icône, ou se met devant le libellé s’il n’y a pas d’icône.
- **Le texte en cours est annoncé, pas affiché.** « Enregistrement… », « Publication… » ou « Connexion… » passent par une région `role="status"` masquée à l’écran. Le bouton garde `aria-busy="true"`.
- **Pourquoi :** une place réservée au repos rendait « Enregistrer » très large (166 px au lieu de 108). Un bouton qui grandit fait bouger ses voisins. Et dans la console, il fallait cacher « Tester la connexion ». Avec la règle précisée, rien ne bouge et rien n’est caché.
- **Ce qui ne change pas :** la couleur pleine, les clics et la touche Entrée ignorés, et le contraste mesuré.

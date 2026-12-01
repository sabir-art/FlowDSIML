# Popup de l'extension : version en bas à gauche, Réglages dans l'en-tête (pour la 0.3.5)

Planche : `planche-popup-version-reglages.png`. Les captures sont dans `captures/`.

Elles ont été faites sur la vraie popup : extension construite à 466ad97, site d'essai du banc, données fictives, en clair et en sombre. Seuls l'en-tête et le pied y ont été modifiés pour la planche. **À montrer au client avant le code.**

## 1. En-tête (`.pph`)

- **Trois boutons d'icône**, dans cet ordre : **Aide (?)**, puis **Réglages (engrenage)**, puis **Plus d'options (⋯)**.
  - ⋯ reste en dernier, par convention (loi de Jakob).
  - L'Aide, la plus générale, vient en premier.
- **Nouveau bouton** : `<button type="button" id="settings-btn" class="ib">`, avec l'icône Lucide `settings`. Taille et trait sont les mêmes que `circle-question-mark` et `ellipsis`.
  - Il est placé entre `#help` et `#more`, avec le même écart de 4 px.
  - La zone de clic fait 32 × 32 px, comme les deux autres (au moins 24 px demandés).
- **Noms accessibles et info-bulles** (attribut `title`, sans autre composant) :
  - `#help` : « Aide (nouvel onglet) » (existe déjà) ;
  - `#settings-btn` : « Réglages de capture » (même libellé que l'entrée du menu ⋯, clé `prefsTitle`) ;
  - `#more` : « Plus d'options » (existe déjà).
  - Les deux boutons qui n'ont pas encore de `title` en reçoivent un.
- **Action** : même effet que l'entrée du menu, c'est-à-dire `openPrefs($('settings-btn'))`. Le retour par la flèche « ← » rend le focus à l'engrenage.
- **État actif** :
  - tant que l'écran Réglages est ouvert, l'engrenage a `aria-pressed="true"` et le fond de survol (comme ⋯ quand son menu est ouvert) ;
  - un 2e clic revient à l'accueil, comme la flèche.
- **Visible** seulement quand on est connecté, sur les écrans d'accueil et de choix de démo (vues `setup`, `dest` et `settings`).
  - Il est masqué sur l'écran de connexion : il n'y a rien à régler avant.
  - Pendant un enregistrement, il suit la règle actuelle des Réglages, qui ne sont pas proposés en cours de capture.

## 2. Menu ⋯

- « Réglages de capture » reste dans le menu, au même endroit.
- Son icône passe de `sliders-horizontal` à **`settings`**, pour que le même concept ait la même icône dans toute la popup (ICON-01).

## 3. Pied (`#foot-setup`)

- **À gauche** : le bouton « Réglages » (`#open-prefs`) disparaît. Il est remplacé par le texte **« Version 0.3.5 »** :
  - clé existante `versionLine`, valeur `browser.runtime.getManifest().version` ;
  - 12 px, couleur `--fd-color-text-muted` ;
  - c'est un simple texte, pas un lien ni un bouton.
- **À droite** : « Données vérifiées » ne change pas. Il passe à droite, car c'est maintenant la version qui prend `margin-right: auto`.
- **Écran Réglages** : la ligne `#version` en bas de la section Réglages est retirée, puisque la version est déjà dans le pied.
- **Pied de connexion et pied d'enregistrement** : aucun changement.
- **Code** : `prefsFrom` (focus au retour) vaut `#settings-btn` par défaut, au lieu de `#open-prefs`.

## 4. Textes

Aucun nouveau texte : `prefsTitle` (« Réglages de capture », EN « Capture settings »), `versionLine` (« Version {{v}} »), `helpTab` et `more` existent déjà. La clé `prefs` (« Réglages ») n'est plus utilisée et peut être retirée.

## 5. e2e proposés

1. L'en-tête contient dans l'ordre `#help`, `#settings-btn` et `#more`, chacun d'au moins 24 × 24 px, avec un nom accessible et un `title`.
2. Un clic sur l'engrenage ouvre les Réglages, avec `aria-pressed="true"`. La flèche « ← » revient à l'accueil, et le focus retourne sur l'engrenage.
3. Le pied affiche « Version x.y.z » (la version du manifeste) à gauche, et « Données vérifiées » à droite. Il n'y a plus de bouton « Réglages » dans le pied.
4. L'engrenage est absent de l'écran de connexion.
5. Le menu ⋯ propose toujours « Réglages de capture », avec l'icône `settings`.
6. Contrastes en clair et en sombre : le texte de la version atteint au moins 4,5:1 sur le fond du pied.

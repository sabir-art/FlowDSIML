# Popup de l'extension, option A : spec de livraison

> **Validée le 12/12 (décision D19)** : option A retenue. À livrer par le dev (popup : lot 3, orbe : lot 4), puis recette UX. Français seulement (D5 révisée).

Maquette : `livraison-popup-a.png` (4 états, en clair et en sombre). Planche de décision : `popup-version-reglages-options.png`. Spec d'origine : `../popup-version-reglages/spec.md`.

## 0. Point de départ

L'option A est **déjà dans le code** depuis le 30/11 (87761db9, avec les e2e en 0ae16324). L'extension est en 0.3.6. Ce qui existe :

- l'engrenage `#settings-btn`, entre `#help` et `#more` ;
- « Version x.y.z » à gauche du pied `#foot-setup` ;
- « Réglages de capture » dans le menu ⋯, avec l'icône `settings` ;
- le bouton « Réglages » du pied est retiré.

Si le propriétaire choisit A, il reste donc **un seul écart** à livrer (§2), puis une recette.

## 1. États (déjà livrés, à recetter)

| État | Ce qu'on voit |
| --- | --- |
| Accueil, au repos | En haut : Aide, Réglages et Plus d'options, 32 × 32 px chacun, 4 px d'écart. En bas : « Version 0.3.6 » à gauche (12 px, texte discret) et « Données vérifiées » à droite. |
| Focus clavier sur l'engrenage | Trait intérieur de 2 px en couleur de focus (règle des boutons d'icône, §11.4). L'info-bulle « Réglages de capture » s'ouvre aussi au focus. |
| Réglages ouverts | Engrenage enfoncé (`aria-pressed="true"`, fond gris de survol). Un 2e clic sur l'engrenage revient à l'accueil. |
| Non connecté | Pas d'engrenage, puisqu'il n'y a rien à régler avant la connexion. Pas de pied de version. |
| Enregistrement en cours | Pas d'engrenage : les Réglages ne sont pas proposés pendant une capture (règle actuelle). |

## 2. Écart à livrer : focus de l'engrenage enfoncé

Quand les Réglages sont ouverts, l'engrenage est un élément enfoncé. Il suit donc le **§11.4 amendé** (09/12) : au focus clavier, un anneau extérieur de 2 px, décalé de 2 px, à la place du trait intérieur. Son fond gris ne change pas.

- `apps/extension/entrypoints/popup/boutons-champs.css`, à la suite de `.ib[aria-pressed='true']` :
  `.ib[aria-pressed='true']:focus-visible { box-shadow: none; outline: 2px solid var(--fd-color-focus); outline-offset: 2px; }`
- Contraste : prune sur blanc 7,4:1 ; rose sur #15191F 6,5:1.
- L'anneau dépasse de 4 px. Les 4 px d'écart avec les boutons voisins et la marge de l'en-tête suffisent, rien n'est coupé.

## 3. Clavier

- **Ordre de tabulation** : Aide → Réglages → Plus d'options → contenu de la popup → pied. Le logo n'est pas un arrêt.
- **Entrée** ou **Espace** sur l'engrenage ouvre les Réglages. Le focus va au titre « Réglages de capture », comme pour l'entrée du menu.
- **Retour à l'accueil** : par Échap, par la flèche « ← » ou par un 2e appui sur l'engrenage. Le focus revient **toujours sur l'engrenage** (`prefsFrom`). À recetter pour Échap : la popup ne doit pas se fermer, elle doit revenir à l'accueil.
- La version est du texte simple, pas un arrêt de tabulation.

## 4. Animations

Aucune animation n'est ajoutée : le passage de l'accueil aux Réglages est instantané. Avec `prefers-reduced-motion`, rien ne change.

## 5. Textes

Ils existent tous déjà dans `apps/extension/lib/frStrings.ts` et `enStrings.ts`. Ils sont repris dans `microcopy.md` §6.

| Clé | FR | EN |
| --- | --- | --- |
| `helpTab` | Aide (nouvel onglet) | Help (new tab) |
| `prefsTitle` | Réglages de capture | Capture settings |
| `more` | Plus d'options | More options |
| `versionLine` | Version {{v}} | Version {{v}} |

## 6. Si le propriétaire choisit B (tout dans le menu ⋯)

C'est un retour en arrière sur le code actuel :

- retirer `#settings-btn` de l'en-tête et sa logique d'affichage (`show('settings-btn', …)`) ;
- retirer la version du pied, qui ne garde que « Données vérifiées », alignée à droite ;
- ajouter, en bas du menu ⋯ et après un séparateur, la ligne « Version x.y.z » (clé `versionLine`). C'est un texte en `role="none"`, hors des éléments du menu, donc les flèches du clavier ne s'y arrêtent pas ;
- `prefsFrom` revient sur `#more` : après Échap ou « ← », le focus retourne sur le bouton ⋯ ;
- mettre à jour les e2e de 0ae16324 (ordre de l'en-tête, version dans le pied).

Aucun nouveau texte. L'écart §2 ne s'applique plus, puisqu'il n'y a plus d'engrenage enfoncé. Aucune nouvelle permission.

## 7. e2e proposés (option A)

1. Les e2e existants de 0ae16324 restent verts.
2. Réglages ouverts : l'engrenage, au focus clavier, a un `outline` de 2 px en couleur de focus, et aucun trait intérieur. En clair et en sombre.
3. Échap dans les Réglages revient à l'accueil sans fermer la popup, et le focus est sur l'engrenage.

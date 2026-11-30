# Recette réelle : popup r058 (en-tête Aide, Réglages, Plus ; version en bas), 4b5d3b2

**Référence** : `docs/ux/propositions/popup-version-reglages/spec.md`, sa planche et les vues `client-hd/`.

**Banc** :
- `claude/dev-mvp` à 4b5d3b2 (commits fbdd631 et 4b5d3b2), extension 0.3.5 reconstruite ;
- faux Supabase et site de banc « ExempleCRM », compte fictif ;
- Chromium, popup à 360 px, DSF 3, en clair et en sombre.

**Tests** :
- e2e `popup` : **124/124** ;
- ma sonde, indépendante de l'e2e, avec le vrai clavier.

## Verdict : ROUGE, sur un seul point (aucun focus visible au clavier)

| Point | Verdict | Mesure |
| --- | --- | --- |
| Ordre et taille de l'en-tête | **VERT** | Aide, Réglages, Plus ; chacun 32 × 32. |
| Noms et info-bulles | **VERT** | « Aide (nouvel onglet) », « Réglages de capture », « Plus d’options » : nom accessible et `title` identiques. |
| Engrenage `aria-pressed` | **VERT** | `false` à l'accueil, `true` quand les Réglages sont ouverts, avec le fond de survol. |
| 2e clic sur l'engrenage | **VERT** | Retour à l'accueil, `aria-pressed` repasse à `false`. |
| « ← » rend le focus à l'engrenage | **VERT** | Focus sur `#settings-btn` après le retour. À l'ouverture au clavier, le focus va sur « ← ». |
| Non connecté | **VERT** | Pas d'engrenage : Aide et Plus seulement. |
| Pendant un enregistrement | **VERT** | Pas d'engrenage : Aide et Plus seulement. |
| Menu Plus | **VERT** | « Réglages de capture » avec l'icône Lucide `settings`. |
| Pied | **VERT** | « Version 0.3.5 » à gauche, « Données vérifiées » à droite, sur toutes les vues. La ligne Version n'est plus dans les Réglages. |
| Clair et sombre, comparés à la planche et à `client-hd` | **VERT** | Conforme. |
| **Focus visible sur l'engrenage, au clavier** | **ROUGE** | Tab depuis Aide : le focus arrive bien sur l'engrenage (`:focus-visible` vrai), mais **rien ne se voit**. Ni outline ni ombre, en clair comme en sombre. Planche : `captures/planche-focus-engrenage.png`. |

## Cause du point ROUGE

La règle de focus du popup, `style.css` lignes 34 à 37 et 1090, est :
- `outline: none` ;
- `box-shadow: var(--fd-shadow-focus)`.

Ce jeton n'existe plus. Il a été retiré du système avec FIELD-01, et `getPropertyValue('--fd-shadow-focus')` renvoie une chaîne vide. L'ombre est donc nulle, et l'outline est supprimé.

Ce n'est pas propre à r058 : **tout le popup** est touché (cartes de mode, « Changer », boutons, champs de connexion). Les captures de l'e2e ne l'ont pas vu, car elles ne mesurent pas l'indicateur.

## Correction attendue

- **Popup**, `style.css` lignes 36 et 1090 : `box-shadow: inset 0 0 0 2px var(--fd-color-focus);`. C'est la règle par défaut de FIELD-01 (`packages/ui/src/base.css`) : un trait prune intérieur de 2 px, au clavier seulement. Je l'ai injectée sur le banc et elle rend comme sur la planche :
  - en clair, `rgb(163, 25, 91)` ;
  - en sombre, `rgb(207, 134, 169)`.
- **Écrans de vérification**, `review/style.css` : même remplacement ligne 647, et ligne 366, où le repli est un bleu `#2563eb` hors charte.
- **e2e** : au clavier, sur l'engrenage puis sur une carte de mode, la `box-shadow` calculée n'est pas `none`. Un grep dans `apps/extension/entrypoints` ne trouve plus `--fd-shadow-focus`.

## Captures

- `captures/planche-focus-engrenage.png` : focus actuel et proposé, en clair et en sombre, zoom ×6.
- `captures/4b5d3b2-{light,dark}-{non-connecte,connecte,reglages,menu,enregistrement}.png`.

Demandes concernées : popup r058, 0.3.5 (en-tête Aide, Réglages et Plus, engrenage `aria-pressed`, retour du focus, masqué hors connexion et pendant l'enregistrement, menu Plus, pied « Version 0.3.5 » et « Données vérifiées », focus clavier visible).

# BAS-01 : bas de la barre latérale, bouton rapide « Thème sombre » et carte du compte

12/12/2026 · UX · demandes 4 et 5 du propriétaire, transmises par le chef. Elles sont regroupées avec EXT-CARD-01 (demande 2) et VER-01 (demande 3) parce qu'elles touchent la même zone.

Maquette faite dans l'app locale (main e4c41b9d, faux backend, données fictives) : `docs/ux/maquettes/refonte/bas-barre-01/`.
- Barre de la page Démos : `bas-{light,dark}-{1440,detail,rail,390}.png`.
- En-tête de l'éditeur : `editeur-{light,dark}.png`.
- Script : `maquette-injection.cjs`.
- axe est vert sur la barre, en clair et en sombre.

## 1. Le bas de la barre, de haut en bas

1. La carte « Installez l’extension », seulement si ses conditions sont remplies (EXT-CARD-01).
2. La navigation utilitaire : Extension, Centre d’aide, Paramètres, **Thème sombre** (nouveau, §2).
3. Un filet.
4. **La carte du compte** : elle devient en entier le bouton du menu (§3). Le menu se termine par la ligne de version (VER-01).

La ligne « English » du menu disparaît avec le lot 2 (D5), comme l'a décidé le chef.

## 2. Demande 4 : bouton rapide « Thème sombre »

### 2.1 Ce qui ne change pas

- Le choix Clair / Sombre / Système reste à sa place, dans le menu du compte et dans Profil (`ThemeSwitcher`). Rien n'est retiré ni déplacé.
- Le bouton rapide **s'ajoute** à ce choix.

### 2.2 Barre latérale

- C'est la dernière entrée de la navigation utilitaire, avec la même forme que Centre d’aide : un `button.fd-nav__item`.
- Le bouton est un **interrupteur** : `role="switch"` et `aria-checked`. Son libellé ne change pas : **« Thème sombre »**.
  - L'état est donné par `aria-checked` et par l'interrupteur dessiné.
  - Le libellé ne bascule pas entre « clair » et « sombre ». Un libellé qui change en même temps que l'état laisse un doute : est-ce l'état actuel ou l'action ?
- Icône `Moon` (Lucide, 18 px), toujours la même. À droite, un interrupteur décoratif de 28 × 16 px (`aria-hidden`) :
  - éteint : piste `--fd-color-border-strong` ;
  - allumé : piste `--fd-color-primary` et pastille `--fd-color-on-primary`.
- On n'utilise **pas** le composant `fd-switch`, qui contient un `<input>` : un champ dans un bouton n'est pas valide. On dessine seulement la piste.
- Survol et focus : ceux des autres entrées de la navigation.

### 2.3 Barre réduite (rail de 64 px)

- On garde l'icône seule, sans interrupteur, dans une cible de 44 × 44 px.
- Allumé : fond `--fd-color-nav-active`, comme une entrée active.
- Infobulle « Thème sombre ». Le lecteur d'écran annonce « Thème sombre, interrupteur, activé / désactivé ».

### 2.4 390 px (tiroir)

- Même entrée, même interrupteur, avec une cible de 44 px de haut.
- Basculer ne ferme pas le tiroir : la personne voit le résultat derrière le voile.

### 2.5 En-tête de l'éditeur

- Bouton icône `Moon` en `btn-ghost btn-sm btn-icon`, à gauche du groupe de droite.
  - Il est séparé d'Annuler et Rétablir par le séparateur vertical existant (`ed-vsep`).
  - Ordre : Thème sombre | Annuler, Rétablir, ⋯, Partager, Publier.
- Ici c'est un bouton bascule : `aria-pressed`, `aria-label` « Thème sombre », infobulle « Thème sombre ».
- Activé : le style pressé habituel des boutons icônes.
- L'éditeur n'existe pas sous 1 024 px : il n'y a pas de cas à 390 px.

### 2.6 Comportement et synchronisation

- **Activer** → choix `dark`. **Désactiver** → choix `light`. Le bouton appelle `chooseTheme()`, la même fonction que le menu et Profil.
  - Il n'a donc qu'une source : `useTheme()`.
  - Le menu, Profil et le bouton se mettent à jour ensemble, dans les deux sens.
  - Le choix est enregistré là où il l'est aujourd'hui.
- **Choix « Système »** : le bouton montre le thème **affiché** (allumé si le système est en sombre).
  - Un clic remplace « Système » par le choix inverse explicite. Le menu montre alors Clair ou Sombre.
  - Pour revenir à « Système », on passe par le menu ou par Profil, comme aujourd'hui.
- Le changement est immédiat, sans fondu des couleurs (MOTION-01 : pas d'animation de thème). Pas de toast : le changement se voit.
- Le focus reste sur le bouton.

### 2.7 Textes (FR)

| Clé | Texte |
|---|---|
| `theme.quick` | Thème sombre |

Un seul texte suffit, pour le libellé, l'infobulle et le nom accessible. L'état est porté par `aria-checked` (barre) et par `aria-pressed` (éditeur).

## 3. Demande 5 : toute la carte du compte ouvre le menu

- **Un seul bouton** couvre toute la carte : avatar, nom, rôle et « ⋯ ». Un seul arrêt de tabulation.
  - Le « ⋯ » reste comme indice visuel, mais ce n'est plus un bouton à part (`aria-hidden`).
  - Mise en œuvre conseillée : la prop `custom` de `Menu`, déjà utilisée par le sélecteur d'espace. Contenu : l'avatar, les deux lignes de texte et l'icône ⋯. Classe : `user-block__trigger`.
  - Le rail fait déjà presque la même chose (le déclencheur couvre l'avatar) : on étend le principe à la barre dépliée.
- **Nom accessible** : « Menu du compte : Alice, Propriétaire ».
  - Avec des nouveautés : « Menu du compte : Alice, Propriétaire, 2 nouveautés » (reprend `nav.accountNews`).
  - Puis `aria-haspopup="menu"` et `aria-expanded`.
- **Survol** : fond `--fd-color-nav-hover` sur toute la carte, avec le rayon des contrôles, en retrait de 4 px sous le filet pour le garder visible (`bas-light-detail.png`).
- **Focus visible** : anneau de 2 px `--fd-color-focus` sur la même surface (`bas-dark-detail.png`).
- **Ouvert** : fond `--fd-color-nav-active` tant que le menu est ouvert. Le menu s'ouvre au-dessus (`top-start`), comme aujourd'hui.
- **Rail** : l'avatar seul, un bouton rond de 44 px.
  - Même nom accessible et même infobulle : « Alice · Propriétaire ».
  - Le point de nouveauté reste sur l'avatar.
- **390 px** : la carte sur toute la largeur du tiroir, cible d'au moins 56 px de haut. Le menu s'ouvre au-dessus. Sous 7 éléments, c'est un menu ; à partir de 7, la feuille du bas existante prend le relais (`SHEET_MIN_ITEMS`).
- Le texte n'est pas sélectionnable dans la carte (`user-select: none`). L'adresse e-mail reste dans Profil.

## 4. Recette

1. **Barre dépliée.**
   - « Thème sombre » bascule en un clic.
   - Le menu du compte et Profil montrent aussitôt Sombre, puis Clair.
   - Et dans l'autre sens : un choix fait dans le menu met l'interrupteur à jour.
2. **Choix « Système »** avec un système sombre : l'interrupteur est allumé. Un clic passe en Clair explicite, et le menu montre Clair.
3. **Rail.**
   - L'icône seule. Allumé = fond actif.
   - L'infobulle dit « Thème sombre ».
   - Le lecteur d'écran annonce l'interrupteur et son état.
4. **390 px.** Basculer laisse le tiroir ouvert. Cibles de 44 px.
5. **Éditeur.** Le bouton est à gauche d'Annuler, `aria-pressed` est juste, et il reste synchronisé avec le menu du compte.
6. **Carte du compte.**
   - Un seul arrêt de tabulation.
   - Entrée et Espace ouvrent le menu ; Échap le ferme et rend le focus à la carte.
   - Un clic sur l'avatar, le nom, le rôle ou le ⋯ ouvre le même menu.
   - Survol et focus sur toute la carte.
7. **Rail et 390 px :** l'avatar seul ouvre le menu. Le nom accessible est complet.
8. **axe vert**, en clair et en sombre, à 1 440 et 390 px. Pas de saut de mise en page au changement de thème.

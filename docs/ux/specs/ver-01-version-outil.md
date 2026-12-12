# VER-01 : numéro de version de l’outil, visible et copiable

12/12/2026 · UX · demande du propriétaire, transmise par le chef.
Maquette : `docs/ux/maquettes/refonte/ver-01/version-menu-{light,dark}.png`. Elle est faite dans l’app locale, avec l’injection de `ext-card-01/maquette-injection.cjs`.

## 1. Décision

**Où :** en dernière ligne du **menu du compte** (le bouton « … » du bloc Alice, en bas de la barre latérale), sous « Se déconnecter », après un filet.

Pourquoi le menu plutôt que le bas de la barre :

- La barre est déjà pleine en bas : navigation utilitaire, carte de l’extension (EXT-CARD-01), bloc du compte.
- Dans le rail de 64 px, une version n’aurait pas de place.
- Le support demande « ouvrez le menu de votre compte » : un geste, le même à 1 440 px, dans le rail et dans le tiroir à 390 px.
- C’est l’endroit habituel des informations « à propos » dans les outils de travail.

**Format :** `Version 2026.12.12 · e4c41b9`

- `2026.12.12` : date du commit déployé, à l’heure de Paris, en `AAAA.MM.JJ`.
  - Ce n’est pas une date localisée : c’est un identifiant, toujours écrit de la même façon.
  - Il dit tout de suite au support si la personne a une version ancienne (onglet resté ouvert, cache).
- `e4c41b9` : les 7 premiers caractères du commit. Ils désignent la version exacte, même s’il y a plusieurs déploiements dans la journée.
- Le mot « Version » reprend la ligne « Version 0.3.7 » du popup de l’extension (`versionLine`). C’est le même registre : texte discret, sans titre.
- Pas de numéro sémantique (1.4.2) pour l’app web. Elle est déployée en continu et le commit suffit. L’extension garde le sien, car le Store l’exige.

## 2. Anatomie

- La ligne entière est **un élément du menu** (`role="menuitem"`), pas un texte posé dans le menu. Ainsi, le clavier et les lecteurs d’écran l’atteignent comme les autres lignes.
- Texte : 12/16, `--fd-color-text-subtle`, chiffres tabulaires (`font-variant-numeric: tabular-nums`). Marge intérieure 6 px en haut et 10 px sur les côtés.
- À droite, l’icône `Copy` (Lucide, 14 px), en `--fd-color-text-subtle`.
- Au survol et au focus : le fond de survol habituel des lignes du menu, et l’icône passe en `--fd-color-text-muted`.
- Nom accessible : « Copier la version 2026.12.12 · e4c41b9 ».

## 3. Comportement

- Choisir la ligne (clic, Entrée ou Espace) copie `TutoClick Version 2026.12.12 · e4c41b9`, ferme le menu et affiche le toast **« Version copiée. »**.
  - Le mot « TutoClick » est ajouté à la copie pour qu’elle se comprenne seule, collée dans un e-mail ou un ticket.
- Si la copie échoue (presse-papiers refusé), le menu reste ouvert et la ligne garde le texte sélectionnable.
  - Toast d’erreur : « Copie impossible. Sélectionnez le numéro à la main. »
- La même chaîne est posée sur `<html data-version="…">`. Le support et les captures d’écran automatiques la retrouvent sans ouvrir le menu.

## 4. Source (pour le dev)

- `deploy.yml` passe `VITE_APP_VERSION`, calculée au build :
  - la date avec `TZ=Europe/Paris git log -1 --format=%cd --date=format:%Y.%m.%d` ;
  - le commit avec les 7 premiers caractères de `GITHUB_SHA`.
- En local et en CI sans cette variable, la ligne affiche **« Version de développement »** et copie « TutoClick Version de développement ». Le reste ne change pas.
- La page `/extension` garde sa ligne « Version » pour l’extension. Les deux ne se mélangent pas.

## 5. Textes (FR)

| Clé | Texte |
|---|---|
| `nav.version` | Version {{version}} |
| `nav.versionDev` | Version de développement |
| `nav.versionCopy` (nom accessible) | Copier la version {{version}} |
| `nav.versionCopied` (toast) | Version copiée. |
| `nav.versionCopyFailed` (toast) | Copie impossible. Sélectionnez le numéro à la main. |

## 6. Recette

1. Le menu du compte à 1 440 px, dans le rail et à 390 px (tiroir) : la ligne est en dernier, après un filet, en clair et en sombre.
2. Le clavier : les flèches atteignent la ligne ; Entrée copie, ferme le menu et affiche le toast.
3. Le texte collé : `TutoClick Version AAAA.MM.JJ · xxxxxxx`. Il correspond au commit déployé et à `data-version`.
4. En local, sans variable : « Version de développement ».
5. axe vert sur le menu ouvert, contraste AA du texte discret dans les deux thèmes.

## 7. Remarque en passant (hors demande)

Le menu du compte propose encore « English ». Avec la D5 révisée (outil 100 % français), le chef doit décider si cette ligne est retirée. Je ne l’ai pas touchée dans la maquette.

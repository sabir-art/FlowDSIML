# Recette réelle : champ de mot de passe commun (composants.md §20.3), 491889e

**Référence** : `docs/ux/composants.md` §20 (inventaire 20.3) et `docs/ux/specs/ext-02-extension.md` §7.1.

**Banc** :
- `claude/dev-mvp` à 491889e (commits 0d7f708 à 491889e) ;
- app, lecteur et extension 0.3.6 construits comme en CI ;
- faux backend, compte et valeurs fictifs (« Abcd-1234 ») ;
- Chromium à DSF 3 (zoom ×3), en clair et en sombre.

**Tests** :
- e2e `mot-de-passe-partout` **66/66** ;
- `popup.e2e` **129/129** ;
- tests unitaires du cœur et garde de CI **6/6** ;
- ma sonde, au clavier (Tab vers l'œil, puis Espace), avec mesure des noms accessibles et des captures au zoom sur chacun des 14 champs.

## Verdict : ROUGE, sur un seul point (le nom accessible de l'œil change avec son état)

| # | Champ | Verdict | Mesure (identique en clair et en sombre, sauf mention) |
| --- | --- | --- | --- |
| 1 | Connexion | **VERT** | Pas d'œil avant la frappe ; œil de 32 px et icône de 16 px après la frappe ; Tab, puis Espace, affiche ; quitter le champ remasque ; une valeur remplie automatiquement reste masquée et sans œil. |
| 2 | Inscription | **VERT** | Idem. |
| 3 et 4 | Nouveau mot de passe et confirmation | **VERT** | Idem, un œil indépendant par champ. |
| 5 | Profil, mot de passe actuel | **VERT** | Jamais d'œil, même après une frappe. |
| 6 et 7 | Profil, nouveau et confirmation | **VERT** | Idem que 1. |
| 8 | Mes données | **VERT** | Jamais d'œil (mot de passe actuel). C'était un champ natif. |
| 9 | Centre | **VERT** | Œil après la frappe. C'était un champ natif. |
| 10 | Partager, accès protégé | **VERT** | Œil après la frappe, Copier à côté. Une suggestion choisie fait apparaître l'œil ; une ancienne valeur n'est jamais réaffichée. |
| 11 | Console, clé d'IA | **VERT** | Variante « secret » : `autocomplete="off"`, pas de correcteur, « … la clé ». C'était un champ natif. |
| 12 et 13 | Lecteur, démo et centre protégés | **VERT**, 1 remarque | Composant Preact, champ de 44 px. Remarque : cet écran reste clair quand le système est en sombre. |
| 14 | Popup de l'extension 0.3.6 | **VERT** | Œil après la frappe, 32 px et 16 px ; Tab, puis Espace ; remasque en sortant ; reste masqué au remplissage automatique ; plus de double anneau. C'était un champ natif : c'est le défaut signalé par le client. |
| — | Focus clavier sur l'œil (14 champs) | **VERT** | Trait intérieur de 2 px, `rgb(163, 25, 91)` en clair et `rgb(207, 134, 169)` en sombre (FIELD-01). Le focus reste sur l'œil après Espace. |
| — | Copies supprimées et garde de CI | **VERT** | Plus aucun œil copié à part. Le test refuse tout `type="password"` hors du composant, ainsi que `#6cb8e6` et `#2563eb`. |
| — | **Nom accessible de l'œil** | **ROUGE** | Le nom change (« Afficher le mot de passe », puis « Masquer le mot de passe ») **et** le bouton porte `aria-pressed`. Un lecteur d'écran annonce alors « Masquer le mot de passe, bouton bascule, activé » : l'état est dit deux fois, et de façon contradictoire. EXT-02 §7.1 demande un **nom fixe** avec `aria-pressed`. |

## Correction attendue

- Dans `packages/ui/src/password.ts`, le nom reste **fixe** : « Afficher le mot de passe », ou « Afficher la clé » en variante secret. Seul `aria-pressed` change (`false`, puis `true`).
- Les clés `hide` et `hideSecret` peuvent servir d'infobulle (`title`), pas de nom accessible.
- Tests : l'e2e attend le même `aria-label` avant et après le clic, et `aria-pressed` à `true`.

## Remarque non bloquante

- **Lecteur, écran de mot de passe** : il reste clair quand le système est en sombre. Ce défaut est antérieur au composant ; je le relève pour le lot du thème du lecteur.

## Captures (`captures/`)

- `planche-light.png` et `planche-dark.png` : les 13 champs de l'app et du lecteur au zoom ×3, focus clavier sur l'œil, puis valeur affichée. Les champs 5 et 8 n'ont pas d'œil.
- `planche-popup.png` : la popup de l'extension, saisie, focus et valeur affichée, en clair et en sombre.
- Une capture par champ et par état : `{light,dark}-NN-…-{saisi,focus-oeil,affiche}.png`.

Demandes concernées : champ de mot de passe commun (règle des composants partagés du client), sur les 14 champs de l'inventaire (§20.3), dont la popup de l'extension 0.3.6.

## Contre-recette sur 820f62d : VERT

**Mesure** : l'arbre d'accessibilité de Chromium (`ariaSnapshot`, c'est-à-dire ce que reçoit un lecteur d'écran), après Tab puis Espace sur l'œil, en clair et en sombre, sur les 14 champs.

| Point | Verdict | Mesure |
| --- | --- | --- |
| Nom accessible fixe | **VERT** | Avant : `button "Afficher le mot de passe"` avec `aria-pressed="false"`. Après Espace : `button "Afficher le mot de passe" [pressed]`. Le nom ne change plus ; seul l'état passe à « enfoncé ». En variante secret (Console) : « Afficher la clé ». |
| Infobulle | **VERT** | « Masquer le mot de passe » (ou « la clé ») en infobulle quand la valeur est affichée : `data-tip` dans l'app et le lecteur, `title` dans la popup. |
| 14 champs | **VERT** | 1 à 4, 6, 7 et 9 à 13 : nom fixe et `aria-pressed`. 5 et 8 : toujours sans œil. Popup 0.3.6 : « Afficher le mot de passe », puis `aria-pressed="true"`, la valeur affichée. |
| Non-régression | **VERT** | e2e `mot-de-passe-partout` **66/66**, `popup.e2e` **129/129**. Focus FIELD-01, remasque en sortant, remplissage automatique masqué : inchangés. |

**Bilan : le champ de mot de passe commun est VERT sur les 14 champs.**

Demandes concernées : champ de mot de passe commun, contre-recette du nom accessible de l'œil, au lecteur d'écran, en clair et en sombre.

# Recette r080, r081, r084 (claude/dev-mvp 926ada94)

Extension construite pour les e2e (`WXT_E2E=1`, faux Supabase). Données fictives seulement.

| Banc | Résultat |
| --- | --- |
| Tests unitaires `typedField`, `geometry` | 10 ok |
| `html.e2e` (dont r080) | 46 ok |
| `html-video.e2e` (r081) | 5 ok |
| `html-verification.e2e` (r084) | 56 ok |

## r080 Saisie dans un champ : OK pour le comportement, KO P2 pour le texte

Le texte tapé devient bien une étape de saisie. Le champ est nommé par son libellé, jamais par ce qu'on y a tapé, et la valeur n'apparaît pas pour un mot de passe ou une donnée personnelle. Le texte livré est « Saisissez « song » » : il manque le champ, que la spec (`propositions/ext-038-retours/spec.md`) et le chef demandent.

Textes à appliquer (titre de la bulle et carte de la barre). Pas de point final : ce sont des titres, comme « Cliquez sur « … » ». Je corrige ma spec dans ce sens.

| Cas | Texte |
| --- | --- |
| Valeur montrée, champ nommé | Saisissez « song » dans « Rechercher » |
| Valeur montrée, champ de recherche sans nom (`type=search`, `role=searchbox`) | Saisissez « song » dans la recherche |
| Valeur montrée, autre champ sans nom | Saisissez « song » dans ce champ |
| Mot de passe | Saisissez votre mot de passe dans « Mot de passe » (sans nom : « Saisissez votre mot de passe ») |
| E-mail (`email`) | Saisissez votre adresse e-mail dans « … » |
| Téléphone (`phone`) | Saisissez votre numéro de téléphone dans « … » |
| Nom (`name`) | Saisissez votre nom dans « … » |
| Adresse (`address`) | Saisissez votre adresse dans « … » |
| Date de naissance (`birthdate`) | Saisissez votre date de naissance dans « … » |
| Autre donnée personnelle, ou type inconnu | Saisissez du texte dans « … » (validé, c'est le repli) |

Sans nom de champ, on garde la même phrase sans « dans « … » ». La valeur reste coupée à 40 caractères, avec « … ». La spec prévoyait de reprendre la donnée fictive de la démo ; c'est remplacé par ces phrases, plus sûres et sans dépendre d'un jeu de données.

## r081 Vidéos en image fixe : OK

Chaque vidéo devient une image ordinaire, de même taille, avec son nom en `alt`. L'image vient de l'image en cours, sinon de l'affiche, sinon de la zone découpée dans la capture de l'onglet. Elle se floute comme toute image, et aucun `<video>` ne reste. Le manifeste n'a pas changé : aucune nouvelle permission.

## r084 « Démo HTML » : OK dans l'extension, 2 restes P2

La page de vérification affiche « Démo HTML » et « Sandbox » (capture `r084-verification-type.png`). Il reste « HTML guidée » à deux endroits, à remplacer par « Démo HTML » :

- app : `fr.json` › `ctype.tone.html` (pastille de type des démos, `TypeBadge`) ;
- extension : `frStrings.ts` › `tHtml`.

Le chef l'a déjà demandé au dev. Les commentaires du code qui parlent de « démo guidée » n'ont pas à changer.

# Audit de l'anglais de l'app (`apps/web/src/locales/en.json`) · 10/12/2026

**Version auditée** : claude/dev-mvp à a06fcd67, soit 7 004 clés en FR et en EN, avec les mêmes clés des deux côtés.

**Références** :
- `microcopy.md` §2.2 : anglais britannique, sentence case, contractions autorisées, ton naturel ;
- `microcopy.md` §2.3 : une idée par phrase ; une erreur dit ce qui s'est passé, puis quoi faire ;
- règle du projet : anglais britannique.

**Méthode** : lecture automatique de toutes les valeurs anglaises, puis relecture à la main des cas relevés :
- orthographe : -ize/-ise, -or/-our, center, analyze… ;
- français resté en anglais : mots ou accents français, valeur identique au FR ;
- guillemets, ponctuation à la française, Title Case, « please » ou « sorry », contractions.

## Conforme

- **Orthographe britannique** : 0 mot en -ize (seuls « size », « resize »), « colour », « centre », « organisation », « analyse ». Une seule exception, au n° 2.
- **Sentence case** partout : aucun libellé en Title Case.
- **Guillemets** : “ ” typographiques dans les textes anglais, sauf dans la Console (n° 1).
- **Clés** : 7 004 des deux côtés, aucune clé manquante.
- **Valeurs identiques au FR** hors Console : 217, toutes légitimes (« Image », « Date », « Source », « Format », « Notifications », « Mobile », noms propres, gabarits `{{…}}`). Une seule exception, au n° 2.

## Corrections, par priorité

| # | Priorité | Écart | Où | Correction proposée |
|---|---|---|---|---|
| 1 | **P1** | **La Console est en français dans l'interface anglaise.** 120 valeurs de `console.*` sont du français (« Réponses », « Éléments à trier », « Rattacher à… », « Annonce publiée… »), avec des guillemets « » et la ponctuation à la française (« Article : {{title}} », « Supprimer ce commentaire ? »). Sur 351 clés de Console, 151 sont identiques au FR. | `console.ov`, `.fb`, `.bl`, `.nw`, `.tm`, `.err`, `.action` (liste complète dans `en-json-console-cles-fr.txt`) | Traduire les 120 valeurs. Je peux livrer le tableau FR → EN complet en un passage, sans code, si tu le valides. Priorité à adapter si la Console ne sert qu'à l'équipe francophone. Dans ce cas, P3, et une décision « Console en français seulement » à noter. |
| 2 | **P1** (petit) | **Deux libellés faux** | `editor.form.behavior` « Behavior » ; `profile.passwordConfirm` « Confirmation » (copie du FR) | « Behaviour » ; « Confirm password » |
| 3 | **P2** | **Contractions incohérentes** : 166 valeurs en forme pleine (« could not », « does not », « cannot ») contre 46 contractées. ERR-01 a introduit « couldn’t », donc deux styles se côtoient (« The message could not be sent. » / « The page couldn’t be saved. Try again. »). | surtout `editor` (35), `share`, `ai` (12 chacun), `distribute` (11), `myData`, `export` (7 chacun) | Règle à écrire dans `microcopy.md` §2.2 : **contractions dans les messages, aides et états** (« couldn’t », « doesn’t », « isn’t ») ; **forme pleine seulement pour insister** sur l'irréversible (« This cannot be undone. »). Puis harmoniser les 166 valeurs, avec la liste fournie au lot. |
| 4 | **P3** | **« Please »** dans 3 messages. Le ton de microcopy est direct, sans formule de politesse. | `errors.emailNotConfirmed` « Please confirm your email address first. » ; `ai.mention`, `ai.mentionModel` « …, please review » | « Confirm your email address first. » ; « AI-generated · check before publishing » (plus précis que « please review ») |

## Pas un écart

- « On Confluence Data Center » (`snippets.limit_confluence`) : c'est le nom d'un produit, on garde l'orthographe de la marque.
- `{{color}}` dans `editor.design.useColor` et `brand.proposed` : c'est un nom de variable, pas un texte affiché.
- « e.g. ! ? # @ » dans les règles de mot de passe : ce sont des exemples de caractères, pas une ponctuation à la française.

## Suite proposée

1. Le n° 2 tout de suite : 2 valeurs.
2. Le n° 1, après ton choix : traduction de la Console, ou décision « Console en français ».
3. Le n° 3 : je complète `microcopy.md` §2.2 avec la règle des contractions, puis un lot d'harmonisation.
4. Le n° 4, avec le n° 3.

Pas de code dans cet audit.

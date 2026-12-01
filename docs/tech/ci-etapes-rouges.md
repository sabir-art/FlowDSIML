# Étapes rouges de la CI et de la nuit : causes et correctifs

État au 1ᵉʳ décembre 2026, commit `5510b5b` de `main`. Sources : CI `46718105421` et contrôle de
nuit `e2e-complet` du même commit (181 tests lancés, 9 en échec).

Ce document donne le correctif exact de chaque test. Les fichiers de test ne sont pas modifiés ici :
les correctifs sont à appliquer par la session dev.

## Résumé

| Test | Où il échoue | Cause | Qui corrige |
|---|---|---|---|
| `bulle-precedent` | CI et nuit | Déjà corrigé par le dev | À intégrer sur `main` |
| `presentateur-complet` | CI et nuit | Déjà corrigé par le dev | À intégrer sur `main` |
| `onboarding-import` | CI et nuit | Déjà corrigé par le dev | À intégrer sur `main` |
| `adresse-demo` | Nuit | Test en retard sur l'interface | Dev, correctif 1 |
| `analytics-avance` | Nuit | Sélecteur ambigu dans le test | Dev, correctif 2 |
| `formation-contenu` | Nuit | Mesure de contraste prise pendant une animation | Dev, correctif 3 |
| `suggestions` | Nuit | Espace insécable non prévue par le test | Dev, correctif 4 |
| `cloche-build` | Nuit | Le workflow de nuit ne sert pas le build de production | Lead, correctif 5 |
| `espacements` | Nuit | Plafond de 900 s par test, le test dure environ 1 140 s | Lead, correctif 5 |

Aucun de ces six derniers échecs ne révèle un défaut de l'app : quatre viennent des tests, deux du
workflow de nuit. Les quatre correctifs de tests ont été vérifiés en local, sur des copies des
fichiers hors du dépôt, contre les serveurs de développement : chaque test passe en entier.

## Correctif 1 : `apps/web/e2e/adresse-demo.e2e.cjs`

**Cause.** Le test attend une ligne repliable « Adresse personnalisée ». Depuis la planche 2 de la
fenêtre Partager, l'adresse est une section toujours ouverte (`SharePage.tsx`, `AddressField` dans
`.shl-sec`), ce que `partager.e2e.cjs` vérifie déjà. Le bouton cherché n'existe plus.

**Correctif.** Supprimer les lignes 45 à 52 :

```js
  // §1.3 : l'adresse personnalisée est une ligne repliable du mode Lien
  const fold = page.getByRole('button', { name: 'Adresse personnalisée', exact: true });
  await fold.waitFor();
  ok(
    (await fold.getAttribute('aria-expanded')) === 'false',
    'ligne « Adresse personnalisée » repliée par défaut',
  );
  await fold.click();
```

et supprimer la ligne 97 :

```js
  await page.getByRole('button', { name: 'Adresse personnalisée', exact: true }).click();
```

Les lignes qui suivent (`#sh-slug`, puis `.sh-addr-ro` pour le rôle lecteur) attendent déjà le bon
élément. Résultat en local : 13 contrôles verts.

## Correctif 2 : `apps/web/e2e/analytics-avance.e2e.cjs`, ligne 490

**Cause.** Après l'enregistrement d'une alerte, `getByText('Clic sur le bouton d’action')` trouve
deux éléments : le nom de l'alerte dans la liste (`button.l19-al-name`) et la valeur d'une liste
déroulante « Quand » (`.fd-sel__value`). Playwright refuse un sélecteur ambigu.

**Correctif.** Viser la ligne de la liste par son rôle :

```js
// avant
await page.getByText('Clic sur le bouton d’action', { exact: true }).waitFor();
// après
await page.getByRole('button', { name: 'Clic sur le bouton d’action', exact: true }).waitFor();
```

Résultat en local : 75 contrôles verts.

## Correctif 3 : `apps/web/e2e/formation-contenu.e2e.cjs`, après la ligne 108

**Cause.** axe-core analyse la fenêtre « Publier » pendant son animation d'entrée. Les couleurs
mesurées sont des couleurs en cours de fondu (`#6c7783` au lieu du jeton `--fd-color-text-subtle`
`#5f6b78`), d'où un contraste de 4,24 pour 4,5 attendu. Fenêtre affichée, le contraste est conforme.

**Correctif.** Attendre la fin des animations de la fenêtre avant l'analyse :

```js
  const dlg = page.locator('dialog.gdpr-dialog[open]');
  await dlg.waitFor();
  // Fin de l'animation d'entrée : axe mesure les couleurs finales, pas celles du fondu
  await dlg.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
```

Résultat en local : 19 contrôles verts. Le même geste vaut pour tout test qui lance axe juste après
l'ouverture d'une fenêtre.

## Correctif 4 : `apps/web/e2e/suggestions.e2e.cjs`, ligne 183

**Cause.** Le texte affiché contient une espace insécable après « sur » (`locales/fr.json`, clé
`ai.suggest.limited`, conforme aux règles de typographie). L'expression du test attend une espace
ordinaire. La demande envoyée contient bien 100 textes : seule la comparaison du libellé échoue.

**Correctif.** Accepter les deux espaces :

```js
// avant
/^Analyse limitée aux 100 premiers textes sur 12\d : .* à partir de l’étape 2/.test(txt),
// après
/^Analyse limitée aux 100 premiers textes sur\s12\d : .* à partir de l’étape 2/.test(txt),
```

Résultat en local : 21 contrôles verts.

## Correctif 5 : `.github/workflows/e2e-complet.yml` (workflow de nuit)

**Causes.**

- `cloche-build` a besoin du build de production servi sur le port 5175. Le workflow de nuit ne lance
  que les serveurs de développement : connexion refusée.
- `espacements` dure environ 1 140 secondes ; la boucle coupe chaque test à 900 secondes (code 124).
- La tâche dure 7 190 secondes pour un plafond de 120 minutes : elle est à sa limite.

**Correctif.** `ci.yml` lance maintenant toute sa liste à chaque push et chaque nuit (121 tests sur
181, dont ces deux-là dans les bonnes conditions). Le workflow de nuit n'a plus qu'à lancer les
autres. Dans l'étape « Lancer tous les e2e », au début de la boucle :

```bash
for f in e2e/*.e2e.cjs; do
  # Déjà lancé par ci.yml, à chaque push et chaque nuit : pas de doublon ici
  grep -q "node $f" ../../.github/workflows/ci.yml && continue
  total=$((total + 1))
```

La nuit ne lance plus qu'une soixantaine de tests, et les deux échecs de workflow disparaissent.

## Les trois tests déjà corrigés par le dev

`bulle-precedent`, `presentateur-complet` et `onboarding-import` sont les seules étapes rouges de la
CI de `main`. Leurs corrections existent sur `claude/dev-mvp` et ne sont pas encore intégrées. Tant
qu'elles ne le sont pas, `main` reste rouge et le déploiement automatique ne part pas.

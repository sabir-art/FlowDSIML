# Textes anglais mis de côté

Décision D22 du propriétaire (16/12/2026), à la suite de D5 (l'outil est 100 % français) : les textes anglais
inutilisés sont **mis de côté, pas supprimés**.

- `en.json` : textes anglais de l'app web (`apps/web`), retirés de `apps/web/src/locales/` le 16/12/2026. L'app ne
  les chargeait plus depuis D5 (12/12).
- Copie **figée** : elle n'est pas tenue à jour avec `fr.json`. Les écrans écrits après D5 n'ont pas d'anglais.
- Ce dossier est hors de tout paquet : aucun build, aucun chargement. Un test de l'app
  (`apps/web/src/locales/archiveAnglais.test.ts`) empêche le retour de `en.json` dans l'app.
- Seul contrôle gardé : l'anglais britannique (`apps/web/src/locales/anglaisBritannique.test.ts`), pour que la copie
  reste propre si on la reprend.

## Pour reprendre l'anglais un jour

1. Replacer `en.json` dans `apps/web/src/locales/` et le charger dans `apps/web/src/i18n.ts`.
2. Lister les clés de `fr.json` absentes de `en.json` (écrans écrits depuis), puis les traduire.
3. Retirer la garde `archiveAnglais.test.ts` et rétablir les contrôles de parité retirés le 16/12 (voir
   `docs/tech/decisions-autonomes.md`, « Dette n°16 »).

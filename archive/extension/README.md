# Textes anglais de l'extension mis de côté

Décision D22 du propriétaire (16/12/2026), à la suite de D5 : l'extension s'affiche en français seul, quelle que soit la
langue du navigateur (version 0.3.8). Ses textes anglais sont **mis de côté, pas supprimés**.

- `enStrings.ts` : textes anglais de `apps/extension/lib/i18n.ts` (popup, barres, messages), déplacé tel quel.
- `verifyStrings.en.ts`, `videoReviewStrings.en.ts`, `reviewStrings.en.ts` : partie anglaise des fichiers du même nom
  de `apps/extension/lib/` (vérification HTML, revue vidéo, vérification des captures), retirée telle quelle.
- Copies **figées**, hors de tout paquet (aucun build, aucun contrôle de types). Un test de l'extension
  (`apps/extension/lib/francaisSeul.test.ts`) empêche leur retour.

## Pour reprendre l'anglais un jour

1. Replacer ces textes dans `apps/extension/lib/` et rétablir le choix selon `navigator.language` (i18n.ts et les trois
   fichiers de textes, la page de vérification des captures et la rédaction automatique de `clickCapture.ts`).
2. Compléter les clés ajoutées depuis en français.
3. Retirer la garde `francaisSeul.test.ts` et l'e2e `francais-seul.e2e.cjs`.

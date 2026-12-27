/** Nom du fichier d'une vignette choisie. À part de `cover.ts` : aucun accès à la base, lisible hors du navigateur. */

/** Étape dont vient une vignette choisie (lue dans son nom), ou null. */
export function coverStepId(path: string | null | undefined): string | null {
  const m = path?.match(/\/cover-([A-Za-z0-9-]+)-[a-z0-9]+\.webp$/);
  return m?.[1] ?? null;
}

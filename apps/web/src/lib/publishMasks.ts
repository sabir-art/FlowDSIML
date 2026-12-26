/**
 * Images masquées à la publication (pur, testé).
 * Une image masquée est publiée sous un nom qui porte la version du rendu des masques (« …-m2.webp ») : la page à jour
 * montre tout de suite ce rendu, quel que soit le cache. Le nom d'avant est réécrit avec la même image, pour les versions
 * qui le citent encore. finalize_publication applique la même règle au manifeste enregistré (migration
 * 20261226170000) : les deux restent identiques. Changer le rendu : monter la version ici et dans une migration.
 */

/** Nom publié d'une image masquée. */
export const maskedUrl = (url: string) => url.replace(/\.webp$/, '-m2.webp');
/** Nom publié de la page entière d'une étape masquée, tiré de l'image de l'étape (son nom change avec les masques). */
export const maskedFullPageUrl = (imageUrl: string) => imageUrl.replace(/\.webp$/, '-m2p.webp');

type ManifestStep = {
  image?: { url: string } | null;
  blurs?: unknown[] | null;
  options?: ({ fullPage?: { url?: string } | null } & Record<string, unknown>) | null;
  beforeAfter?: { before: { url: string }; beforeBlurs?: unknown[] | null } | null;
};

/** Partie d'une page entière que montre l'étape : ses masques y sont incrustés à la même place. Null : inconnue. */
export function fullPageFrame(fp: unknown): { x: number; y: number; w: number; h: number } | null {
  const { height, top, viewportHeight } = (fp ?? {}) as Record<string, unknown>;
  if (typeof height !== 'number' || typeof top !== 'number' || typeof viewportHeight !== 'number')
    return null;
  if (!(height > 0) || !(top >= 0) || !(viewportHeight > 0)) return null;
  return { x: 0, y: top / height, w: 1, h: viewportHeight / height };
}

/** Étape publiée (recadrage déjà appliqué) : ses images masquées sous leur nom à jour. */
export function bakeStepMasks<T extends ManifestStep>(step: T): T {
  const out = { ...step };
  if (step.blurs?.length && step.image) {
    out.image = { ...step.image, url: maskedUrl(step.image.url) };
    if (step.options?.fullPage?.url)
      out.options = {
        ...step.options,
        fullPage: { ...step.options.fullPage, url: maskedFullPageUrl(step.image.url) },
      };
  }
  if (step.beforeAfter?.beforeBlurs?.length)
    out.beforeAfter = {
      ...step.beforeAfter,
      before: { ...step.beforeAfter.before, url: maskedUrl(step.beforeAfter.before.url) },
    };
  return out;
}

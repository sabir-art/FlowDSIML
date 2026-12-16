/**
 * Dette 1 : recadrage réel à la publication (pur, testé).
 * Une capture recadrée est publiée découpée au cadre gardé, sous un nom à part (« …-r.webp »), pour ne
 * jamais remplacer l'image entière d'une version déjà en ligne. Le manifeste publié pointe vers elle, à la
 * taille du cadre, sans recadrage. finalize_publication applique la même règle au manifeste enregistré
 * (migration 20261216150000) : les deux restent identiques.
 */
import { asCrop, type CropRect } from '@flowdsiml/player-core';

/** Nom de la copie découpée d'une capture publiée. */
export const croppedUrl = (url: string) => url.replace(/\.webp$/, '-r.webp');

type ManifestStep = {
  image?: { url: string; width: number; height: number } | null;
  options?: ({ crop?: unknown } & Record<string, unknown>) | null;
};

/** Cadre à découper d'une étape (borné comme dans le lecteur), ou null. */
export function stepCut(step: ManifestStep): CropRect | null {
  if (!step.image || !/\.webp$/.test(step.image.url)) return null;
  return asCrop(step.options?.crop);
}

/** Étape publiée : copie découpée, taille du cadre, ni recadrage ni page entière. */
export function bakeStepCrop<T extends ManifestStep>(step: T): T {
  const c = stepCut(step);
  if (!c || !step.image) return step;
  const { crop: _crop, fullPage: _fullPage, ...options } = step.options ?? {};
  return {
    ...step,
    image: {
      ...step.image,
      url: croppedUrl(step.image.url),
      width: Math.max(1, Math.round(step.image.width * c.w)),
      height: Math.max(1, Math.round(step.image.height * c.h)),
    },
    options,
  };
}

/**
 * Images masquées à la publication (pur, testé).
 * Une image masquée est publiée sous un nom qui porte la version du rendu des masques (« …-m3.webp ») : la page à jour
 * montre tout de suite ce rendu, quel que soit le cache. Le nom d'avant est réécrit avec la même image, pour les versions
 * qui le citent encore. finalize_publication applique la même règle au manifeste enregistré (migration
 * 20261226171000) : les deux restent identiques. Changer le rendu : monter la version ici et dans une migration.
 */

import type { Mask } from '@flowdsiml/manifest';

/** Nom publié d'une image masquée. */
export const maskedUrl = (url: string) => url.replace(/\.webp$/, '-m3.webp');
/** Nom publié de la page entière d'une étape masquée, tiré de l'image de l'étape (son nom change avec les masques). */
export const maskedFullPageUrl = (imageUrl: string) => imageUrl.replace(/\.webp$/, '-m3p.webp');

/** Nom publié d'une image sans masque, recadrage ni image ajoutée, réduite à ses pixels (plainImage.ts). */
export const plainUrl = (url: string) => url.replace(/\.webp$/, '-c1.webp');

/** Copie réduite à ses pixels d'un logo de l'espace (PNG, JPEG ou WebP) : nom publié et adresse ; null pour un autre logo. */
export function plainLogo(demoId: string, url: string): { name: string; url: string } | null {
  const m =
    /^(https?:\/\/[^/]+\/storage\/v1\/object\/public\/)(?!published\/)(?:[^?#]+\/)([^/?#]+)\.(?:png|jpe?g|webp)$/i.exec(
      url,
    );
  const name = m && `${demoId}/assets/logo-${m[2]}-c1.webp`;
  return name ? { name, url: `${m[1]}published/${name}` } : null;
}

/** Nom publié d'une page HTML sans son titre ni ses descriptions d'origine (packages/core, plainPage). */
export const plainPageUrl = (url: string) => url.replace(/\.html$/, '-c1.html');

/** Nom de la même image avec la version précédente du rendu ; null pour une image sans masque. */
export const olderMasked = (url: string) =>
  /-m3p?\.webp$/.test(url) ? url.replace(/-m3(p?)\.webp$/, '-m2$1.webp') : null;

type ManifestStep = {
  image?: { url: string } | null;
  blurs?: unknown[] | null;
  options?: ({ fullPage?: { url?: string; masks?: Mask[] } | null } & Record<string, unknown>) | null;
  beforeAfter?: { before: { url: string }; beforeBlurs?: unknown[] | null } | null;
};

type Frame = { x: number; y: number; w: number; h: number };

/** La page entière n'est publiée que si l'étape la montre : animation de défilement, sans recadrage. */
export const showsFullPage = (options: ManifestStep['options']) =>
  (options?.animation as { type?: string } | null | undefined)?.type === 'scroll' && !options?.crop;

/**
 * Partie d'une page entière que montre l'étape (cadre du recadrage compris) : ses masques y sont incrustés à la même
 * place. Null : inconnue.
 */
export function fullPageFrame(fp: unknown, crop: Frame | null = null): Frame | null {
  const { height, top, viewportHeight } = (fp ?? {}) as Record<string, unknown>;
  if (typeof height !== 'number' || typeof top !== 'number' || typeof viewportHeight !== 'number')
    return null;
  if (!(height > 0) || !(top >= 0) || !(viewportHeight > 0)) return null;
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  return { x: c.x, y: (top + c.y * viewportHeight) / height, w: c.w, h: (c.h * viewportHeight) / height };
}

/**
 * Masques d'une page entière, placés dans la page : ceux de l'étape, sur l'écran capturé, puis ceux posés sur la page. Null :
 * place de l'écran capturé inconnue, l'étape a des masques qu'on ne saurait pas y mettre.
 */
export function pageMasks(blurs: unknown, fp: unknown, crop: Frame | null = null): Mask[] | null {
  const own = Array.isArray(blurs) ? (blurs as Mask[]) : [];
  const added = (fp as { masks?: Mask[] } | null | undefined)?.masks ?? [];
  if (!own.length) return added;
  const f = fullPageFrame(fp, crop);
  if (!f) return null;
  return [
    ...own.map((b) => ({ ...b, x: f.x + b.x * f.w, y: f.y + b.y * f.h, w: b.w * f.w, h: b.h * f.h })),
    ...added,
  ];
}

/**
 * Nom publié d'une page entière masquée. Il suit ses propres zones si elle en a (publish_demo change alors le nom de la page
 * à chaque changement) ; sinon l'image de l'étape, comme avant.
 */
export const maskedPageUrl = (step: ManifestStep): string => {
  const fp = step.options?.fullPage;
  return maskedFullPageUrl(fp?.masks?.length ? fp.url! : step.image!.url);
};

/** Étape publiée (recadrage déjà appliqué) : images masquées sous leur nom à jour, page entière si elle sert. */
export function bakeStepMasks<T extends ManifestStep>(step: T): T {
  const out = { ...step };
  if (step.options?.fullPage && !showsFullPage(step.options)) {
    const { fullPage: _fullPage, ...options } = step.options;
    out.options = options;
  }
  const fp = step.options?.fullPage;
  if (step.image && fp?.url && showsFullPage(step.options) && (step.blurs?.length || fp.masks?.length)) {
    // Les zones sont dans l'image : leur place n'est pas publiée
    const { masks: _masks, ...page } = fp;
    out.options = { ...step.options, fullPage: { ...page, url: maskedPageUrl(step) } };
  }
  if (step.blurs?.length && step.image) out.image = { ...step.image, url: maskedUrl(step.image.url) };
  if (step.beforeAfter?.beforeBlurs?.length)
    out.beforeAfter = {
      ...step.beforeAfter,
      before: { ...step.beforeAfter.before, url: maskedUrl(step.beforeAfter.before.url) },
    };
  return out;
}

/** Étape publiée : images de `plain` (noms d'origine) sous leur nom à jour. */
export function bakeStepPlain<T extends ManifestStep>(step: T, plain: ReadonlySet<string>): T {
  const out = { ...step };
  if (step.image && plain.has(step.image.url)) out.image = { ...step.image, url: plainUrl(step.image.url) };
  if (step.beforeAfter && plain.has(step.beforeAfter.before.url))
    out.beforeAfter = {
      ...step.beforeAfter,
      before: { ...step.beforeAfter.before, url: plainUrl(step.beforeAfter.before.url) },
    };
  return out;
}

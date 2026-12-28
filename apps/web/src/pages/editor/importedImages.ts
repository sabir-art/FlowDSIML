import type { StepRow } from './types';
import { asBeforeAfter } from './types';

/**
 * CR-02 : images importées d'une étape, sans détection automatique, et leur vérification à la main
 * (`element_meta.verifiedBy`, `verifiedAt`). La base repose le nom du compte connecté et efface la vérification quand l'image
 * change (migration 20261226130000) ; l'éditeur applique la même règle pour l'afficher tout de suite.
 */
type Row = Partial<StepRow>;
type Meta = { imported?: boolean; verifiedBy?: string; verifiedAt?: string } | null;

const imageOps = (s: Row) =>
  Array.isArray(s.html_ops) ? (s.html_ops as Array<{ op?: string }>).filter((o) => o?.op === 'image') : [];

/** Nombre d'images importées de l'étape. */
export function importedCount(s: Row): number {
  let n = 0;
  if (s.kind === 'before_after') {
    const src = asBeforeAfter(s.options).sources;
    n += [src.before, src.after].filter((x) => x?.kind === 'upload').length;
  }
  // REV-07 : image importée (« Importer une image », image ajoutée au rail)
  else if ((s.element_meta as Meta)?.imported) n += 1;
  // L28 051 : image remplacée dans une capture HTML (fichier importé, non vérifié)
  if (s.kind === 'html') n += imageOps(s).length;
  return n;
}

/** Qui a vérifié l'étape, et quand ; null : pas encore. */
export function verification(s: Row): { by: string | null; at: string } | null {
  const m = s.element_meta as Meta;
  return m?.verifiedAt ? { by: m.verifiedBy ?? null, at: m.verifiedAt } : null;
}

/** Images importées encore à vérifier dans la démo. */
export const unverifiedCount = (steps: readonly Row[]) =>
  steps.reduce((n, s) => n + (verification(s) ? 0 : importedCount(s)), 0);

const bare = (meta: StepRow['element_meta'] | undefined) => {
  const { verifiedBy: _by, verifiedAt: _at, ...rest } = (meta ?? {}) as Record<string, unknown>;
  return rest as StepRow['element_meta'];
};

/** `element_meta` cochée ou décochée. */
export const setVerified = (s: Row, by: string | null): StepRow['element_meta'] =>
  by
    ? ({
        ...(bare(s.element_meta) as object),
        verifiedBy: by,
        verifiedAt: new Date().toISOString(),
      } as StepRow['element_meta'])
    : bare(s.element_meta);

/** Ce que l'auteur a regardé : fichiers et recadrage (même liste que `private.step_image_key`). */
const imageKey = (s: Row) => {
  const o = (s.options ?? {}) as { crop?: unknown; beforeAfter?: { sources?: unknown } };
  return JSON.stringify([
    s.image_path ?? null,
    s.before_image_path ?? null,
    s.video_path ?? null,
    o.crop ?? null,
    o.beforeAfter?.sources ?? null,
    imageOps(s),
  ]);
};

/**
 * Modification d'une étape vérifiée : si l'image change, la vérification part avec elle. `row` : l'étape d'avant pour l'historique,
 * sans la vérification : annuler rend l'image, pas le fait de l'avoir regardée.
 */
export function dropVerification<T extends Row>(
  row: T | undefined,
  patch: Row,
): { row: T | undefined; patch: Row } {
  if (!row || !verification(row) || imageKey(row) === imageKey({ ...row, ...patch })) return { row, patch };
  return {
    row: { ...row, element_meta: bare(row.element_meta) },
    patch: { ...patch, element_meta: bare(patch.element_meta ?? row.element_meta) },
  };
}

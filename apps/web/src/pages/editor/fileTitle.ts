/**
 * Étapes importées (arbitrage UX du 25/12, point 7) : le nom du fichier sert de titre (« devis-1.png » → « devis 1 »),
 * jamais de texte alternatif : il n'aide pas un lecteur d'écran. Tant que le titre est celui du fichier, la capture dit
 * « Capture d'écran de l'étape 1 ». Le texte est posé à la publication, avec le bon numéro, et retiré dès que l'étape
 * a un vrai titre.
 */
import type { StepRow } from './types';

/** Titre tiré du nom d'un fichier : sans extension, « - » et « _ » en espaces. */
export function titleFromFile(name: string): string {
  return name
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[-_\s]+/g, ' ')
    .trim()
    .slice(0, 200);
}

type Step = Pick<StepRow, 'id' | 'kind' | 'title' | 'element_meta'> & { alt_text?: string | null };
const AUTO = /^Capture d’écran de l’étape \d+$/;
/** Texte posé d'office : montré comme un exemple dans le champ, pas comme une saisie. */
export const isAutoAlt = (alt: string | null | undefined) => AUTO.test(alt ?? '');

/** Le titre est encore le nom du fichier importé. */
export function titledByFile(step: Step): boolean {
  const file = (step.element_meta as { file_name?: unknown } | null)?.file_name;
  return (
    step.kind === 'image' && typeof file === 'string' && !!step.title && step.title === titleFromFile(file)
  );
}

/** Texte alternatif d'office de l'étape (rang à partir de 0), ou null si son titre suffit. */
export const autoAlt = (step: Step, index: number) =>
  titledByFile(step) ? `Capture d’écran de l’étape ${index + 1}` : null;

/** Textes alternatifs à écrire avant de publier ; un texte saisi par la personne n'est jamais touché. */
export function altPatches(steps: Step[]): Array<{ id: string; alt_text: string | null }> {
  return steps.flatMap((s, i) => {
    if (s.alt_text && !isAutoAlt(s.alt_text)) return [];
    const next = autoAlt(s, i);
    return next === (s.alt_text || null) ? [] : [{ id: s.id, alt_text: next }];
  });
}

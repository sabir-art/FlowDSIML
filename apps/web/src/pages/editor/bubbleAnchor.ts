/**
 * « Bulle à placer » (spec bulle-a-placer-0430) : `steps.options.anchor`. « missing » : l'extension n'a pas posé la bulle,
 * l'élément cliqué était caché ; « center » : « Ce n'est pas une étape à clic ». Dans les deux cas la ligne `hotspots`
 * existe avec son texte, sa position ne compte pas et le lecteur la montre au centre. Fonctions pures.
 */
import type { StepRow } from './types';

type WithOptions = { options?: unknown };
const anchorOf = (s: WithOptions | undefined) =>
  (s?.options as { anchor?: unknown } | null | undefined)?.anchor;

/** Bulle que l'auteur doit encore placer. */
export const toPlace = (s: WithOptions | undefined): boolean => anchorOf(s) === 'missing';
/** Bulle sans emplacement : rien à montrer sur l'écran. */
export const unanchored = (s: WithOptions | undefined): boolean => toPlace(s) || anchorOf(s) === 'center';

/** Options de l'étape une fois la bulle placée (`null`) ou centrée. */
export function anchorOptions(s: Pick<StepRow, 'options'>, anchor: 'center' | null): StepRow['options'] {
  const { anchor: _a, anchorWhy: _w, ...rest } = (s.options ?? {}) as Record<string, unknown>;
  return (anchor ? { ...rest, anchor } : rest) as StepRow['options'];
}

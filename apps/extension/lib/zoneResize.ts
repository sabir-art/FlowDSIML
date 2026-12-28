import type { RelRect } from './geometry';

/**
 * 0.4.33 (spec ext-verification-une-capture, ajout du 28/12 au soir) : une zone agrandie se réduit à la main, par
 * ses coins ou au clavier. Rien ne devine la place de la donnée : l'auteur regarde l'image. Tout est en parts de
 * l'image (0 à 1).
 */

export type Corner = 'nw' | 'ne' | 'sw' | 'se';
export type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const round = (n: number) => Math.round(n * 1e5) / 1e5;
const box = (x1: number, y1: number, x2: number, y2: number): RelRect => ({
  x: round(x1),
  y: round(y1),
  w: round(x2 - x1),
  h: round(y2 - y1),
});

/** Coin tiré jusqu'au point `to` ; le coin opposé ne bouge pas, la zone garde au moins `min` de côté. */
export function dragCorner(
  rect: RelRect,
  corner: Corner,
  to: { x: number; y: number },
  min: { w: number; h: number },
): RelRect {
  let [x1, y1, x2, y2] = [rect.x, rect.y, rect.x + rect.w, rect.y + rect.h];
  if (corner.includes('w')) x1 = Math.min(clamp01(to.x), x2 - min.w);
  else x2 = Math.max(clamp01(to.x), x1 + min.w);
  if (corner.includes('n')) y1 = Math.min(clamp01(to.y), y2 - min.h);
  else y2 = Math.max(clamp01(to.y), y1 + min.h);
  return box(Math.max(0, x1), Math.max(0, y1), Math.min(1, x2), Math.min(1, y2));
}

/**
 * Maj + flèche : le bord opposé à la flèche avance dans son sens, de `step`. Flèche droite, le bord gauche avance
 * vers la droite ; flèche haut, le bord bas remonte. Chaque bord se règle ainsi, et la zone ne fait que réduire.
 */
export function nudgeEdge(
  rect: RelRect,
  key: ArrowKey,
  step: { x: number; y: number },
  min: { w: number; h: number },
): RelRect {
  let [x1, y1, x2, y2] = [rect.x, rect.y, rect.x + rect.w, rect.y + rect.h];
  if (key === 'ArrowRight') x1 = Math.min(x1 + step.x, x2 - min.w);
  if (key === 'ArrowLeft') x2 = Math.max(x2 - step.x, x1 + min.w);
  if (key === 'ArrowDown') y1 = Math.min(y1 + step.y, y2 - min.h);
  if (key === 'ArrowUp') y2 = Math.max(y2 - step.y, y1 + min.h);
  // Zone déjà plus petite que le minimum : inchangée
  if (x2 - x1 > rect.w + 1e-9 || y2 - y1 > rect.h + 1e-9) return rect;
  return box(x1, y1, x2, y2);
}

export const sameRect = (a: RelRect, b: RelRect) =>
  (['x', 'y', 'w', 'h'] as const).every((k) => Math.abs(a[k] - b[k]) < 1e-4);

/** La zone couvre-t-elle, même en partie, l'élément cliqué (ou le point du clic, sans élément) ? */
export function coversTarget(
  rect: RelRect,
  element: RelRect | null,
  click: { x: number; y: number } | null,
): boolean {
  if (element)
    return (
      rect.x < element.x + element.w &&
      element.x < rect.x + rect.w &&
      rect.y < element.y + element.h &&
      element.y < rect.y + rect.h
    );
  return (
    !!click &&
    click.x >= rect.x &&
    click.x <= rect.x + rect.w &&
    click.y >= rect.y &&
    click.y <= rect.y + rect.h
  );
}

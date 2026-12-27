/**
 * Zones masquées d'une page entière (DEF-01) : place et taille, en parts de la page, comptées en pixels de la page (pas de
 * l'écran) : le résultat ne dépend pas du zoom. Pur, testé.
 */
import { MASK_INTENSITY } from '@flowdsiml/manifest';
import type { MaskRect } from '../types';

/** Taille de la page en pixels CSS, telle que son site l'affichait. */
export interface PageSize {
  w: number;
  h: number;
}
type Point = { x: number; y: number };

/** Côté minimal d'une zone, en pixels de la page. */
const MIN = 8;
/** Zone posée par « Ajouter une zone ». */
const NEW = { w: 240, h: 80 };

const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
/** Au centième de pixel sur la plus haute page gardée. */
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** L'image de la page peut être plus fine que la page (écran à haute densité) : `viewport` donne sa vraie largeur. */
export function pageSize(
  fp: { width: number; height: number },
  viewport: { width?: unknown } | null | undefined,
): PageSize {
  const w = typeof viewport?.width === 'number' && viewport.width > 0 ? viewport.width : fp.width;
  return { w, h: (fp.height * w) / fp.width };
}

export const moveZone = (z: MaskRect, to: Point): MaskRect => ({
  ...z,
  x: r6(clamp(to.x, 1 - z.w)),
  y: r6(clamp(to.y, 1 - z.h)),
});

/** Zone entre un coin fixe et un point, jamais plus petite que 8 px, jamais hors de la page. */
export function resizeZone(z: MaskRect, fixed: Point, to: Point, size: PageSize): MaskRect {
  const side = (a: number, b: number, px: number): [number, number] => {
    const min = Math.min(1, MIN / px);
    const end = clamp(b, 1);
    const len = Math.max(min, Math.abs(end - a));
    const start = end >= a ? Math.min(a, 1 - len) : Math.max(0, a - len);
    return [r6(start), r6(len)];
  };
  const [x, w] = side(fixed.x, to.x, size.w);
  const [y, h] = side(fixed.y, to.y, size.h);
  return { ...z, x, y, w, h };
}

/** Zone tracée : intensité de départ, comme sur le canevas. */
export const drawnZone = (r: { x: number; y: number; w: number; h: number }, size: PageSize): MaskRect =>
  resizeZone(
    { ...r, intensity: MASK_INTENSITY.initial },
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y + r.h },
    size,
  );

/** Zone de 240 × 80 px au centre de la partie visible (`seen`, en parts de la page). */
export function centredZone(seen: { x: number; y: number; w: number; h: number }, size: PageSize): MaskRect {
  const w = Math.min(1, NEW.w / size.w);
  const h = Math.min(1, NEW.h / size.h);
  return moveZone(
    { x: 0, y: 0, w: r6(w), h: r6(h), intensity: MASK_INTENSITY.initial },
    { x: seen.x + seen.w / 2 - w / 2, y: seen.y + seen.h / 2 - h / 2 },
  );
}

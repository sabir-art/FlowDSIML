/**
 * VIDEO-ZOOM-01 §5 : zoom du canevas. « Ajuster » met la capture entière dans la zone, sans plafond ;
 * 100 % est la taille réelle de la capture (sa largeur divisée par la densité d'écran).
 */

/** Niveaux du menu, après « Ajuster » (7 entrées en tout). */
export const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200] as const;
/** Bornes de la molette et du pincement (pas de 10 %). */
export const WHEEL_MIN = 25;
export const WHEEL_MAX = 400;
export const WHEEL_STEP = 10;

export type ZoomLevel = 'fit' | number;

/** Niveau suivant (dir 1) ou précédent (dir −1) du menu, à partir du pourcentage affiché. */
export function stepLevel(percent: number, dir: 1 | -1): number {
  if (dir > 0) return ZOOM_LEVELS.find((l) => l > percent + 0.5) ?? ZOOM_LEVELS[ZOOM_LEVELS.length - 1]!;
  return [...ZOOM_LEVELS].reverse().find((l) => l < percent - 0.5) ?? ZOOM_LEVELS[0]!;
}

/** Molette ou pincement : ± 10 % du pourcentage affiché, entre 25 et 400 %. */
export function wheelLevel(percent: number, deltaY: number): number {
  const next = Math.round(percent) + (deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP);
  return Math.min(WHEEL_MAX, Math.max(WHEEL_MIN, next));
}

/**
 * Plafond de largeur du cadre en « Ajuster » imposé par la hauteur de la zone (contain). `chrome` est la
 * hauteur du cadre hors capture (barre d'adresse), `ratio` le rapport largeur / hauteur de la capture. La largeur
 * elle-même est `min(100 %, plafond)` : le 100 % suit la zone sans attendre (panneau ouvert ou fermé).
 */
export function fitCap(availH: number, chrome: number, ratio: number): number | null {
  if (!(ratio > 0) || !(availH > chrome)) return null;
  return Math.max(0, Math.floor((availH - chrome) * ratio));
}

/** Largeur réelle en pixels CSS : la largeur de la capture divisée par sa densité d'écran. */
export function cssWidth(pixels: number, dpr: number | null | undefined): number {
  const d = dpr && dpr > 0 ? dpr : 1;
  return pixels > 0 ? pixels / d : 0;
}

/**
 * Défilement qui garde sous le pointeur le même point de la capture après un changement de taille.
 * `before` et `after` : position du cadre dans la zone (bord gauche ou haut) et sa taille.
 */
export function keepUnderPointer(
  pointer: number,
  before: { start: number; size: number },
  after: { start: number; size: number },
): number {
  if (!(before.size > 0)) return 0;
  const frac = (pointer - before.start) / before.size;
  return after.start + frac * after.size - pointer;
}

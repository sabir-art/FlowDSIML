import { ASSISTANT_WIDTH } from '../../lib/profilePrefs';

/**
 * AGENT-01 §6.1 : largeur du panneau de l'assistant. Logique pure (testée par panelWidth.test.ts).
 *  - 360 px par défaut, 320 au moins, 560 au plus ;
 *  - jamais plus que ce qui laisse 560 px au canevas ; sous 1 280 px, le panneau passe par-dessus le canevas et
 *    en laisse toujours 400 px visibles à gauche ;
 *  - pas de 16 px au clavier, 64 avec Maj ; la largeur par défaut attire à ± 8 px pendant le glisser.
 */
export const WIDTH = ASSISTANT_WIDTH;
export const STEP = 16;
export const STEP_FAST = 64;
export const SNAP = 8;
/** Sous cette largeur de fenêtre, le panneau passe au-dessus du canevas (shell-outils.css). */
export const OVERLAY_BELOW = 1280;
const CANVAS_MIN = 560;
const CANVAS_MIN_OVERLAY = 400;

/**
 * Maximum du moment. `room` : largeur laissée au panneau et au canevas ensemble (corps de l'éditeur, moins le rail
 * et la colonne des étapes) ; en superposition, `room` est la largeur du corps moins le rail.
 */
export function maxWidth(room: number, overlay: boolean): number {
  const keep = overlay ? CANVAS_MIN_OVERLAY : CANVAS_MIN;
  return Math.max(WIDTH.min, Math.min(WIDTH.max, Math.floor(room - keep)));
}

export function clampWidth(w: number, max: number): number {
  return Math.round(Math.min(max, Math.max(WIDTH.min, w)));
}

/** Pendant le glisser : la largeur par défaut attire à ± 8 px. */
export function snapWidth(w: number): number {
  return Math.abs(w - WIDTH.default) <= SNAP ? WIDTH.default : w;
}

/**
 * Touche de la poignée (à gauche du panneau) : ← élargit, → rétrécit, Maj : 64 px, Début : minimum, Fin : maximum,
 * Entrée : largeur par défaut. null : touche sans effet.
 */
export function keyWidth(key: string, shift: boolean, width: number, max: number): number | null {
  const step = shift ? STEP_FAST : STEP;
  if (key === 'ArrowLeft') return clampWidth(width + step, max);
  if (key === 'ArrowRight') return clampWidth(width - step, max);
  if (key === 'Home') return WIDTH.min;
  if (key === 'End') return max;
  if (key === 'Enter') return clampWidth(WIDTH.default, max);
  return null;
}

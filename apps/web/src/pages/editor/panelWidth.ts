import { ASSISTANT_WIDTH } from '../../lib/profilePrefs';

/**
 * AGENT-01 §6.1 : largeur du panneau de l'assistant. Logique pure (testée par panelWidth.test.ts).
 *  - 360 px par défaut, 320 au moins, 560 au plus ;
 *  - jamais plus que ce qui laisse 560 px au canevas ; le panneau pousse toujours le canevas (ED-02, 25/12) ;
 *  - le maximum ne descend jamais sous 360 px (spec §6.1, recette UX du 08/12) : sans la place, la poignée va de
 *    320 à 360 et le bouton « Élargir le panneau » est masqué ;
 *  - pas de 16 px au clavier, 64 avec Maj ; la largeur par défaut attire à ± 8 px pendant le glisser.
 */
export const WIDTH = ASSISTANT_WIDTH;
export const STEP = 16;
export const STEP_FAST = 64;
export const SNAP = 8;
const CANVAS_MIN = 560;
/** Rail d'outils, à droite. */
const RAIL = 48;
/** Largeur des panneaux d'outil autres que l'assistant (shell-outils.css). */
const TOOL = 320;

/**
 * ED-02 : sous cette largeur de fenêtre, un panneau ouvert ne laisserait plus 560 px au canevas. La colonne des étapes
 * (`steps` px) se replie alors d'office à 48 px, le temps que le panneau reste ouvert.
 */
export const foldBelow = (steps: number, assistant: boolean) =>
  steps + CANVAS_MIN + (assistant ? WIDTH.default : TOOL) + RAIL;

/**
 * Maximum du moment. `room` : largeur laissée au panneau et au canevas ensemble (corps de l'éditeur, moins le rail
 * et la colonne des étapes).
 */
export function maxWidth(room: number): number {
  return Math.max(WIDTH.default, Math.min(WIDTH.max, Math.floor(room - CANVAS_MIN)));
}

/** « Élargir le panneau » n'a de sens que si le maximum dépasse la largeur par défaut. */
export const canWiden = (max: number) => max > WIDTH.default;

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

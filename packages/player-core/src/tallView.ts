/**
 * LM-02 : cadrage automatique d'une capture sur petit écran, dans une scène plus haute que la capture. L'image occupe
 * le haut de la scène à sa taille entière, puis elle est agrandie (×2 au moins, plus s'il le faut pour couvrir la
 * scène), l'élément montré au centre tant que l'image va jusqu'aux bords. Pur.
 */
import type { Box } from './index';

/** Agrandissement minimal : les libellés du logiciel restent lisibles (L38-11). */
const MIN_SCALE = 2;

/** k : hauteur de l'image entière, en fraction de la hauteur de la scène (1 au plus). */
export function tallView(focus: Box, k: number): { x: number; y: number; scale: number } {
  const seen = 1 / Math.min(1, k || 1);
  const scale = Math.max(MIN_SCALE, seen);
  // Origine du zoom sur un axe : `part` est la longueur visible, en fraction de l'image entière sur cet axe
  const origin = (c: number, part: number) => {
    const shift = Math.min(0, Math.max(part - scale, part / 2 - c * scale));
    return shift / (1 - scale);
  };
  return { x: origin(focus.x + focus.w / 2, 1), y: origin(focus.y + focus.h / 2, seen), scale };
}

/** Boîte de l'image (déjà agrandie) vers la scène plus haute. */
export const toTall = <T extends Box>(b: T, k: number): T => (k < 1 ? { ...b, y: b.y * k, h: b.h * k } : b);

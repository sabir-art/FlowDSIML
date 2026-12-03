/**
 * VIDEO-ZOOM-01 §1b : position et taille de la bulle webcam choisies dans la barre de capture, gardées pour la
 * personne (stockage de l'extension) et envoyées avec la vidéo.
 */
export type CamPos = 'tl' | 'tr' | 'bl' | 'br';
export type CamSize = 's' | 'm' | 'l';
export interface CamLook {
  pos: CamPos;
  size: CamSize;
}
export const CAM_LOOK_KEY = 'fd.webcamLook';
export const POS: CamPos[] = ['tl', 'tr', 'bl', 'br'];
export const SIZES: CamSize[] = ['s', 'm', 'l'];

/** Réglages lus dans le stockage ; valeurs par défaut de la spec (en bas à droite, Moyenne). */
export function asCamLook(raw: unknown): CamLook {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    pos: POS.find((p) => p === o.pos) ?? 'br',
    size: SIZES.find((x) => x === o.size) ?? 'm',
  };
}

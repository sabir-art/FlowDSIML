import { browser } from 'wxt/browser';
import { readPref, writePref } from './pagePrefs';

/**
 * Lot 15 : petits états d'une capture que la barre garde d'une page à l'autre (elle est reposée à chaque
 * page). Rangés dans le stockage local de l'extension, remis à zéro au démarrage de chaque capture :
 * ils ne survivent donc jamais à la capture qui les a posés.
 *  - barre réduite en pastille (P6) ;
 *  - bulle « Même écran » déjà montrée (P2, une fois par capture).
 */
export const BAR_MIN_KEY = 'fd.barMin';
export const SAME_SCREEN_KEY = 'fd.sameScreenTold';
/** 0.4.29 : bulle « Menu ouvert : ce n'est pas une nouvelle étape » déjà montrée (une fois par capture). */
export const MENU_NOTE_KEY = 'fd.menuNoteTold';

/** Au démarrage d'une capture : aucun état de la précédente. */
export const resetCaptureFlags = () =>
  browser.storage.local.remove([BAR_MIN_KEY, SAME_SCREEN_KEY, MENU_NOTE_KEY]).catch(() => undefined);

/** Lu et écrit par la barre dans la page : par message au service (lib/pagePrefs.ts, S7). */
export function captureFlag(key: string): Promise<boolean> {
  return readPref<boolean>(key);
}

export function setCaptureFlag(key: string, on: boolean): void {
  writePref(key, on);
}

import { browser } from 'wxt/browser';

/**
 * Lot 15 : petits états d'une capture que la barre garde d'une page à l'autre (elle est reposée à chaque
 * page). Rangés dans le stockage local de l'extension, remis à zéro au démarrage de chaque capture :
 * ils ne survivent donc jamais à la capture qui les a posés.
 *  - barre réduite en pastille (P6) ;
 *  - bulle « Même écran » déjà montrée (P2, une fois par capture).
 */
export const BAR_MIN_KEY = 'fd.barMin';
export const SAME_SCREEN_KEY = 'fd.sameScreenTold';

/** Au démarrage d'une capture : aucun état de la précédente. */
export const resetCaptureFlags = () =>
  browser.storage.local.remove([BAR_MIN_KEY, SAME_SCREEN_KEY]).catch(() => undefined);

export async function captureFlag(key: string): Promise<boolean> {
  return (await browser.storage.local.get(key).catch(() => ({}) as Record<string, unknown>))[key] === true;
}

export function setCaptureFlag(key: string, on: boolean): void {
  void (on ? browser.storage.local.set({ [key]: true }) : browser.storage.local.remove(key)).catch(
    () => undefined,
  );
}

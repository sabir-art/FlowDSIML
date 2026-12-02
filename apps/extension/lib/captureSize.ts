import { browser } from 'wxt/browser';

/**
 * VIDEO-ZOOM-01 §4 : la vidéo est capturée à la taille réelle de l'onglet (pixels de l'écran), plafonnée à 1 080 px
 * de haut (au-delà, réduction proportionnelle), sans bande. Dimensions paires (exigées par l'encodeur).
 */
export const MAX_HEIGHT = 1080;

export type Size = { w: number; h: number };

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/** Taille de capture pour un onglet de `w` × `h` pixels CSS sur un écran de densité `dpr`. */
export function captureSize(w: number, h: number, dpr = 1): Size | null {
  if (!(w > 0 && h > 0)) return null;
  const k = dpr > 0 && Number.isFinite(dpr) ? dpr : 1;
  let pw = w * k;
  let ph = h * k;
  if (ph > MAX_HEIGHT) {
    pw = (pw * MAX_HEIGHT) / ph;
    ph = MAX_HEIGHT;
  }
  return { w: even(pw), h: even(ph) };
}

/** Taille de l'onglet (fenêtre de la page) et densité de son écran ; null si la page ne se lit pas. */
export async function tabCaptureSize(tabId: number): Promise<Size | null> {
  try {
    const [r] = await browser.scripting.executeScript({
      target: { tabId },
      func: () => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }),
    });
    const v = r?.result as { w: number; h: number; dpr: number } | undefined;
    return v ? captureSize(v.w, v.h, v.dpr) : null;
  } catch {
    const t = await browser.tabs.get(tabId).catch(() => null);
    return t?.width && t.height ? captureSize(t.width, t.height) : null;
  }
}

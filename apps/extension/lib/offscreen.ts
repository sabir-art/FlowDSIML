import { browser, type Browser } from 'wxt/browser';

// ===== F7 : vidéo de l'onglet (document hors écran) =====
export async function ensureOffscreen() {
  const c = browser;
  if (await c.offscreen.hasDocument?.()) return;
  await c.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA' as Browser.offscreen.Reason],
    justification: "Enregistrer la vidéo de l'onglet choisi (tabCapture), le micro et la webcam si demandés.",
  });
}
export async function closeOffscreen() {
  if (await browser.offscreen.hasDocument?.()) await browser.offscreen.closeDocument();
}

/**
 * Pages que l'extension ne peut pas capturer, connues d'avance par leur adresse (décision UX du 19/12) : on ne
 * tente pas la capture, le popup dit « Cette page ne peut pas être capturée ». Pages internes du navigateur
 * (chrome://, edge://, about:, view-source:…), boutique d'extensions de Chrome, document PDF ouvert dans le
 * lecteur de Chrome. Un refus inattendu sur une page ordinaire garde son propre message (errStart).
 */

/** Code d'erreur du service quand l'adresse est interdite ; le popup l'affiche en bandeau « page impossible ». */
export const PAGE_NOT_CAPTURABLE = 'PAGE_NOT_CAPTURABLE';

export function canCapture(url: string | null | undefined): boolean {
  if (!url) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  // chrome://, edge://, about:, view-source:, chrome-extension://, file://… : seules les pages web se capturent
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  // Boutique d'extensions : Chrome y interdit tout script d'extension
  if (host === 'chromewebstore.google.com') return false;
  if (host === 'chrome.google.com' && u.pathname.startsWith('/webstore')) return false;
  // Document PDF : affiché par le lecteur de Chrome, où rien ne peut être posé
  if (/\.pdf$/i.test(u.pathname)) return false;
  return true;
}

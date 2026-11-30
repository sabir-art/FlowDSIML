/**
 * Sandbox v2, étape 4 (docs/tech/sandbox-v2.md §10) : destinations qu'aucune capture n'ouvre jamais d'elle-
 * même. Partagée par la capture en série de l'extension (linkedPages) et le plan de l'éditeur (« Liens sans
 * page » : pas de « Capturer cette page » sur ces liens, décision du chef).
 */

/** Libellés et chemins d'action : jamais ouverts par la capture en série (déconnexion, suppression…). */
const RISKY_WORDS =
  /(^|[^a-z])(log-?out|sign-?out|logoff|deconnexion|déconnexion|se deconnecter|se déconnecter|delete|remove|destroy|supprimer|suppression|effacer|unsubscribe|desabonner|désabonner|desinscri|désinscri|reset|revoke|revoquer|révoquer)([^a-z]|$)/i;
/** Fichiers à télécharger : pas des pages. */
const FILE =
  /\.(pdf|zip|gz|tar|rar|7z|exe|dmg|msi|apk|csv|xlsx?|docx?|pptx?|odt|ods|mp4|mp3|wav|mov|avi|png|jpe?g|gif|webp|svg|ics)$/i;

/** Une destination à ne jamais ouvrir automatiquement : déconnexion, suppression, désabonnement, fichier. */
export function isRisky(url: string, label = ''): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  const path = decodeURIComponent(u.pathname + u.search + u.hash).toLowerCase();
  return (
    RISKY_WORDS.test(path.replace(/[/_.?=&#]/g, ' ')) || RISKY_WORDS.test(label) || FILE.test(u.pathname)
  );
}

/**
 * Pages liées, variante B (spec du 30/11) : raison pour laquelle un lien n'est jamais ouvert par la capture
 * en série, dans l'ordre d'affichage du résumé. `origin` : site capturé (autre site, e-mail : hors du site).
 */
export type RiskReason = 'logout' | 'delete' | 'unsubscribe' | 'external' | 'email' | 'file';
export const RISK_REASONS: RiskReason[] = ['logout', 'delete', 'unsubscribe', 'external', 'email', 'file'];
const LOGOUT =
  /(^|[^a-z])(log-?out|sign-?out|logoff|deconnexion|déconnexion|se deconnecter|se déconnecter)([^a-z]|$)/i;
const UNSUB = /(^|[^a-z])(unsubscribe|desabonner|désabonner|desinscri|désinscri)/i;

export function riskReason(url: string, label = '', origin?: string): RiskReason | null {
  if (/^mailto:/i.test(url.trim())) return 'email';
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol === 'mailto:') return 'email';
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (origin && u.origin !== origin) return 'external';
  const path = decodeURIComponent(u.pathname + u.search + u.hash)
    .toLowerCase()
    .replace(/[/_.?=&#]/g, ' ');
  const words = `${path} ${label}`;
  if (LOGOUT.test(words)) return 'logout';
  if (UNSUB.test(words)) return 'unsubscribe';
  if (FILE.test(u.pathname)) return 'file';
  if (RISKY_WORDS.test(words)) return 'delete';
  return null;
}

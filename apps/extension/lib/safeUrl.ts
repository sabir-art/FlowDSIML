import { matchText } from '@flowdsiml/core';

/**
 * Lot 15 : adresse de page enregistrée avec une étape, sans les valeurs sensibles. Un formulaire envoyé
 * par l'adresse (méthode GET) y écrit ce qu'on a tapé, mot de passe compris
 * (« …/confirmation?email=…&password=… ») : l'adresse partait telle quelle avec l'étape. Les valeurs
 * d'un paramètre au nom sensible, et celles où une donnée personnelle est reconnue (e-mail, téléphone…),
 * sont remplacées par « *** ». Le reste de l'adresse ne change pas.
 */

/** Noms de paramètres dont la valeur ne s'enregistre jamais. */
const SECRET_NAME =
  /pass|pwd|secret|token|jeton|api[-_]?key|\bkey\b|auth|session|\bsid\b|\bcode\b|\botp\b|signature|\bsig\b|credential/i;

export const MASKED = '***';

/** Masque les valeurs sensibles d'une suite « a=1&b=2 » ; null si rien n'a changé. */
function maskQuery(query: string): string | null {
  const params = new URLSearchParams(query);
  let changed = false;
  for (const [name, value] of [...params]) {
    if (!value || value === MASKED) continue;
    if (SECRET_NAME.test(name) || matchText(value, name).length) {
      // set() remplace toutes les valeurs du même nom : un nom sensible n'en garde aucune
      params.set(name, MASKED);
      changed = true;
    }
  }
  return changed ? params.toString() : null;
}

export function safePageUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (u.username || u.password) {
    u.username = '';
    u.password = '';
  }
  const search = maskQuery(u.search.slice(1));
  if (search !== null) u.search = search;
  // Ancre d'une application à page unique (« #/connexion?jeton=… ») ou retour d'identification
  // (« #access_token=… ») : mêmes règles sur la partie « a=1&b=2 »
  const hash = u.hash.slice(1);
  const cut = hash.indexOf('?');
  const tail = cut >= 0 ? hash.slice(cut + 1) : hash.includes('=') && !hash.includes('/') ? hash : '';
  const masked = tail ? maskQuery(tail) : null;
  if (masked !== null) u.hash = (cut >= 0 ? hash.slice(0, cut + 1) : '') + masked;
  return u.href;
}

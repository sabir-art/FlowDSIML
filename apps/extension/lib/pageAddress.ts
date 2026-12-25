import { normUrl } from './linkedPages';
import { safePageUrl } from './safeUrl';

/** Même page, hors ancre (la copie menu ouvert garde l'adresse de la page). */
export function sameAddress(a: string, b: string): boolean {
  try {
    const x = new URL(a);
    const y = new URL(b);
    return x.origin === y.origin && x.pathname === y.pathname && x.search === y.search;
  } catch {
    return false;
  }
}

/** Pages liées : même page (barre finale et ancre seule ignorées, route « #/… » gardée). */
export function samePage(a: string, b: string): boolean {
  return normUrl(a) === normUrl(b) || sameAddress(a, b);
}

/**
 * Adresse d'une page à montrer à l'auteur (page manquante du parcours) : domaine et chemin, sans paramètres ni
 * ancre, passée par le même masquage que les autres adresses, 48 caractères au plus.
 */
export function shortAddress(url: string, max = 48): string {
  try {
    const u = new URL(safePageUrl(url));
    const text = (u.host + u.pathname).replace(/\/$/, '');
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  } catch {
    return '';
  }
}

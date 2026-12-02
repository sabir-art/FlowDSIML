import { normUrl } from '@/lib/linkedPages';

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

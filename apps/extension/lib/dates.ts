import { formatDateWith } from '@flowdsiml/core';

/**
 * Dates écrites par l'extension, toujours par la fonction commune de l'app : le premier jour du mois s'écrit
 * « 1er » (« 1er janv. », « 1er janv. 2027 »), ce que `Intl` seul ne fait pas (« 1 janv. »).
 */

/** « 24 déc. », « 1er janv. » : carte « Une capture n'a pas été envoyée » du popup. */
export const shortDay = (d: Date): string => formatDateWith('fr-FR', { day: 'numeric', month: 'short' }, d);

/** « 23 nov. 2026 », « 1er janv. 2027 » : titre par défaut d'une capture de page. */
export const shortDate = (d: Date): string =>
  formatDateWith('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }, d);

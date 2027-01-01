import { formatDateWith } from '@flowdsiml/core';

/**
 * Dates écrites par l'extension, toujours par la fonction commune de l'app : le premier jour du mois s'écrit
 * « 1er » (« 1er janv. », « 1er janv. 2027 »), ce que `Intl` seul ne fait pas (« 1 janv. »).
 */

/**
 * Date courte (règle de `docs/ux/microcopy.md`) : sans l'année si c'est l'année en cours (« 24 nov. », « 1er janv. »),
 * avec elle sinon (« 24 déc. 2026 »). Carte « Une capture n'a pas été envoyée » du popup.
 */
export const shortDay = (d: Date, now: Date = new Date()): string =>
  formatDateWith(
    'fr-FR',
    { day: 'numeric', month: 'short', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) },
    d,
  );

/** Heure « 14:32 », « 09:05 » : toujours deux chiffres pour les heures et les minutes. */
export const clock = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** « 23 nov. 2026 », « 1er janv. 2027 » : titre par défaut d'une capture de page. */
export const shortDate = (d: Date): string =>
  formatDateWith('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }, d);

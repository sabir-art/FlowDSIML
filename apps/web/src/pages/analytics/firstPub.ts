/**
 * CR-03 : comparaison avec la période précédente. Elle n'a de sens que si la démo était en ligne du premier au dernier
 * jour de cette période. Même règle dans les statistiques d'une démo et dans Analytics filtré sur une seule démo.
 */
const DAY = 86400_000;

/** Vrai si la première publication (date ISO) est plus récente que le début de la période précédente. */
export const tooNewToCompare = (firstPub: string | null, days: number, now = Date.now()) =>
  !!firstPub && Date.parse(firstPub) > now - 2 * days * DAY;

/** Jour de la première publication pour le graphique (AAAA-MM-JJ, UTC comme les séries). */
export const publicationDay = (firstPub: string | null) =>
  firstPub ? new Date(firstPub).toISOString().slice(0, 10) : undefined;

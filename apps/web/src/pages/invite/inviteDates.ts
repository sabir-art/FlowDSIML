import { formatShort, formatTime } from '../../lib/format';

/** INVITE-01 §2 : date longue, sans l'année si c'est l'année en cours (« 12 novembre »). */
export const longDate = (iso: string | undefined): string => (iso ? formatShort(iso, { month: 'long' }) : '');

export const shortTime = formatTime;

/** Demande déjà faite : on peut redemander 24 h après ; « demain » si ce n'est plus aujourd'hui. */
export function retryAfter(iso: string, now: Date = new Date()): { time: string; tomorrow: boolean } {
  const retry = new Date(new Date(iso).getTime() + 24 * 3600 * 1000);
  return { time: shortTime(retry.toISOString()), tomorrow: retry.toDateString() !== now.toDateString() };
}

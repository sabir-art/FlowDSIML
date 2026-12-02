import { formatDate } from '../../lib/format';

/** INVITE-01 §2 : date longue, sans l'année si c'est l'année en cours (« 12 novembre »). */
export function longDate(iso: string | undefined, now: Date = new Date()): string {
  if (!iso) return '';
  const d = new Date(iso);
  const sameYear = d.getFullYear() === now.getFullYear();
  return formatDate(
    iso,
    sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' },
  );
}

export function shortTime(iso: string): string {
  return formatDate(iso, { hour: '2-digit', minute: '2-digit' });
}

/** Demande déjà faite : on peut redemander 24 h après ; « demain » si ce n'est plus aujourd'hui. */
export function retryAfter(iso: string, now: Date = new Date()): { time: string; tomorrow: boolean } {
  const retry = new Date(new Date(iso).getTime() + 24 * 3600 * 1000);
  return { time: shortTime(retry.toISOString()), tomorrow: retry.toDateString() !== now.toDateString() };
}

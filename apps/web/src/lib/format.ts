import i18n from '../i18n';
import { formatDateWith, formatShortDate, intlLocale } from '@flowdsiml/core';

/** Formats localisés (Intl) selon la langue courante de l'interface. */
const locale = () => intlLocale(i18n.language);

/**
 * NUM-01 : une valeur et son unité, séparées par une espace insécable (« 320 ms », « 1 280 px »,
 * « 55 % ») : elles ne se coupent jamais à la ligne. Aussi pour les noms lus par les lecteurs d'écran.
 */
export const unit = (n: number | string, u: string) => `${n}\u00a0${u}`;

/**
 * Date affichée. Sans `opts` : date courte, avec l'année seulement si ce n'est pas l'année en cours (« 24 nov. »,
 * « 24 nov. 2026 »). Avec `opts` : exactement les parties demandées (l'année n'est pas ajoutée).
 */
export function formatDate(iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  // Recette PLAN-01 (P3) : « 1er » pour le premier du mois devant un mois en lettres (règle partagée, packages/core)
  return opts ? formatDateWith(locale(), opts, d) : formatShortDate(locale(), d);
}

/** Date courte avec d'autres parties (heure, mois en toutes lettres) : même règle pour l'année. */
export function formatShort(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : formatShortDate(locale(), d, opts);
}

/** Heure, toujours « 14:32 » ou « 09:05 » (arbitrage de l'UX du 01/01/2027). */
export const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
export const formatTime = (iso: string | null | undefined): string => formatDate(iso, TIME);

/** Date longue d'un jour calendaire stocké en UTC (renouvellement d'un quota) : « 1er décembre 2026 ». */
export const LONG_DATE_UTC: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
};

/** « 24 nov., 14:32 », avec l'année si ce n'est pas l'année en cours. */
export function formatDateTime(iso: string | null | undefined): string {
  return formatShort(iso, TIME);
}

/**
 * Console : l'année est toujours écrite (exception de l'UX du 01/01/2027). Ses dates sont des relevés, recopiés dans des
 * rapports. Ailleurs : `formatDate` et `formatDateTime`.
 */
const RECORD: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
export const formatRecordDate = (iso: string | null | undefined): string => formatDate(iso, RECORD);
export const formatRecordDateTime = (iso: string | null | undefined): string =>
  formatDate(iso, { ...RECORD, ...TIME });

/**
 * Nombre localisé. Séparateur des milliers en espace insécable (U+00A0) plutôt qu'en espace fine
 * (U+202F, rendue presque nulle par la police de l'app) : « 3 127 » reste lisible (retour Lead UX L26-06).
 */
export function formatNumber(n: number): string {
  return new Intl.NumberFormat(locale()).format(n).replace(/\u202f/g, '\u00a0');
}

export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: 0 }).format(ratio);
}

/** Date relative (« il y a 2 h », « hier ») ; au-delà de 30 jours, date absolue. */
export function formatRelative(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const sec = Math.round((t - now) / 1000);
  const abs = Math.abs(sec);
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' });
  if (abs < 60) return rtf.format(0, 'second');
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour');
  if (abs < 30 * 86400) return rtf.format(Math.round(sec / 86400), 'day');
  return formatShortDate(locale(), new Date(t), {}, new Date(now));
}

/**
 * Date relative abrégée des cartes (maquette dashboard) : « à l’instant », « il y a 5 min »,
 * « il y a 2 h », « hier », « il y a 3 j », puis la date courte (« 12 nov. »).
 */
const NBSP = String.fromCharCode(160);

export function formatRelativeShort(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const sec = Math.max(0, Math.round((now - t) / 1000));
  const en = i18n.language === 'en';
  const ago = (n: number, unit: string) => (en ? `${n}${unit} ago` : `il y a ${n}${NBSP}${unit}`);
  if (sec < 60) return en ? 'just now' : 'à l’instant';
  if (sec < 3600) return ago(Math.round(sec / 60), en ? 'min' : 'min');
  if (sec < 86400) return ago(Math.round(sec / 3600), 'h');
  const days = Math.floor(sec / 86400);
  if (days === 1) return en ? 'yesterday' : 'hier';
  if (days < 7) return ago(days, en ? 'd' : 'j');
  return formatShortDate(locale(), new Date(t), {}, new Date(now));
}

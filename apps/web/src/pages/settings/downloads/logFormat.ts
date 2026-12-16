/**
 * L27 (c) : mise en forme du journal des téléchargements (spec l27-journal-telechargements.md §4 et §7) : dates,
 * tailles, raison d'un résultat, et fichier CSV. Fonctions pures, testées par logFormat.test.ts.
 */
import { formatDateWith, intlLocale, slugify } from '@flowdsiml/core';
import type { LogRow } from './api';

type T = (key: string, opts?: Record<string, unknown>) => string;

const NBSP = ' ';

// ===== Dates =====

/** « 15 déc. 2026 · 14 h 32 » (en-GB : « 15 Dec 2026 · 14:32 ») ; sans l'année avec `short` (cartes à 390 px). */
export function logDate(iso: string, lang: string, short = false): string {
  const loc = intlLocale(lang);
  const d = new Date(iso);
  const day = formatDateWith(
    loc,
    { day: 'numeric', month: 'short', ...(short ? {} : { year: 'numeric' }) },
    d,
  ).replace(/ /g, NBSP);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const time = loc === 'fr-FR' ? `${hh}${NBSP}h${NBSP}${mm}` : `${hh}:${mm}`;
  return `${day} · ${time}`;
}

/** Infobulle de la date : « lundi 15 décembre 2026, 14:32:08 (UTC+1) ». */
export function logDateLong(iso: string, lang: string): string {
  const loc = intlLocale(lang);
  const d = new Date(iso);
  const date = formatDateWith(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, d);
  const time = new Intl.DateTimeFormat(loc, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(d);
  const zone =
    new Intl.DateTimeFormat(loc, { timeZoneName: 'shortOffset' })
      .formatToParts(d)
      .find((p) => p.type === 'timeZoneName')
      ?.value.replace('GMT', 'UTC') ?? '';
  return `${date}, ${time}${zone ? ` (${zone === 'UTC' ? 'UTC+0' : zone})` : ''}`;
}

// ===== Tailles =====

/** « 840 Ko », « 2,4 Mo », « 1,1 Go » (EN « 840 KB », « 2.4 MB »). */
export function logSize(bytes: number, lang: string): string {
  const en = intlLocale(lang) === 'en-GB';
  const units = en ? ['KB', 'MB', 'GB'] : ['Ko', 'Mo', 'Go'];
  const num = (x: number) => new Intl.NumberFormat(intlLocale(lang), { maximumFractionDigits: 1 }).format(x);
  if (bytes >= 1e9) return `${num(bytes / 1e9)}${NBSP}${units[2]}`;
  if (bytes >= 1e6) return `${num(bytes / 1e6)}${NBSP}${units[1]}`;
  return `${Math.max(1, Math.round(bytes / 1e3))}${NBSP}${units[0]}`;
}

// ===== Raison =====

/** Raison d'un refus ou d'un échec (infobulle et nom du bouton d'information) ; null pour « Téléchargé ». */
export function logWhy(t: T, row: Pick<LogRow, 'result' | 'reason'>): string | null {
  if (row.result === 'ok') return null;
  if (row.result === 'failed') return t('downloads.why.failed');
  const cause = t(`downloads.why.${row.reason && row.reason !== 'failed' ? row.reason : 'unknown'}`);
  return `${cause} ${t('downloads.why.noFile')}`;
}

// ===== Membre et démo (texte) =====

/** Membre ou clé, en texte (CSV, cartes à 390 px). */
export function logWho(t: T, row: LogRow): string {
  if (row.api_key_id) return t('downloads.key', { name: row.key_name ?? '' });
  return row.actor_name || row.actor_email || t('downloads.formerMember');
}

/** Nom de la démo au moment de l'export ; l'export CSV du journal a son propre nom. */
export function logDemo(t: T, row: LogRow): string {
  if (row.format === 'csv') return t('downloads.logExport');
  return row.demo_title ?? '';
}

// ===== CSV =====

/** Une cellule : guillemets doublés ; une formule de tableur (=, +, -, @) neutralisée par une apostrophe. */
function cell(v: string | number | null): string {
  if (v === null) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const COLUMNS = [
  'date_iso',
  'membre',
  'email',
  'cle_acces',
  'demo',
  'demo_id',
  'version',
  'format',
  'taille_octets',
  'origine',
  'resultat',
  'raison',
];

/** Fichier CSV du journal (UTF-8 avec BOM, séparateur « ; »), colonnes de la spec §7. */
export function logCsv(t: T, rows: LogRow[]): string {
  const lines = rows.map((r) =>
    [
      r.created_at,
      r.api_key_id ? '' : r.actor_name || '',
      r.api_key_id ? '' : r.actor_email || '',
      r.api_key_id ? (r.key_name ?? '') : '',
      logDemo(t, r),
      r.demo_id ?? '',
      r.version_number,
      r.format,
      r.size_bytes,
      r.origin === 'server' ? 'serveur' : 'navigateur',
      t(`downloads.result.${r.result}`),
      logWhy(t, r) ?? '',
    ]
      .map(cell)
      .join(';'),
  );
  return `\ufeff${[COLUMNS.join(';'), ...lines].join('\r\n')}\r\n`;
}

/** « telechargements-{espace}-{AAAA-MM-JJ}.csv ». */
export function logCsvName(workspace: string, now: Date = new Date()): string {
  const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return `telechargements-${slugify(workspace, 40) || 'espace'}-${d}.csv`;
}

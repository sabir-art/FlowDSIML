/** Fichiers CSV d'Analytics : chaque onglet exporte ce qu'il montre, toutes pages comprises (point 3, 25/12). */
import { toCsv } from '@flowdsiml/core';
import { LEADS_PAGE, allLeadsOf, leadsPage, workspaceSessions } from './api';
import { downloadText } from '../../lib/download';
import type { Session, Source } from './analyticsShared';

export interface ExportScope {
  wsId: string;
  days: number;
  demo: string;
  source: Source | '';
  segment: unknown;
  title: (id: string) => string;
  /** RE-04 : adresse cherchée dans l'onglet Leads. */
  search?: string;
}
const yes = (b: boolean) => (b ? 'oui' : 'non');
const text = (f: Record<string, unknown> | null, k: string) =>
  typeof f?.[k] === 'string' ? (f[k] as string).trim() : '';

/** Lit toutes les pages d'une liste (`size` : plafond de la fonction en base). */
export async function readAll<T>(
  size: number,
  page: (offset: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length);
    if (error) throw error;
    const r = data as { total: number; rows: T[] } | null;
    rows.push(...(r?.rows ?? []));
    if (!r?.rows?.length || r.rows.length < size || rows.length >= r.total) return rows;
  }
}

const period = (days: number) => ({
  p_from: new Date(Date.now() - days * 86400_000).toISOString(),
  p_to: new Date().toISOString(),
});

/** Rend le nombre de lignes exportées (RE-05). */
export async function exportLeads({ wsId, days, demo, segment, title, search = '' }: ExportScope) {
  const p = period(days);
  const rows = await readAll<{
    email: string;
    fields: Record<string, unknown> | null;
    demo_id: string | null;
    completed: boolean;
    consent: boolean;
    created_at: string;
  }>(200, (p_offset) =>
    leadsPage({
      search,
      p_workspace: wsId,
      ...p,
      p_demo: demo || null,
      p_limit: 200,
      p_offset,
      p_segment: segment as never,
    }),
  );
  downloadText(
    `leads-${days}j.csv`,
    toCsv(
      ['email', 'company', 'demo', 'completed', 'consent', 'created_at'],
      rows.map((x) => [
        x.email,
        text(x.fields, 'company'),
        x.demo_id ? title(x.demo_id) : '',
        yes(x.completed),
        yes(x.consent),
        x.created_at,
      ]),
    ),
  );
  return rows.length;
}

/**
 * AD-01 : copie de tous les leads avant la suppression de l'espace. L'onglet Leads ne montre pas ceux des démos en corbeille :
 * ils sont ici, avec tous les champs remplis par la personne (une colonne par champ).
 */
export async function exportAllLeads(wsId: string) {
  const rows: LeadCopy[] = [];
  for (;;) {
    const { data, error } = await allLeadsOf(wsId, rows.length);
    if (error) throw error;
    const page = (data ?? []) as unknown as LeadCopy[];
    rows.push(...page);
    if (page.length < LEADS_PAGE) break;
  }
  downloadText('leads.csv', leadsCopyCsv(rows));
}

export interface LeadCopy {
  email: string;
  fields: Record<string, unknown> | null;
  consent: boolean;
  created_at: string;
  demos: { title: string } | null;
}

export function leadsCopyCsv(rows: readonly LeadCopy[]): string {
  const cell = (v: unknown) =>
    v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  const keys = [...new Set(rows.flatMap((x) => Object.keys(x.fields ?? {})))].filter((k) => k !== 'email');
  return toCsv(
    ['email', 'demo', 'consent', 'created_at', ...keys],
    rows.map((x) => [
      x.email,
      x.demos?.title ?? '',
      yes(x.consent),
      x.created_at,
      ...keys.map((k) => cell(x.fields?.[k])),
    ]),
  );
}

export async function exportSessions({ wsId, days, demo, source, segment, title }: ExportScope) {
  const p = period(days);
  const rows = await readAll<Session>(100, (p_offset) =>
    workspaceSessions({
      p_workspace: wsId,
      ...p,
      p_demo: demo || null,
      p_source: source || null,
      p_limit: 100,
      p_offset,
      p_segment: segment as never,
    }),
  );
  downloadText(
    `sessions-${days}j.csv`,
    toCsv(
      [
        'email',
        'company',
        'demo',
        'source',
        'duration_s',
        'steps_seen',
        'steps_total',
        'completed',
        'started_at',
      ],
      rows.map((x) => [
        x.lead_email ?? '',
        text(x.lead_fields, 'company'),
        title(x.demo_id),
        x.source,
        x.duration_s,
        (x.max_step ?? -1) + 1,
        x.steps_total,
        yes(x.completed),
        x.started_at,
      ]),
    ),
  );
  return rows.length;
}

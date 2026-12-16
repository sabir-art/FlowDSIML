import { supabase } from '../../../lib/supabase';

/**
 * L27 (c) : accès aux données du journal des téléchargements (Paramètres › Téléchargements). Tous les appels à
 * Supabase de l'écran sont ici ; les fonctions serveur vérifient le rôle (administrateurs seulement).
 */

export type Period = 7 | 30 | 90 | 365;
export type LogFormat = 'pdf' | 'html' | 'scorm' | 'mp4' | 'gif' | 'csv' | 'offline';
export type LogResult = 'ok' | 'refused' | 'failed';
export type LogReason = 'rule' | 'access' | 'rate' | 'unknown' | 'failed';

/** Une ligne telle que la rend export_log_page. */
export interface LogRow {
  id: string;
  created_at: string;
  format: LogFormat;
  origin: 'client' | 'server';
  result: LogResult;
  reason: LogReason | null;
  size_bytes: number | null;
  demo_id: string | null;
  demo_title: string | null;
  version_number: number | null;
  actor_id: string | null;
  api_key_id: string | null;
  actor_name: string;
  actor_email: string;
  key_name: string | null;
  actor_member: boolean;
  demo_live: boolean;
}

export interface LogPage {
  total: number;
  refused: number;
  rows: LogRow[];
}

/** Filtres de l'écran (gardés dans l'adresse). `actor` : « u:<id> » (membre) ou « k:<id> » (clé). */
export interface LogQuery {
  days: Period;
  format: LogFormat | null;
  result: LogResult | null;
  actor: string | null;
  search: string;
}

/** Membre ou clé présent dans le journal (filtre « Membre »). */
export interface LogActor {
  id: string;
  name: string;
  key: boolean;
}

export async function loadLogPage(ws: string, q: LogQuery, offset: number, limit = 50): Promise<LogPage> {
  const { data, error } = await supabase.rpc('export_log_page', {
    p_ws: ws,
    p_days: q.days,
    p_format: q.format ?? undefined,
    p_result: q.result ?? undefined,
    p_actor: q.actor ?? undefined,
    p_search: q.search.trim() || undefined,
    p_limit: limit,
    p_offset: offset,
  });
  if (error || !data) throw error ?? new Error('NO_DATA');
  return data as unknown as LogPage;
}

export async function loadLogActors(ws: string): Promise<LogActor[]> {
  const { data, error } = await supabase.rpc('export_log_actors', { p_ws: ws });
  if (error) throw error;
  return (data ?? []) as unknown as LogActor[];
}

/** Ticket de l'export CSV du journal : écrit sa propre ligne « csv » (spec §2). */
export async function logCsvTicket(ws: string): Promise<void> {
  const { error } = await supabase.rpc('export_log_csv', { p_ws: ws });
  if (error) throw error;
}

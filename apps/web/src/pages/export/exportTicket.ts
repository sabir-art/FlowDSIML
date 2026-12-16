/**
 * L27 (a) : ticket du serveur demandé avant de fabriquer un fichier d'export (PDF, HTML accessible, GIF, MP4,
 * paquet SCORM, version hors ligne). Le serveur (export_begin) vérifie l'accès à la démo, la règle « Téléchargement
 * des exports » de l'espace et la version publiée, et écrit une ligne au journal des exports (acceptée ou refusée).
 * Sans ticket, aucun fichier n'est fabriqué. Si le navigateur échoue ensuite, la ligne passe en « Échec ».
 */
import { supabase } from '../../lib/supabase';

export type ExportFormat = 'pdf' | 'html' | 'gif' | 'mp4' | 'scorm' | 'offline';

/** Refus du serveur ; `message` porte son code (RULE_EXPORTS, NOT_PUBLISHED, RATE_LIMIT, FORBIDDEN…). */
export class ExportRefused extends Error {}

type Ticket = { ok: true; id: string } | { ok: false; code: string };

export async function exportTicket(demoId: string, format: ExportFormat): Promise<string> {
  const { data, error } = await supabase.rpc('export_begin', { p_demo: demoId, p_format: format });
  const r = (data ?? null) as Ticket | null;
  if (error || !r) throw new ExportRefused(error?.message || 'FORBIDDEN');
  if (!r.ok) throw new ExportRefused(r.code);
  return r.id;
}

/** Le fichier du ticket n'a pas pu être fabriqué : le journal le note « Échec » (sans effet si la demande échoue). */
export function exportFailed(ticket: string | null) {
  if (ticket) void supabase.rpc('export_failed', { p_id: ticket }).then(() => undefined);
}

/** Clé de la phrase à montrer pour un refus (texte de la règle, plafond horaire, démo non publiée). */
export function refusalKey(e: ExportRefused): string {
  if (/RULE_EXPORTS/.test(e.message)) return 'rules.errExports';
  if (/RATE_LIMIT/.test(e.message)) return 'export.errRate';
  if (/NOT_PUBLISHED/.test(e.message)) return 'export.unpublished';
  return 'export.errRefused';
}

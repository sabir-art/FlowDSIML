/**
 * L27 (a) : ticket du serveur demandé avant de fabriquer un fichier d'export (PDF, HTML accessible, GIF, MP4,
 * paquet SCORM, version hors ligne). Le serveur (export_begin) vérifie l'accès à la démo, la règle « Téléchargement
 * des exports » de l'espace et la version publiée, puis écrit une ligne au journal des exports. Sans ticket, aucun
 * fichier n'est fabriqué.
 */
import { supabase } from '../../lib/supabase';

export type ExportFormat = 'pdf' | 'html' | 'gif' | 'mp4' | 'scorm' | 'offline';

/** Refus du serveur ; `message` porte son code (RULE_EXPORTS, NOT_PUBLISHED, RATE_LIMIT, FORBIDDEN…). */
export class ExportRefused extends Error {}

export async function exportTicket(demoId: string, format: ExportFormat): Promise<string> {
  const { data, error } = await supabase.rpc('export_begin', { p_demo: demoId, p_format: format });
  if (error || !data) throw new ExportRefused(error?.message || 'FORBIDDEN');
  return data;
}

/** Clé de la phrase à montrer pour un refus (texte de la règle, plafond horaire, démo non publiée). */
export function refusalKey(e: ExportRefused): string {
  if (/RULE_EXPORTS/.test(e.message)) return 'rules.errExports';
  if (/RATE_LIMIT/.test(e.message)) return 'export.errRate';
  if (/NOT_PUBLISHED/.test(e.message)) return 'export.unpublished';
  return 'export.errRefused';
}

/**
 * L27 (a) : ticket du serveur demandé avant de fabriquer un fichier d'export (PDF, HTML accessible, GIF, MP4,
 * paquet SCORM, version hors ligne). Le serveur (export_begin) vérifie l'accès à la démo, la règle « Téléchargement
 * des exports » de l'espace et la version publiée, et écrit une ligne au journal des exports (acceptée ou refusée).
 * Sans ticket, aucun fichier n'est fabriqué. Si le navigateur échoue ensuite, la ligne passe en « Échec ».
 */
import { supabase } from '../../lib/supabase';

export type ExportFormat = 'pdf' | 'html' | 'gif' | 'mp4' | 'scorm' | 'offline';

/**
 * Refus du serveur ; `message` porte son code (RULE_EXPORTS, NOT_PUBLISHED, RATE_LIMIT, FORBIDDEN…), `minutes` le
 * délai avant une nouvelle place quand le plafond horaire est atteint.
 */
export class ExportRefused extends Error {
  constructor(
    code: string,
    readonly minutes: number | null = null,
  ) {
    super(code);
  }
}

type Ticket = { ok: true; id: string } | { ok: false; code: string; minutes?: number };

export async function exportTicket(demoId: string, format: ExportFormat): Promise<string> {
  const { data, error } = await supabase.rpc('export_begin', { p_demo: demoId, p_format: format });
  const r = (data ?? null) as Ticket | null;
  if (error || !r) throw new ExportRefused(error?.message || 'FORBIDDEN');
  if (!r.ok) throw new ExportRefused(r.code, typeof r.minutes === 'number' ? r.minutes : null);
  return r.id;
}

/** Le fichier du ticket n'a pas pu être fabriqué : le journal le note « Échec » (sans effet si la demande échoue). */
export function exportFailed(ticket: string | null) {
  if (ticket) void supabase.rpc('export_failed', { p_id: ticket }).then(() => undefined);
}

/** Phrase à montrer pour un refus (règle, plafond horaire avec ou sans délai, non publiée, cause inconnue). */
export function refusalText(
  t: (key: string, opts?: Record<string, unknown>) => string,
  e: ExportRefused,
): string {
  if (/RULE_EXPORTS/.test(e.message)) return t('rules.errExports');
  if (/RATE_LIMIT/.test(e.message))
    return e.minutes ? t('export.errRate', { minutes: e.minutes }) : t('export.errRateLater');
  if (/NOT_PUBLISHED/.test(e.message)) return t('export.unpublished');
  return t('export.errRefused');
}

/** Refus sans cause précise (ni règle, ni plafond, ni démo non publiée) : on peut réessayer. */
export function refusalUnknown(e: ExportRefused): boolean {
  return !/RULE_EXPORTS|RATE_LIMIT|NOT_PUBLISHED/.test(e.message);
}

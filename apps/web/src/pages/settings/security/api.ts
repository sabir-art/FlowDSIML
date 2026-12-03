import type { Database } from '@flowdsiml/supabase-types';
import { supabase } from '../../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données des réglages de sécurité (capture HTML, Sandbox en direct, règles de partage). Chaque
 * fonction rend la requête telle quelle : remplacer Supabase ne touchera que ce fichier.
 */
export const setHtmlCapture = (args: Args<'set_html_capture'>) => supabase.rpc('set_html_capture', args);
export const sandboxLiveAllowed = (wsId: string) => supabase.rpc('sandbox_live_allowed', { p_ws: wsId });
export const setSandboxLive = (wsId: string, on: boolean) =>
  supabase.rpc('set_sandbox_live', { p_ws: wsId, p_on: on });
export const shareRulesPreview = (args: Args<'share_rules_preview'>) =>
  supabase.rpc('share_rules_preview', args);
export const setShareRules = (args: Args<'set_share_rules'>) => supabase.rpc('set_share_rules', args);

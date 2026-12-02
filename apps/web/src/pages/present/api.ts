import type { RealtimeChannel } from '@supabase/supabase-js';
import type { TablesInsert } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

/**
 * Accès aux données du mode Présentateur. Les composants de la zone ne parlent pas à Supabase : ils appellent
 * ces fonctions, qui rendent la requête telle quelle. Remplacer Supabase ne touchera que ce fichier.
 */

// ----- Télécommande (jumelage du téléphone) -----
export const remoteStart = (demoId: string) => supabase.rpc('present_remote_start', { p_demo: demoId });
export const remoteStatus = (remoteId: string) => supabase.rpc('present_remote_status', { p_id: remoteId });
export const remoteNewCode = (remoteId: string) =>
  supabase.rpc('present_remote_new_code', { p_id: remoteId });
export const remoteEnd = (remoteId: string) => supabase.rpc('present_remote_end', { p_id: remoteId });
// Le téléphone peut n'avoir que le code (lien sans identifiant) : l'identifiant vide est envoyé tel quel, comme avant
export const remotePair = (remoteId: string | null, code: string) =>
  supabase.rpc('present_remote_pair', { p_id: remoteId as string, p_code: code });
export const remoteState = (token: string) => supabase.rpc('present_remote_state', { p_token: token });

// ----- Canal temps réel entre l'ordinateur et le téléphone -----
export const openRemoteChannel = (topic: string): RealtimeChannel =>
  supabase.channel(topic, { config: { broadcast: { self: false } } });
export const closeRemoteChannel = (channel: RealtimeChannel) => supabase.removeChannel(channel);

// ----- Bilans de présentation -----
export const saveReport = (row: TablesInsert<'present_reports'>) =>
  supabase.from('present_reports').insert(row);
export const reportsOf = (demoId: string) =>
  supabase
    .from('present_reports')
    .select('id, started_at, duration_s, target_min, mode, notes_changed, steps')
    .eq('demo_id', demoId)
    .order('started_at', { ascending: false })
    .limit(20);

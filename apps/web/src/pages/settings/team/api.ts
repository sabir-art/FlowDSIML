import type { TablesInsert } from '@flowdsiml/supabase-types';
import { supabase } from '../../../lib/supabase';

/**
 * Accès aux données de l'équipe (invitations). L'envoi des e-mails d'invitation reste dans `invites.ts`.
 * Chaque fonction rend la requête telle quelle : remplacer Supabase ne touchera que ces deux fichiers.
 */
export const inviteQuota = (wsId: string) => supabase.rpc('invite_quota', { p_workspace: wsId });
export const createInvitations = (rows: TablesInsert<'invitations'>[]) =>
  supabase.from('invitations').insert(rows).select();

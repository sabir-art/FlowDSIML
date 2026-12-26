import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données des Paramètres (fichiers à la racine de `settings/` ; chaque sous-dossier a son propre
 * `api.ts`). Les composants n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête
 * telle quelle. Remplacer Supabase ne touchera que ces fichiers.
 */

// ----- Espace -----
export const updateWorkspace = (wsId: string, patch: TablesUpdate<'workspaces'>) =>
  supabase.from('workspaces').update(patch).eq('id', wsId);
export const deleteWorkspace = (wsId: string) => supabase.from('workspaces').delete().eq('id', wsId);
/** PLAN-01 §4 : ce que « Supprimer l'espace » fera perdre (propriétaires seulement). */
export interface DeleteSummary {
  demos: number;
  leads: number;
  members: number;
  learners: number;
  media: number;
}
export const deleteSummary = (wsId: string) =>
  supabase.rpc('workspace_delete_summary', { p_workspace: wsId });
export const workspaceUsage = (wsId: string) => supabase.rpc('workspace_usage', { p_workspace: wsId });
export const emailBudgetToday = (wsId: string) => supabase.rpc('email_budget_today', { p_workspace: wsId });

// ----- Membres et invitations -----
export const membersOf = (wsId: string) => supabase.rpc('list_members', { p_workspace: wsId });
export const pendingInvitations = (wsId: string) =>
  supabase
    .from('invitations')
    .select('*')
    .eq('workspace_id', wsId)
    .is('accepted_at', null)
    .order('created_at', { ascending: false });
export const pendingInvitationRequests = (wsId: string) =>
  supabase.rpc('invitation_requests_pending', { p_workspace: wsId });
export const removeMember = (wsId: string, userId: string) =>
  supabase.from('members').delete().eq('workspace_id', wsId).eq('user_id', userId);
/** AD-03 : nombre de démos créées par un membre (il les laisse à l'espace en partant). */
export const demosCreatedBy = (wsId: string, userId: string) =>
  supabase
    .from('demos')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', wsId)
    .eq('created_by', userId)
    .is('deleted_at', null);
export const setMemberRole = (wsId: string, userId: string, patch: TablesUpdate<'members'>) =>
  supabase.from('members').update(patch).eq('workspace_id', wsId).eq('user_id', userId);
/** AD-09 : le membre (administrateur) devient propriétaire, l'appelant administrateur, en une transaction. */
export const transferOwnership = (wsId: string, userId: string) =>
  supabase.rpc('transfer_ownership', { p_workspace: wsId, p_user: userId });
export const setInvitationRole = (args: Args<'set_invitation_role'>) =>
  supabase.rpc('set_invitation_role', args);
export const deleteInvitation = (id: string) => supabase.from('invitations').delete().eq('id', id);

// ----- Assistant IA -----
export const setAiSettings = (args: Args<'set_ai_settings'>) => supabase.rpc('set_ai_settings', args);
export const setAiModels = (args: Args<'set_ai_models'>) => supabase.rpc('set_ai_models', args);

// ----- Glossaire -----
export const glossaryTerms = (wsId: string) =>
  supabase.from('glossary_terms').select('*').eq('workspace_id', wsId);
export const glossaryUsage = (wsId: string) => supabase.rpc('glossary_usage', { p_ws: wsId });
export const glossarySetUnderline = (wsId: string, on: boolean) =>
  supabase.rpc('glossary_set_underline', { p_ws: wsId, p_on: on });
export const insertGlossaryTerm = (row: TablesInsert<'glossary_terms'>) =>
  supabase.from('glossary_terms').insert(row);
export const updateGlossaryTerm = (id: string, patch: TablesUpdate<'glossary_terms'>) =>
  supabase.from('glossary_terms').update(patch).eq('id', id);
export const deleteGlossaryTerm = (id: string) => supabase.from('glossary_terms').delete().eq('id', id);
export const glossaryImport = (args: Args<'glossary_import'>) => supabase.rpc('glossary_import', args);

// ----- Variables et textes des démos -----
export const variablesOf = (wsId: string) =>
  supabase.from('variables').select('*').eq('workspace_id', wsId).order('label');
export const liveDemoIds = (wsId: string) =>
  supabase.from('demos').select('id').eq('workspace_id', wsId).is('deleted_at', null);
export const demoIdsOf = (wsId: string) => supabase.from('demos').select('id').eq('workspace_id', wsId);
export const stepTexts = (wsId: string) =>
  supabase.from('steps').select('demo_id, title, body').eq('workspace_id', wsId);
export const hotspotTexts = (wsId: string) =>
  supabase.from('hotspots').select('demo_id, title, body').eq('workspace_id', wsId);
export const insertVariable = (row: TablesInsert<'variables'>) => supabase.from('variables').insert(row);
export const updateVariable = (id: string, patch: TablesUpdate<'variables'>) =>
  supabase.from('variables').update(patch).eq('id', id);
export const deleteVariable = (id: string) => supabase.from('variables').delete().eq('id', id);

// ----- Notifications -----
export const notificationSettings = (userId: string) =>
  supabase
    .from('notification_settings')
    .select('prefs, email, email_prefs, email_frequency')
    .eq('user_id', userId)
    .maybeSingle();
export const insertNotificationSettings = (row: TablesInsert<'notification_settings'>) =>
  supabase.from('notification_settings').insert(row);
export const updateNotificationSettings = (userId: string, patch: TablesUpdate<'notification_settings'>) =>
  supabase.from('notification_settings').update(patch).eq('user_id', userId);
export const notificationMutes = (wsId: string) =>
  supabase.from('notification_mutes').select('demo_id, demos(title)').eq('workspace_id', wsId);
export const deleteNotificationMute = (demoId: string) =>
  supabase.from('notification_mutes').delete().eq('demo_id', demoId);

// ----- Profil, photo, compte -----
export const updateProfile = (userId: string, patch: TablesUpdate<'profiles'>) =>
  supabase.from('profiles').update(patch).eq('id', userId);
export const signInWithPassword = (email: string, password: string) =>
  supabase.auth.signInWithPassword({ email, password });
export const updateUser = (attributes: Parameters<typeof supabase.auth.updateUser>[0]) =>
  supabase.auth.updateUser(attributes);
export const signOut = () => supabase.auth.signOut();
export const accountDeletionCheck = () => supabase.rpc('account_deletion_check');
export const deleteMyAccount = (args: Args<'delete_my_account'>) => supabase.rpc('delete_my_account', args);
export const exportMyData = () => supabase.rpc('export_my_data');

// ----- Stockage (photos, fichiers de l'espace) -----
export const listFiles = (bucket: string, prefix: string) =>
  supabase.storage.from(bucket).list(prefix, { limit: 1000 });
export const removeFiles = (bucket: string, paths: string[]) => supabase.storage.from(bucket).remove(paths);
export const downloadAvatar = (path: string) => supabase.storage.from('avatars').download(path);
export const uploadAvatar = (path: string, blob: Blob) =>
  supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/webp', upsert: false });

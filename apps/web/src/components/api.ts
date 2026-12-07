import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données des composants partagés (étiquettes, profil, préférences du compte, invitations, quota).
 * Les composants n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle.
 * La cloche et la médiathèque ont leur propre module (notifications/api.ts, media/api.ts).
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const answerInvitation = (args: Args<'answer_invitation'>) => supabase.rpc('answer_invitation', args);
export const mergeTags = (args: Args<'merge_tags'>) => supabase.rpc('merge_tags', args);
export const myInvitations = () => supabase.rpc('my_invitations');
export const workspaceUsage = (args: Args<'workspace_usage'>) => supabase.rpc('workspace_usage', args);

// ----- Étiquettes -----
export const tagsOfWorkspace = (wsId: string) =>
  supabase.from('tags').select('*').eq('workspace_id', wsId).order('name');
export const demoTagsOf = (wsId: string) => supabase.from('demo_tags').select('*').eq('workspace_id', wsId);
export const insertTag = (row: TablesInsert<'tags'>) => supabase.from('tags').insert(row).select().single();
export const updateTag = (id: string, patch: TablesUpdate<'tags'>) =>
  supabase.from('tags').update(patch).eq('id', id);
export const deleteTag = (id: string) => supabase.from('tags').delete().eq('id', id);
export const insertDemoTag = (row: TablesInsert<'demo_tags'>) => supabase.from('demo_tags').insert(row);
export const deleteDemoTag = (demoId: string, tagId: string) =>
  supabase.from('demo_tags').delete().eq('demo_id', demoId).eq('tag_id', tagId);

// ----- Profil et préférences du compte -----
export const updateProfile = (userId: string, patch: TablesUpdate<'profiles'>) =>
  supabase.from('profiles').update(patch).eq('id', userId);
export const avatarPaths = (userIds: string[]) =>
  supabase.from('profiles').select('id, avatar_path').in('id', userIds);
export const currentSession = () => supabase.auth.getSession();
export const updateUserData = (data: Record<string, unknown>) => supabase.auth.updateUser({ data });

// ----- Fichiers -----
export const signedUrls = (bucket: string, paths: string[], seconds: number) =>
  supabase.storage.from(bucket).createSignedUrls(paths, seconds);

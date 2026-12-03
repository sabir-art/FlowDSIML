import type { Database } from '@flowdsiml/supabase-types';
import { supabase } from '../../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données des clés d'accès (API). Les composants n'appellent pas Supabase : ils passent par ces
 * fonctions, qui rendent la requête telle quelle. Remplacer Supabase ne touchera que ce fichier.
 */
export const apiKeysOf = (wsId: string) =>
  supabase
    .from('api_keys')
    .select('id, name, scopes, last4, created_by, created_at, expires_at, revoked_at, last_used_at')
    .eq('workspace_id', wsId)
    .order('created_at', { ascending: false });
export const profileNames = (ids: string[]) =>
  supabase.from('profiles').select('id, full_name').in('id', ids);
export const createApiKey = (args: Args<'create_api_key'>) => supabase.rpc('create_api_key', args);
export const renameApiKey = (id: string, name: string) =>
  supabase.rpc('rename_api_key', { p_id: id, p_name: name });
export const revokeApiKey = (id: string) => supabase.rpc('revoke_api_key', { p_id: id });

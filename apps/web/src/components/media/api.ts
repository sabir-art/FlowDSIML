import type { Database } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données de la médiathèque (fichiers, quotas, envoi). Les composants n'appellent pas Supabase : ils
 * passent par ces fonctions, qui rendent la requête telle quelle.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const mediaUsage = (args: Args<'media_usage'>) => supabase.rpc('media_usage', args);
export const renameMediaFile = (args: Args<'rename_media_file'>) => supabase.rpc('rename_media_file', args);
export const setMediaKind = (args: Args<'set_media_kind'>) => supabase.rpc('set_media_kind', args);
export const workspaceUsage = (args: Args<'workspace_usage'>) => supabase.rpc('workspace_usage', args);

export const mediaFilesOf = (wsId: string) =>
  supabase.from('media_files').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false });
/** Envoi d'un fichier (fonction Edge « media ») : formulaire avec l'espace, la nature et le nom. */
export const uploadMedia = (form: FormData) => supabase.functions.invoke('media', { body: form });
export const deleteMedia = (id: string) =>
  supabase.functions.invoke('media', { method: 'DELETE', body: { id } });
/** Adresse publique d'un fichier de la médiathèque (aucune requête). */
export const mediaPublicUrl = (path: string) =>
  supabase.storage.from('media').getPublicUrl(path).data.publicUrl;

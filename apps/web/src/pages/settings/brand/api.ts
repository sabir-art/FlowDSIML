import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données de la Marque (couleurs, logo, styles) et de la page publique. Les composants n'appellent
 * pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle. Remplacer Supabase ne
 * touchera que ce fichier.
 */

// ----- Espace : couleurs et logo -----
export const updateWorkspace = (wsId: string, patch: TablesUpdate<'workspaces'>) =>
  supabase.from('workspaces').update(patch).eq('id', wsId);
export const workspaceLogoPath = (wsId: string) =>
  supabase.from('workspaces').select('logo_path').eq('id', wsId).maybeSingle();
export const logoFromMedia = (fileId: string) =>
  supabase.functions.invoke('media', { body: { action: 'logo', id: fileId, target: 'workspace' } });

// ----- Stockage « branding » -----
export const uploadBranding = (path: string, file: File, contentType: string) =>
  supabase.storage.from('branding').upload(path, file, { contentType });
export const removeBranding = (path: string) => supabase.storage.from('branding').remove([path]);
export const brandingUrl = (path: string) =>
  supabase.storage.from('branding').getPublicUrl(path).data.publicUrl;

// ----- Styles (thèmes) -----
export const themesOf = (wsId: string) =>
  supabase.from('themes').select('*').eq('workspace_id', wsId).order('created_at');
export const insertTheme = (row: TablesInsert<'themes'>) => supabase.from('themes').insert(row);
export const updateTheme = (id: string, patch: TablesUpdate<'themes'>) =>
  supabase.from('themes').update(patch).eq('id', id);
export const deleteTheme = (id: string) => supabase.from('themes').delete().eq('id', id);
export const setDefaultStyle = (args: Args<'set_default_style'>) => supabase.rpc('set_default_style', args);
export const defaultStyleImpact = (wsId: string) => supabase.rpc('default_style_impact', { p_ws: wsId });
export const membersOf = (wsId: string) => supabase.rpc('list_members', { p_workspace: wsId });

// ----- Page publique -----
export const centerPublicPage = (wsId: string) =>
  supabase
    .from('training_centers')
    .select('slug, draft, public_page, public_page_enabled')
    .eq('workspace_id', wsId)
    .maybeSingle();
export const publicPageInfo = (wsId: string) => supabase.rpc('public_page_info', { p_ws: wsId });
export const savePublicPage = (args: Args<'save_public_page'>) => supabase.rpc('save_public_page', args);

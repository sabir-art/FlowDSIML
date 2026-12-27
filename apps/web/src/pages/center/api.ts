import type { Json } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

/**
 * Accès aux données du Centre de formation (réglages). Les composants de la zone ne parlent pas à Supabase :
 * ils appellent ces fonctions, qui rendent la requête telle quelle. Remplacer Supabase ne touchera que ce fichier.
 */

// ----- Chargement de la page -----
export const centerOf = (wsId: string) =>
  // r093 : colonnes nommées. La lecture n'est ouverte que colonne par colonne (password_hash reste fermé) :
  // `select('*')` est refusé en entier par Postgres (« permission denied for table training_centers »)
  supabase
    .from('training_centers')
    .select(
      'workspace_id, slug, draft, published, published_at, access_mode, password_changed_at, updated_at, public_page, catalog_notice',
    )
    .eq('workspace_id', wsId)
    .maybeSingle();
export const pathsOf = (wsId: string) =>
  supabase.from('paths').select('*').eq('workspace_id', wsId).order('created_at');
export const pathModulesOf = (wsId: string) =>
  supabase.from('path_modules').select('*').eq('workspace_id', wsId).order('position');
export const demosOf = (wsId: string) =>
  supabase.from('demos').select('id, title, status, deleted_at').eq('workspace_id', wsId);
export const demoTagsOf = (wsId: string) => supabase.from('demo_tags').select('*').eq('workspace_id', wsId);
export const tagsOf = (wsId: string) => supabase.from('tags').select('*').eq('workspace_id', wsId);
export const demoAccessOf = (wsId: string) =>
  supabase.from('demo_access').select('demo_id, mode, expires_at').eq('workspace_id', wsId);
export const learnersProgress = (wsId: string) => supabase.rpc('learners_progress', { p_workspace: wsId });

// ----- Brouillon, publication, accès -----
export const slugAvailable = (slug: string, wsId: string) =>
  supabase.rpc('center_slug_available', { p_slug: slug, p_ws: wsId });
export const saveCenterDraft = (wsId: string, slug: string, draft: Json) =>
  supabase.rpc('save_center_draft', { p_ws: wsId, p_slug: slug, p_draft: draft });
export const publishCenter = (wsId: string) => supabase.rpc('publish_center', { p_ws: wsId });
export const setCenterAccess = (wsId: string, mode: 'link' | 'password') =>
  supabase.rpc('set_center_access', { p_ws: wsId, p_mode: mode });
export const setCenterPassword = (wsId: string, password: string) =>
  supabase.rpc('set_center_password', { p_ws: wsId, p_password: password });

// ----- Logo (stockage « branding ») -----
export const logoFromMedia = (fileId: string) =>
  supabase.functions.invoke<{ path: string }>('media', {
    body: { action: 'logo', id: fileId, target: 'center' },
  });
export const uploadLogoFile = (path: string, body: Blob, contentType: string) =>
  supabase.storage.from('branding').upload(path, body, { contentType, upsert: true });
/**
 * Supprime un logo que le centre n'utilise plus. Celui de la version en ligne reste jusqu'à la publication suivante ; dans
 * le doute (version en ligne non lue), le fichier est gardé.
 */
export async function removeUnusedLogo(wsId: string, path: string) {
  const { data, error } = await centerOf(wsId);
  if (error || (data?.published as { logoPath?: string | null } | null)?.logoPath === path) return;
  await supabase.storage.from('branding').remove([path]);
}
export const logoPublicUrl = (path: string) =>
  supabase.storage.from('branding').getPublicUrl(path).data.publicUrl;

// ----- Catalogue (r119) -----
/** Démos montrables dans le Catalogue (publiées, accès ouvert, hors dossier restreint) ; administrateurs. */
export const catalogInfo = (wsId: string) => supabase.rpc('public_page_info', { p_ws: wsId });
/** Encart « Compris » : réglages de l'ancienne page publique gardés dans le type Catalogue. */
export const dismissCatalogNotice = (wsId: string) => supabase.rpc('dismiss_catalog_notice', { p_ws: wsId });

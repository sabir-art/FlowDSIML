import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données de Partage (liens, accès, page publique, diffusion, paquets SCORM et hors ligne). Les
 * composants n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle.
 * Remplacer Supabase ne touchera que ce fichier.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const addDemoInvites = (args: Args<'add_demo_invites'>) => supabase.rpc('add_demo_invites', args);
export const demoEmbedViews = (args: Args<'demo_embed_views'>) => supabase.rpc('demo_embed_views', args);
/** Recadrage ou masquage de la version en ligne d'avant la mise à jour (0 ou 1 ligne). */
export const demoToReview = (wsId: string, demoId: string) =>
  supabase.rpc('demos_to_review', { p_ws: wsId, p_demo: demoId });
/** Contenu publié à mettre à jour (0 ou 1 ligne). */
export const demoDataToUpdate = (wsId: string, demoId: string) =>
  supabase.rpc('demos_data_to_update', { p_ws: wsId, p_demo: demoId });
export const listMembers = (args: Args<'list_members'>) => supabase.rpc('list_members', args);
export const saveDiffusion = (args: Args<'record_diffusion'>) => supabase.rpc('record_diffusion', args);
export const removeDemoInvite = (args: Args<'remove_demo_invite'>) =>
  supabase.rpc('remove_demo_invite', args);
export const setDemoAccess = (args: Args<'set_demo_access'>) => supabase.rpc('set_demo_access', args);
export const setDemoAddress = (args: Args<'set_demo_address'>) => supabase.rpc('set_demo_address', args);
export const setDemoDomains = (args: Args<'set_demo_domains'>) => supabase.rpc('set_demo_domains', args);
export const setDemoPassword = (args: Args<'set_demo_password'>) => supabase.rpc('set_demo_password', args);
export const setPublicPageDemo = (args: Args<'set_public_page_demo'>) =>
  supabase.rpc('set_public_page_demo', args);

// ----- Démo et version publiée -----
export const demoById = (demoId: string) => supabase.from('demos').select('*').eq('id', demoId).maybeSingle();
export const updateDemo = (demoId: string, patch: TablesUpdate<'demos'>) =>
  supabase.from('demos').update(patch).eq('id', demoId);
export const demoForPackage = (demoId: string) =>
  supabase.from('demos').select('id, title, status, current_version_id').eq('id', demoId).single();
export const versionNumber = (versionId: string) =>
  supabase.from('demo_versions').select('number').eq('id', versionId).single();
export const versionPublication = (versionId: string) =>
  supabase.from('demo_versions').select('published_at, public_ack').eq('id', versionId).maybeSingle();
export const versionForDistribute = (versionId: string) =>
  supabase
    .from('demo_versions')
    .select('id, number, published_at, manifest')
    .eq('id', versionId)
    .maybeSingle();
export const stepTexts = (demoId: string) =>
  supabase.from('steps').select('title, body, position').eq('demo_id', demoId).order('position');
export const hotspotTexts = (demoId: string) =>
  supabase.from('hotspots').select('title, body').eq('demo_id', demoId);
export const demoDataset = (demoId: string) =>
  supabase.from('demo_datasets').select('columns, rows, link_column').eq('demo_id', demoId).maybeSingle();
export const variablesOf = (wsId: string) =>
  supabase.from('variables').select('*').eq('workspace_id', wsId).order('key');
export const profileNames = (ids: string[]) =>
  supabase.from('profiles').select('id, full_name').in('id', ids);
/** Adresses signées (10 minutes) de fichiers du dépôt des démos publiées. */
export const signedPublishedUrls = (paths: string[]) =>
  supabase.storage.from('published').createSignedUrls(paths, 600);

// ----- Liens de partage -----
export const shareLinksOf = (demoId: string) =>
  supabase.from('share_links').select('*').eq('demo_id', demoId).order('created_at', { ascending: false });
export const cohortsOf = (wsId: string) =>
  supabase.from('share_links').select('cohort').eq('workspace_id', wsId).neq('cohort', '');
export const insertShareLink = (row: TablesInsert<'share_links'>) =>
  supabase.from('share_links').insert(row).select('token, page_code').single();
export const insertShareLinks = (rows: TablesInsert<'share_links'>[]) =>
  supabase.from('share_links').insert(rows).select('token');
export const updateShareLink = (id: string, patch: TablesUpdate<'share_links'>) =>
  supabase.from('share_links').update(patch).eq('id', id);
export const deleteShareLink = (id: string) => supabase.from('share_links').delete().eq('id', id);
export const countLinkViews = (demoId: string, linkId: string) =>
  supabase
    .from('events')
    .select('id', { count: 'exact', head: true })
    .eq('demo_id', demoId)
    .eq('link_id', linkId)
    .eq('type', 'demo_view');
export const lastLinkView = (demoId: string, linkId: string) =>
  supabase
    .from('events')
    .select('occurred_at')
    .eq('demo_id', demoId)
    .eq('link_id', linkId)
    .eq('type', 'demo_view')
    .order('occurred_at', { ascending: false })
    .limit(1);
/** Vues de la démo hors intégration (sans site d'origine). */
export const countDirectViews = (demoId: string) =>
  supabase
    .from('events')
    .select('id', { count: 'exact', head: true })
    .eq('demo_id', demoId)
    .eq('type', 'demo_view')
    .is('embed_origin', null);

// ----- Accès (mot de passe, e-mails invités) -----
export const demoAccess = (demoId: string) =>
  supabase
    .from('demo_access')
    .select('mode, ask_email, expires_at, password_changed_at, updated_at, domains')
    .eq('demo_id', demoId)
    .maybeSingle();
export const accessModesOf = (wsId: string) =>
  supabase.from('demo_access').select('demo_id, mode').eq('workspace_id', wsId);
export const invitesOf = (demoId: string) =>
  supabase
    .from('demo_access_invites')
    .select('email, invited_at, last_sent_at, opened_at')
    .eq('demo_id', demoId)
    .order('invited_at', { ascending: false });
export const countInvites = (demoId: string) =>
  supabase.from('demo_access_invites').select('email', { count: 'exact', head: true }).eq('demo_id', demoId);
export const sendAccessInvites = (demoId: string, emails: string[]) =>
  supabase.functions.invoke<{
    sent: string[];
    limited: string[];
    failed: string[];
  }>('access-email', { body: { action: 'invite', demoId, emails } });
export const accessLinkFor = (demoId: string, email: string) =>
  supabase.functions.invoke<{ url: string }>('access-email', {
    body: { action: 'link', demoId, email },
  });

// ----- Adresse et page publique -----
export const liveAddress = (demoId: string) =>
  supabase
    .from('demo_addresses')
    .select('address')
    .eq('demo_id', demoId)
    .is('retired_at', null)
    .maybeSingle();
export const demoPage = (demoId: string) =>
  supabase.from('demo_pages').select('*').eq('demo_id', demoId).maybeSingle();
export const demoPageSummary = (demoId: string) =>
  supabase.from('demo_pages').select('enabled, cta_label, cta_url').eq('demo_id', demoId).maybeSingle();
export const insertDemoPage = (row: TablesInsert<'demo_pages'>) =>
  supabase.from('demo_pages').insert(row).select().single();
export const updateDemoPage = (demoId: string, patch: TablesUpdate<'demo_pages'>) =>
  supabase.from('demo_pages').update(patch).eq('demo_id', demoId).select().single();

// ----- Centre de formation et parcours -----
export const centerSlug = (wsId: string) =>
  supabase.from('training_centers').select('slug, published').eq('workspace_id', wsId).maybeSingle();
export const centerPublishedAt = (wsId: string) =>
  supabase.from('training_centers').select('published_at').eq('workspace_id', wsId).maybeSingle();
/** r119 : type du Centre et démos choisies du Catalogue (brouillon), pour le menu d'une démo. */
export const centerCatalog = (wsId: string) =>
  supabase.from('training_centers').select('draft').eq('workspace_id', wsId).maybeSingle();
export const pathTitles = (wsId: string) =>
  supabase.from('paths').select('id, title').eq('workspace_id', wsId);
export const pathModulesOf = (wsId: string) =>
  supabase.from('path_modules').select('path_id, demo_id, position').eq('workspace_id', wsId);
export const pathsOfDemo = (demoId: string) =>
  supabase.from('path_modules').select('path_id, paths(title)').eq('demo_id', demoId).limit(20);
export const insertPathModule = (row: TablesInsert<'path_modules'>) =>
  supabase.from('path_modules').insert(row);
export const updatePathModule = (pathId: string, demoId: string, patch: TablesUpdate<'path_modules'>) =>
  supabase.from('path_modules').update(patch).eq('path_id', pathId).eq('demo_id', demoId);

// ----- Historique de diffusion -----
export const diffusionsOf = (demoId: string) =>
  supabase
    .from('diffusions')
    .select('id, kind, label, settings, version_id, created_by, first_at, last_at, uses')
    .eq('demo_id', demoId)
    .order('last_at', { ascending: false })
    .limit(50);

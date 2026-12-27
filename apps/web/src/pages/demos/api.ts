import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données de l'accueil et de la liste des démos (démos, dossiers, modèles, imports). Les composants
 * n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle. Remplacer
 * Supabase ne touchera que ce fichier.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const createDemoFromTemplate = (args: Args<'create_demo_from_template'>) =>
  supabase.rpc('create_demo_from_template', args);
export const dashboardHome = (args: Args<'dashboard_home'>) => supabase.rpc('dashboard_home', args);
export const demoStepCounts = (args: Args<'demo_step_counts'>) => supabase.rpc('demo_step_counts', args);
export const duplicateDemo = (args: Args<'duplicate_demo'>) => supabase.rpc('duplicate_demo', args);
/** r107 : actions groupées (archiver, désarchiver, supprimer, restaurer, déplacer), un résultat par démo. */
export const demosBulk = (args: Args<'demos_bulk'>) => supabase.rpc('demos_bulk', args);
/** r107 : annulation d'un archivage ou d'un désarchivage (statut d'avant de chaque démo). */
export const demosStatusRestore = (args: Args<'demos_status_restore'>) =>
  supabase.rpc('demos_status_restore', args);
export const folderHiddenCount = (args: Args<'folder_hidden_count'>) =>
  supabase.rpc('folder_hidden_count', args);
export const listMembers = (args: Args<'list_members'>) => supabase.rpc('list_members', args);
export const setFolderAccess = (args: Args<'set_folder_access'>) => supabase.rpc('set_folder_access', args);
export const templateSetImages = (args: Args<'template_set_images'>) =>
  supabase.rpc('template_set_images', args);
export const unpublishDemo = (args: Args<'unpublish_demo'>) => supabase.rpc('unpublish_demo', args);
export const workspaceKpis = (args: Args<'workspace_kpis'>) => supabase.rpc('workspace_kpis', args);
export const workspaceOnboarding = (args: Args<'workspace_onboarding'>) =>
  supabase.rpc('workspace_onboarding', args);
export const workspaceOverview = (args: Args<'workspace_overview'>) =>
  supabase.rpc('workspace_overview', args);
export const workspaceUsage = (args: Args<'workspace_usage'>) => supabase.rpc('workspace_usage', args);

// ----- Démos -----
export const liveDemosOf = (wsId: string) =>
  supabase
    .from('demos')
    .select('*')
    .eq('workspace_id', wsId)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false });
export const insertDemo = (row: TablesInsert<'demos'>) =>
  supabase.from('demos').insert(row).select().single();
export const insertDemoId = (row: TablesInsert<'demos'>) =>
  supabase.from('demos').insert(row).select('id').single();
export const updateDemo = (id: string, patch: TablesUpdate<'demos'>) =>
  supabase.from('demos').update(patch).eq('id', id);
export const deleteDemo = (id: string) => supabase.from('demos').delete().eq('id', id);
export const lockedDemoIds = (wsId: string) =>
  supabase.from('demo_access').select('demo_id').eq('workspace_id', wsId).eq('locked_by_rules', true);
export const versionDates = (versionIds: string[]) =>
  supabase.from('demo_versions').select('demo_id, published_at').in('id', versionIds);

/** Démos à revoir : recadrage ou masquage à republier, vidéos à vérifier (lecture seule). */
export const demosToReview = (wsId: string) => supabase.rpc('demos_to_review', { p_ws: wsId });
/** Démos en ligne dont le contenu publié est à mettre à jour (image importée, webcam, variables). */
export const demosDataToUpdate = (wsId: string) => supabase.rpc('demos_data_to_update', { p_ws: wsId });

/** DX-01 : paquets SCORM enregistrés pour ces démos, avec la version dont ils viennent. */
export const scormPackagesOf = (demoIds: string[]) =>
  supabase.from('diffusions').select('demo_id, version_id').eq('kind', 'scorm').in('demo_id', demoIds);

/** RE-02 : commentaires non résolus, par démo, et le premier d'entre eux. */
export const openComments = (wsId: string) => supabase.rpc('open_comments', { p_ws: wsId });

// ----- Étapes -----
export const stepThumbsOf = (demoIds: string[]) =>
  supabase
    .from('steps')
    .select('demo_id, image_path, position, kind, options')
    .in('demo_id', demoIds)
    .order('position');
export const htmlStepsOf = (demoIds: string[]) =>
  supabase
    .from('steps')
    .select('id, demo_id, kind, html_meta, html_ops')
    .in('demo_id', demoIds)
    .eq('kind', 'html');
export const stepsWithTemplateImage = (demoId: string) =>
  supabase
    .from('steps')
    .select('id, options')
    .eq('demo_id', demoId)
    .not('options->templateImage', 'is', null);
export const insertStep = (row: TablesInsert<'steps'>) => supabase.from('steps').insert(row);
export const updateStep = (id: string, patch: TablesUpdate<'steps'>) =>
  supabase.from('steps').update(patch).eq('id', id);

// ----- Dossiers -----
export const foldersOf = (wsId: string) =>
  supabase.from('folders').select('*').eq('workspace_id', wsId).order('name');
export const insertFolder = (row: TablesInsert<'folders'>) => supabase.from('folders').insert(row);
export const updateFolder = (id: string, patch: TablesUpdate<'folders'>) =>
  supabase.from('folders').update(patch).eq('id', id);
export const deleteFolder = (id: string) => supabase.from('folders').delete().eq('id', id);
export const folderMemberIds = (folderId: string) =>
  supabase.from('folder_members').select('user_id').eq('folder_id', folderId);

// ----- Modèles -----
export const allTemplates = () =>
  supabase.from('demo_templates').select('*').order('created_at', { ascending: true });
export const templateStructure = (id: string) =>
  supabase.from('demo_templates').select('structure').eq('id', id).single();
export const updateTemplate = (id: string, patch: TablesUpdate<'demo_templates'>) =>
  supabase.from('demo_templates').update(patch).eq('id', id);
export const deleteTemplate = (id: string) => supabase.from('demo_templates').delete().eq('id', id);

// ----- Fichiers (captures, vidéos, démos publiées) -----
export const uploadCapture = (path: string, file: Blob) =>
  supabase.storage.from('captures').upload(path, file, { contentType: file.type });
export const copyCapture = (from: string, to: string) => supabase.storage.from('captures').copy(from, to);
/** Adresses signées (1 heure) de captures. */
export const signedCaptureUrls = (paths: string[]) =>
  supabase.storage.from('captures').createSignedUrls(paths, 3600);
export const removeVideos = (paths: string[]) => supabase.storage.from('videos').remove(paths);
export const removePublished = (paths: string[]) => supabase.storage.from('published').remove(paths);

// ----- Vignette choisie (r108) -----
/** Étapes d'une démo proposées comme vignette, dans l'ordre (image, masques et calques pour la copie). */
export const coverSteps = (demoId: string) =>
  supabase
    .from('steps')
    .select('id, position, title, kind, image_path, blurs, options')
    .eq('demo_id', demoId)
    .is('deleted_at', null)
    .order('position');

// ----- Prise en main et compte -----
export const saveOnboardingPrefs = (row: TablesInsert<'onboarding_prefs'>) =>
  supabase.from('onboarding_prefs').upsert(row, { onConflict: 'user_id,workspace_id' });
export const updateUserData = (data: Record<string, unknown>) => supabase.auth.updateUser({ data });

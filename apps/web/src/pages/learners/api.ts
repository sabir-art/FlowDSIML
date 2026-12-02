import type { Json, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

/**
 * Accès aux données de la zone Apprenants. Les composants de la zone ne parlent pas à Supabase : ils appellent
 * ces fonctions. Chaque fonction rend la requête telle quelle (réponse `{ data, error }`), sans cache ni
 * traitement : remplacer Supabase ne touchera que ce fichier.
 */

// ----- Suivi des apprenants -----
export const learnersProgress = (wsId: string) => supabase.rpc('learners_progress', { p_workspace: wsId });
export const learnerDetail = (learnerId: string) => supabase.rpc('learner_detail', { p_learner: learnerId });
export const recordReminders = (learnerIds: string[]) =>
  supabase.rpc('record_reminders', { p_learners: learnerIds });
export const grantQuizAttempt = (learnerId: string, demoId: string) =>
  supabase.rpc('grant_quiz_attempt', { p_learner: learnerId, p_demo: demoId });
export const eraseLearner = (learnerId: string, confirm: string) =>
  supabase.rpc('erase_learner', { p_learner: learnerId, p_confirm: confirm });
export const logLearnersExport = (wsId: string, rows: number, columns: string[]) =>
  supabase.rpc('log_learners_export', { p_workspace: wsId, p_rows: rows, p_columns: columns });
export const setLearnerStructure = (learnerId: string, structureId: string | null) =>
  supabase.from('learners').update({ structure_id: structureId }).eq('id', learnerId);
export const learnerShareLink = (learnerId: string) =>
  supabase.from('learners').select('share_link_id').eq('id', learnerId).maybeSingle();

// ----- Liens personnalisés -----
export const deactivateShareLink = (linkId: string) =>
  supabase.from('share_links').update({ is_active: false }).eq('id', linkId);
export const setShareLinkCohort = (linkId: string, cohort: string) =>
  supabase.from('share_links').update({ cohort }).eq('id', linkId);

// ----- Espace -----
export const saveWorkspaceSettings = (wsId: string, settings: NonNullable<Json>) =>
  supabase.from('workspaces').update({ settings }).eq('id', wsId);
export const workspaceVariables = (wsId: string) =>
  supabase
    .from('variables')
    .select('key, label, default_value, description, example, value')
    .eq('workspace_id', wsId);

// ----- Formations (parcours) et modules -----
export const pathsOf = (wsId: string) =>
  supabase.from('paths').select('*').eq('workspace_id', wsId).order('created_at');
export const createPath = (wsId: string, title: string) =>
  supabase.from('paths').insert({ workspace_id: wsId, title }).select().single();
export const updatePath = (pathId: string, patch: TablesUpdate<'paths'>) =>
  supabase.from('paths').update(patch).eq('id', pathId);
export const deletePath = (pathId: string) => supabase.from('paths').delete().eq('id', pathId);
export const pathModulesOf = (wsId: string) =>
  supabase.from('path_modules').select('*').eq('workspace_id', wsId).order('position');
export const addPathModule = (row: TablesInsert<'path_modules'>) => supabase.from('path_modules').insert(row);
export const updatePathModule = (pathId: string, demoId: string, patch: TablesUpdate<'path_modules'>) =>
  supabase.from('path_modules').update(patch).eq('path_id', pathId).eq('demo_id', demoId);
export const removePathModule = (pathId: string, demoId: string) =>
  supabase.from('path_modules').delete().eq('path_id', pathId).eq('demo_id', demoId);

// ----- Démos proposées comme modules -----
export const demosOf = (wsId: string) =>
  supabase
    .from('demos')
    .select('id, title, current_version_id, kind')
    .eq('workspace_id', wsId)
    .is('deleted_at', null)
    .order('title');
export const demoVersions = (versionIds: string[]) =>
  supabase.from('demo_versions').select('id, demo_id, manifest').in('id', versionIds);

// ----- Structures -----
export const structuresOf = (wsId: string) =>
  supabase.from('structures').select('*').eq('workspace_id', wsId).order('name');
export const createStructure = (wsId: string, name: string) =>
  supabase.from('structures').insert({ workspace_id: wsId, name });
export const setStructureDomains = (structureId: string, domains: string[]) =>
  supabase.from('structures').update({ domains }).eq('id', structureId);
export const deleteStructure = (structureId: string) =>
  supabase.from('structures').delete().eq('id', structureId);

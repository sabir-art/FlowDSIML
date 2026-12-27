import type { RealtimeChannelOptions } from '@supabase/supabase-js';
import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données de l'éditeur (démo, étapes, zones cliquables, chapitres, formulaires, variables, quiz,
 * commentaires, thèmes, jeu de données, fichiers, temps réel). Les composants n'appellent pas Supabase : ils
 * passent par ces fonctions, qui rendent la requête telle quelle. Remplacer Supabase ne touchera que ce fichier.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const abEnd = (args: Args<'ab_end'>) => supabase.rpc('ab_end', args);
export const abResults = (args: Args<'ab_results'>) => supabase.rpc('ab_results', args);
export const abStart = (args: Args<'ab_start'>) => supabase.rpc('ab_start', args);
export const abUpdate = (args: Args<'ab_update'>) => supabase.rpc('ab_update', args);
export const duplicateDemo = (args: Args<'duplicate_demo'>) => supabase.rpc('duplicate_demo', args);
/** Démos à revoir : recadrage ou masquage à republier, vidéos à vérifier. */
export const demosToReview = (args: Args<'demos_to_review'>) => supabase.rpc('demos_to_review', args);
/** Contenu publié à mettre à jour (0 ou 1 ligne pour une démo). */
export const demosDataToUpdate = (args: Args<'demos_data_to_update'>) =>
  supabase.rpc('demos_data_to_update', args);
export const editorLoad = (args: Args<'editor_load'>) => supabase.rpc('editor_load', args);
export const listMembers = (args: Args<'list_members'>) => supabase.rpc('list_members', args);
export const quizStats = (args: Args<'quiz_stats'>) => supabase.rpc('quiz_stats', args);
export const restoreOriginalSizes = (args: Args<'restore_original_sizes'>) =>
  supabase.rpc('restore_original_sizes', args);
export const saveDemoAsTemplate = (args: Args<'save_demo_as_template'>) =>
  supabase.rpc('save_demo_as_template', args);
export const setCommentResolved = (args: Args<'set_comment_resolved'>) =>
  supabase.rpc('set_comment_resolved', args);

// ----- Chargement de la démo -----
/** AGENT-01 · Historique : actions de l'assistant sur la démo, de la plus récente à la plus ancienne, par page. */
/** `tools` : seulement les lignes de ces actions (filtre « Suppressions »). */
export const agentLogOf = (demoId: string, from: number, count: number, tools?: readonly string[]) => {
  const q = supabase
    .from('demo_agent_log')
    .select(
      'id, at, user_id, run_id, tool, summary_key, summary_params, confirm_label, before, after, restore_ref, restored_at, restored_by',
    )
    .eq('demo_id', demoId);
  return (tools ? q.in('tool', [...tools]) : q)
    .order('at', { ascending: false })
    .range(from, from + count - 1);
};
/** AGENT-01 C1 : étapes mises à la corbeille (restaurables 30 jours) et restauration d'une étape. */
export const softDeleteSteps = (ids: string[]) => supabase.rpc('soft_delete_steps', { p_steps: ids });
/** AG3-6 : suppression à la main, avec sa ligne d'Historique ; `online` : encore montrée par la version en ligne. */
export const trashSteps = (demoId: string, ids: string[]) =>
  supabase.rpc('trash_steps', { p_demo: demoId, p_steps: ids });
/** « Annuler » : rend ces étapes d'un coup, tout ou rien ; nombre d'étapes rendues. */
export const restoreSteps = (demoId: string, ids: string[]) =>
  supabase.rpc('restore_steps', { p_demo: demoId, p_steps: ids });
/**
 * AGENT-03 : corbeilles de l'assistant. Questions retirées (copiées puis supprimées côté serveur, toutes ou rien),
 * rétablissement d'une ligne de l'Historique, et voix off gardées (étape, fichier) pour savoir si « Rétablir » a un sens.
 */
export const trashQuestions = (demoId: string, ids: string[], wholeQuiz: boolean) =>
  supabase.rpc('trash_questions', { p_demo: demoId, p_ids: ids, p_whole_quiz: wholeQuiz });
export const trashHotspots = (demoId: string, ids: string[]) =>
  supabase.rpc('trash_hotspots', { p_demo: demoId, p_ids: ids });
/** Bulles gardées : leurs identifiants et leurs étapes, pour « Déjà en place. » et l'étape supprimée. */
export const hotspotTrashOf = (demoId: string) =>
  supabase.from('hotspot_trash').select('id, items, restored_at').eq('demo_id', demoId);
export const restoreAgentAction = (logId: number, replace = false) =>
  supabase.rpc('restore_agent_action', { p_log: logId, p_replace: replace });
/** Lignes encore rétablissables (moins de 30 jours, pas rétablies) : rappels des outils Voix off et Quiz. */
export const agentRestorableOf = (demoId: string, since: string) =>
  supabase
    .from('demo_agent_log')
    .select(
      'id, at, user_id, run_id, tool, summary_key, summary_params, confirm_label, before, after, restore_ref, restored_at, restored_by',
    )
    .eq('demo_id', demoId)
    .not('restore_ref', 'is', null)
    .is('restored_at', null)
    .gt('at', since)
    .order('at', { ascending: false })
    .limit(200);
export const voiceTrashOf = (demoId: string) =>
  supabase
    .from('voice_trash')
    .select('id, step_id, voice_path, deleted_at, restored_at')
    .eq('demo_id', demoId);
export const demoById = (demoId: string) => supabase.from('demos').select('*').eq('id', demoId).maybeSingle();
/** Version en ligne (résumé des différences avant publication) : manifeste et date. Lecture seule. */
export const workspaceUsage = (wsId: string) => supabase.rpc('workspace_usage', { p_workspace: wsId });
// D20 : accès de la démo lu à l'ouverture de la publication (mode domaine : fenêtre sans les cases) ; adresse de la
// personne connectée en messagerie grand public (oui ou non) ; « Rendre publique » remet l'accès sur le lien
export const publishAccess = (demoId: string) =>
  supabase
    .from('demo_access')
    .select('mode, domains, ask_email, expires_at, password_changed_at')
    .eq('demo_id', demoId)
    .maybeSingle();
/** Nombre de personnes invitées à une démo ; null si la lecture échoue (le serveur reste juge). */
export const invitesOf = async (demoId: string): Promise<number | null> => {
  const { count, error } = await supabase
    .from('demo_access_invites')
    .select('email', { count: 'exact', head: true })
    .eq('demo_id', demoId);
  return error ? null : (count ?? 0);
};
export const myMailIsPublic = () => supabase.rpc('my_mail_is_public');
/** Accès choisi dans la fenêtre Publier ; le mot de passe et l'expiration déjà réglés sont gardés. */
export const setPublishAccess = (
  demoId: string,
  mode: string,
  kept: { ask_email: boolean; expires_at: string | null } | null,
) =>
  supabase.rpc('set_demo_access', {
    p_demo: demoId,
    p_mode: mode,
    p_ask_email: kept?.ask_email ?? false,
    p_expires_at: kept?.expires_at ?? null,
  });
/** Mot de passe de la démo : l'accès passe en « Avec un mot de passe ». */
export const setPublishPassword = (demoId: string, password: string) =>
  supabase.rpc('set_demo_password', { p_demo: demoId, p_password: password });
export const liveVersion = (versionId: string) =>
  supabase.from('demo_versions').select('manifest, published_at').eq('id', versionId).maybeSingle();
/** VE-01 : versions mises en ligne, de la plus récente à la plus ancienne. */
export const versionsOf = (demoId: string) => supabase.rpc('demo_versions_list', { p_demo: demoId });
/** Versions dont le contenu est celui du brouillon. */
export const versionsSame = (demoId: string) => supabase.rpc('demo_versions_same', { p_demo: demoId });
/** VE-02 : le brouillon d'une version remplace le brouillon ; rend `kept`, le brouillon remplacé, pour y revenir. */
export const restoreVersion = (versionId: string) =>
  supabase.rpc('restore_version', { p_version: versionId });
export const restoreDraft = (kept: string) => supabase.rpc('restore_draft', { p_kept: kept });
/** Fichier d'une version, tel qu'il a été mis en ligne. */
export const versionFile = (demoId: string, number: number) =>
  supabase.storage.from('published').download(`${demoId}/v${number}.json`);
export const signPublished = (paths: string[]) =>
  supabase.storage.from('published').createSignedUrls(paths, 3600);
export const versionPublishedAt = (versionId: string) =>
  supabase.from('demo_versions').select('published_at').eq('id', versionId).maybeSingle();
export const stepsOf = (demoId: string) =>
  supabase.from('steps').select('*').eq('demo_id', demoId).order('position').order('created_at');
export const stepsByIds = (demoId: string, ids: string[]) =>
  supabase.from('steps').select('*').eq('demo_id', demoId).in('id', ids).order('position');
export const hotspotsOf = (demoId: string) =>
  supabase.from('hotspots').select('*').eq('demo_id', demoId).order('position').order('created_at');
export const hotspotsOfSteps = (demoId: string, stepIds: string[]) =>
  supabase.from('hotspots').select('*').eq('demo_id', demoId).in('step_id', stepIds);
export const chaptersOf = (demoId: string) =>
  supabase.from('chapters').select('*').eq('demo_id', demoId).order('position');
export const formsOf = (demoId: string) =>
  supabase.from('forms').select('*').eq('demo_id', demoId).order('created_at');
export const variablesOf = (wsId: string) =>
  supabase.from('variables').select('*').eq('workspace_id', wsId).order('key');
export const quizQuestionsOf = (demoId: string) =>
  supabase.from('quiz_questions').select('*').eq('demo_id', demoId).order('position').order('created_at');
export const commentsOf = (demoId: string) =>
  supabase.from('step_comments').select('*').eq('demo_id', demoId).order('created_at', { ascending: true });
export const themesOf = (wsId: string) =>
  supabase.from('themes').select('*').eq('workspace_id', wsId).order('created_at');
export const datasetOf = (demoId: string) =>
  supabase.from('demo_datasets').select('*').eq('demo_id', demoId).maybeSingle();
export const runningAbTest = (demoId: string) =>
  supabase.from('ab_tests').select('*').eq('demo_id', demoId).eq('status', 'running').maybeSingle();

// ----- Écritures génériques (file d'enregistrement, modifications d'un collègue) -----
export type EditableTable =
  'demos' | 'steps' | 'hotspots' | 'chapters' | 'forms' | 'variables' | 'quiz_questions';
export const updateRow = (table: EditableTable, id: string, patch: TablesUpdate<EditableTable>) =>
  supabase
    .from(table)
    .update(patch as TablesUpdate<typeof table>)
    .eq('id', id);
export const rowById = (table: 'steps' | 'hotspots', id: string) =>
  supabase.from(table).select('*').eq('id', id).maybeSingle();

// ----- Écritures par table (insertion : la ligne créée est rendue) -----
export const deleteChapterRow = (id: string) => supabase.from('chapters').delete().eq('id', id);
export const insertChapterRow = (row: TablesInsert<'chapters'>) =>
  supabase.from('chapters').insert(row).select().single();
export const deleteDatasetRow = (id: string) => supabase.from('demo_datasets').delete().eq('id', id);
export const insertDatasetRow = (row: TablesInsert<'demo_datasets'>) =>
  supabase.from('demo_datasets').insert(row).select().single();
export const deleteFormRow = (id: string) => supabase.from('forms').delete().eq('id', id);
export const insertFormRow = (row: TablesInsert<'forms'>) =>
  supabase.from('forms').insert(row).select().single();
export const deleteHotspotRow = (id: string) => supabase.from('hotspots').delete().eq('id', id);
export const insertHotspotRow = (row: TablesInsert<'hotspots'>) =>
  supabase.from('hotspots').insert(row).select().single();
export const deleteQuizQuestionRow = (id: string) => supabase.from('quiz_questions').delete().eq('id', id);
export const insertQuizQuestionRow = (row: TablesInsert<'quiz_questions'>) =>
  supabase.from('quiz_questions').insert(row).select().single();
export const updateQuizQuestionRow = (id: string, patch: TablesUpdate<'quiz_questions'>) =>
  supabase.from('quiz_questions').update(patch).eq('id', id);
export const deleteStepCommentRow = (id: string) => supabase.from('step_comments').delete().eq('id', id);
export const insertStepCommentRow = (row: TablesInsert<'step_comments'>) =>
  supabase.from('step_comments').insert(row).select().single();
export const updateStepCommentRow = (id: string, patch: TablesUpdate<'step_comments'>) =>
  supabase.from('step_comments').update(patch).eq('id', id);
export const deleteStepRow = (id: string) => supabase.from('steps').delete().eq('id', id);
export const insertStepRow = (row: TablesInsert<'steps'>) =>
  supabase.from('steps').insert(row).select().single();
export const updateStepRow = (id: string, patch: TablesUpdate<'steps'>) =>
  supabase.from('steps').update(patch).eq('id', id);
export const deleteThemeRow = (id: string) => supabase.from('themes').delete().eq('id', id);
export const updateThemeRow = (id: string, patch: TablesUpdate<'themes'>) =>
  supabase.from('themes').update(patch).eq('id', id);
export const deleteVariableRow = (id: string) => supabase.from('variables').delete().eq('id', id);
export const insertVariableRow = (row: TablesInsert<'variables'>) =>
  supabase.from('variables').insert(row).select().single();
export const updateStepReturning = (id: string, patch: TablesUpdate<'steps'>) =>
  supabase.from('steps').update(patch).eq('id', id).select().single();
// P1-2 « Depuis une autre démo » : démos de l'espace ouvert (RLS : seulement celles que la personne voit), types
// d'étapes pour le type de contenu, puis étapes et hotspots de la démo choisie
export const importableDemos = (workspaceId: string) =>
  supabase
    .from('demos')
    .select('id, title, kind, status, updated_at')
    .eq('workspace_id', workspaceId)
    .is('deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(500);
export const importableStepKinds = (workspaceId: string) =>
  supabase.from('steps').select('demo_id, kind').eq('workspace_id', workspaceId).limit(5000);
export const importSource = (demoId: string) =>
  Promise.all([
    supabase.from('steps').select('*').eq('demo_id', demoId).order('position'),
    supabase.from('hotspots').select('*').eq('demo_id', demoId),
  ]);
// P1-2 « Depuis une autre démo » : étapes et hotspots copiés en une insertion chacun (tout ou rien)
export const insertStepRows = (rows: TablesInsert<'steps'>[]) => supabase.from('steps').insert(rows).select();
export const insertHotspotRows = (rows: TablesInsert<'hotspots'>[]) =>
  supabase.from('hotspots').insert(rows).select();
export const deleteSteps = (demoId: string, ids: string[]) =>
  supabase.from('steps').delete().eq('demo_id', demoId).in('id', ids);
export const insertThemeRow = (row: TablesInsert<'themes'>) => supabase.from('themes').insert(row);
export const updateDatasetReturning = (id: string, patch: TablesUpdate<'demo_datasets'>) =>
  supabase.from('demo_datasets').update(patch).eq('id', id).select('*').single();

// ----- Fichiers (captures, vidéos, pages HTML, voix, marque) -----
export const uploadFile = (bucket: string, path: string, body: Blob, contentType: string) =>
  supabase.storage.from(bucket).upload(path, body, { contentType });
export const removeFiles = (bucket: string, paths: string[]) => supabase.storage.from(bucket).remove(paths);
export const copyFile = (bucket: string, from: string, to: string) =>
  supabase.storage.from(bucket).copy(from, to);
export const downloadFile = (bucket: string, path: string) => supabase.storage.from(bucket).download(path);
export const signedUrl = (bucket: string, path: string, seconds: number) =>
  supabase.storage.from(bucket).createSignedUrl(path, seconds);
export const signedUrls = (bucket: string, paths: string[], seconds: number) =>
  supabase.storage.from(bucket).createSignedUrls(paths, seconds);

// ----- Fonctions Edge -----
/** Revérifie les pages HTML de la démo avant publication. */
export const recheckHtml = <T>(demoId: string) =>
  supabase.functions.invoke<T>('html-recheck', { body: { demoId } });

// ----- Temps réel -----
export const openChannel = (name: string, opts?: RealtimeChannelOptions) => supabase.channel(name, opts);
export const closeChannel = (channel: ReturnType<typeof openChannel>) => supabase.removeChannel(channel);

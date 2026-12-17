import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données des dialogues « Générer » et « Traduire » de l'assistant (création et copie d'une démo). Les
 * composants n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const duplicateDemo = (args: Args<'duplicate_demo'>) => supabase.rpc('duplicate_demo', args);

// ----- Lectures -----
/** Agent C1 : nombre de réponses au quiz déjà reçues pour la démo (fenêtre « Supprimer la question »). */
export const quizAttemptsCount = (demoId: string) =>
  supabase.from('quiz_attempts').select('id', { count: 'exact', head: true }).eq('demo_id', demoId);
/** A3d : nombre de formations dont la démo est un module (fenêtre « Supprimer le quiz »). */
export const demoPathCount = (demoId: string) =>
  supabase.from('path_modules').select('path_id', { count: 'exact', head: true }).eq('demo_id', demoId);
/** §1 quinquies : leads déjà reçus par la démo (fenêtre « Supprimer le formulaire » ; ils restent dans Leads). */
export const demoLeadsCount = (demoId: string) =>
  supabase.from('leads').select('id', { count: 'exact', head: true }).eq('demo_id', demoId);
export const glossaryTermsOf = (wsId: string) =>
  supabase.from('glossary_terms').select('term').eq('workspace_id', wsId);
export const liveDemoTitlesOf = (wsId: string) =>
  supabase.from('demos').select('id, title').eq('workspace_id', wsId).is('deleted_at', null);
export const stepPositionsOf = (demoId: string) =>
  supabase.from('steps').select('id, position').eq('demo_id', demoId);
export const hotspotPositionsOf = (demoId: string) =>
  supabase.from('hotspots').select('id, step_id, position').eq('demo_id', demoId);
/** Étapes HTML de l'espace qui ont une page capturée (200 au plus), pour servir de source à une génération. */
export const htmlStepsOf = (wsId: string) =>
  supabase
    .from('steps')
    .select('id, title, demo_id, html_path, html_ops, html_meta')
    .eq('workspace_id', wsId)
    .eq('kind', 'html')
    .not('html_path', 'is', null)
    .order('position')
    .limit(200);
export const downloadHtml = (path: string) => supabase.storage.from('html').download(path);

// ----- Écritures -----
export const insertDemo = (row: TablesInsert<'demos'>) =>
  supabase.from('demos').insert(row).select().single();
export const updateDemo = (id: string, patch: TablesUpdate<'demos'>) =>
  supabase.from('demos').update(patch).eq('id', id);
export const insertChapters = (rows: TablesInsert<'chapters'>[]) => supabase.from('chapters').insert(rows);
export const insertSteps = (rows: TablesInsert<'steps'>[]) => supabase.from('steps').insert(rows);
export const updateStep = (id: string, patch: TablesUpdate<'steps'>) =>
  supabase.from('steps').update(patch).eq('id', id);
export const insertHotspots = (rows: TablesInsert<'hotspots'>[]) => supabase.from('hotspots').insert(rows);
export const updateHotspot = (id: string, patch: TablesUpdate<'hotspots'>) =>
  supabase.from('hotspots').update(patch).eq('id', id);
export const insertQuizQuestions = (rows: TablesInsert<'quiz_questions'>[]) =>
  supabase.from('quiz_questions').insert(rows);

// ----- Journal des actions de l'agent (AGENT-01 §2.6) -----
/** Une ligne par modification appliquée : outil, résumé (clé i18n et cible), avant / après ; jamais la conversation. */
export const logAgentAction = (row: TablesInsert<'demo_agent_log'>) =>
  supabase.from('demo_agent_log').insert(row).select('id').single();

// ----- AGENT-03 : voix off gardée 30 jours avant d'être retirée ou remplacée (rien n'est retiré ici) -----
export const trashVoice = (stepId: string, reason: 'deleted' | 'replaced') =>
  supabase.rpc('trash_voice', { p_step: stepId, p_reason: reason });

// ----- Lien de partage créé par l'assistant (C, outils reportés §4) : identifiant et jeton, jamais rendus au modèle -----
export const createShareLink = (row: { demo_id: string; workspace_id: string; name: string }) =>
  supabase.from('share_links').insert(row).select('id, token').single();

/** Désactiver ou réactiver un lien (même action que Partager › Désactiver ; jamais une suppression). */
export const setShareLinkActive = (id: string, active: boolean) =>
  supabase.from('share_links').update({ is_active: active }).eq('id', id);
/** Liens de la démo pour list_share_links : le jeton ne sert qu'à en tirer les 4 derniers caractères, ici. */
export const demoShareLinks = (demoId: string) =>
  supabase
    .from('share_links')
    .select('id, name, created_at, token, is_active, expires_at')
    .eq('demo_id', demoId)
    .order('created_at', { ascending: false })
    .limit(100);

// ----- Voix off générée par l'assistant (C4) : écoute dans le panneau -----
export const voiceUrl = (path: string) => supabase.storage.from('voices').createSignedUrl(path, 3600);

// ----- Version en ligne de la démo (get_publish_diff) : manifeste et numéro, lecture seule -----
export const liveVersion = (versionId: string) =>
  supabase.from('demo_versions').select('manifest, number, published_at').eq('id', versionId).maybeSingle();

// ----- Voix générées annulées par « Tout annuler » (C4) : retirées du stockage -----
export const removeVoices = (paths: string[]) => supabase.storage.from('voices').remove(paths);

// ----- Médiathèque de l'espace (list_media) : images seulement, sans chemin ni adresse, lecture seule -----
export const mediaImages = (ws: string) =>
  supabase
    .from('media_files')
    .select('id, name, width, height, path, mime, created_at')
    .eq('workspace_id', ws)
    .in('kind', ['image', 'logo'])
    .order('created_at', { ascending: false })
    .limit(100);
/** Polices importées dans la médiathèque de l'espace (list_media, set_theme), mêmes colonnes que les images. */
export const mediaFonts = (ws: string) =>
  supabase
    .from('media_files')
    .select('id, name, width, height, path, mime, created_at')
    .eq('workspace_id', ws)
    .eq('kind', 'font')
    .order('created_at', { ascending: false })
    .limit(50);

// Outils de variables de l'agent (AGENT-01 §1 quater) : usages d'une variable dans tout l'espace
export const variableUsage = (wsId: string, key: string) =>
  supabase.rpc('variable_usage', { p_ws: wsId, p_key: key });

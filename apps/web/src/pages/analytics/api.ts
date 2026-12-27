import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données d'Analytics (espace, démo, leads, alertes, segments, sondages, direct). Les composants
 * n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle. Remplacer
 * Supabase ne touchera que ce fichier.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const abResults = (args: Args<'ab_results'>) => supabase.rpc('ab_results', args);
export const analyticsSeries = (args: Args<'analytics_series'>) => supabase.rpc('analytics_series', args);
export const choiceResults = (args: Args<'choice_results'>) => supabase.rpc('choice_results', args);
export const demoAnalytics = (args: Args<'demo_analytics'>) => supabase.rpc('demo_analytics', args);
export const liveSpace = (args: Args<'live_space'>) => supabase.rpc('live_space', args);
export const liveVisits = (args: Args<'live_visits'>) => supabase.rpc('live_visits', args);
export const segmentCount = (args: Args<'segment_count'>) => supabase.rpc('segment_count', args);
export const sessionVisits = (args: Args<'session_visits'>) => supabase.rpc('session_visits', args);
export const slackWebhookConnected = (args: Args<'slack_webhook_connected'>) =>
  supabase.rpc('slack_webhook_connected', args);
/** SG-01 : démos de l'espace qui ont des sondages, tests ou menus de choix, avec leurs réponses sur la période. */
export const surveyOverview = (args: Args<'survey_overview'>) => supabase.rpc('survey_overview', args);
export const surveyResults = (args: Args<'survey_results'>) => supabase.rpc('survey_results', args);
export const surveyTexts = (args: Args<'survey_texts'>) => supabase.rpc('survey_texts', args);
export const workspaceAnalytics = (args: Args<'workspace_analytics'>) =>
  supabase.rpc('workspace_analytics', args);
export const workspaceLeads = (args: Args<'workspace_leads'>) => supabase.rpc('workspace_leads', args);
/** RE-04 : mêmes leads, dont l'adresse contient `search` ; sans recherche, la lecture d'avant. */
export const leadsPage = ({ search, ...args }: Args<'workspace_leads'> & { search: string }) =>
  search.trim()
    ? supabase.rpc('workspace_leads_search', { ...args, p_search: search.trim() })
    : workspaceLeads(args);
export const workspaceReturning = (args: Args<'workspace_returning'>) =>
  supabase.rpc('workspace_returning', args);
export const workspaceSessions = (args: Args<'workspace_sessions'>) =>
  supabase.rpc('workspace_sessions', args);

// ----- Espace, démos, dossiers -----
export const updateWorkspace = (wsId: string, patch: TablesUpdate<'workspaces'>) =>
  supabase.from('workspaces').update(patch).eq('id', wsId);
export const liveDemosOf = (wsId: string) =>
  supabase
    .from('demos')
    .select('id, title, folder_id, kind')
    .eq('workspace_id', wsId)
    .is('deleted_at', null)
    .order('title');
export const foldersOf = (wsId: string) =>
  supabase.from('folders').select('id, name').eq('workspace_id', wsId);
export const demoById = (demoId: string) => supabase.from('demos').select('*').eq('id', demoId).maybeSingle();
export const versionManifest = (versionId: string) =>
  supabase.from('demo_versions').select('manifest').eq('id', versionId).maybeSingle();
/** Première publication de la démo, toutes versions comprises (CR-03). */
export const firstPublication = (demoId: string) =>
  supabase
    .from('demo_versions')
    .select('published_at')
    .eq('demo_id', demoId)
    .order('published_at')
    .limit(1)
    .maybeSingle();
export const stepTitles = (demoId: string) =>
  supabase.from('steps').select('id, title, options').eq('demo_id', demoId).order('position');
export const stepTitlesByPosition = (demoId: string) =>
  supabase.from('steps').select('title, position, options').eq('demo_id', demoId).order('position');
export const stepPositions = (demoId: string) =>
  supabase.from('steps').select('id, position, title').eq('demo_id', demoId);
export const pathTitles = (wsId: string) =>
  supabase.from('paths').select('id, title').eq('workspace_id', wsId);

// ----- Leads -----
/** Au plus par lecture (plafond de l'API). */
export const LEADS_PAGE = 1000;
export const leadsOf = (wsId: string, demoId: string, search: string, from = 0) => {
  const q = supabase
    .from('leads')
    .select('*, demos(title)')
    .eq('workspace_id', wsId)
    .eq('demo_id', demoId)
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, from + LEADS_PAGE - 1);
  return search ? q.ilike('email', `%${search}%`) : q;
};
/** Tous les leads de l'espace, démos en corbeille comprises (« Supprimer l'espace », AD-01). */
export const allLeadsOf = (wsId: string, from = 0) =>
  supabase
    .from('leads')
    .select('email, fields, consent, created_at, demos(title)')
    .eq('workspace_id', wsId)
    .order('created_at', { ascending: false })
    .order('id')
    .range(from, from + LEADS_PAGE - 1);
export const deleteLeads = (ids: string[]) => supabase.from('leads').delete().in('id', ids);

// ----- Segments -----
export const segmentsOf = (wsId: string) =>
  supabase.from('segments').select('*').eq('workspace_id', wsId).order('name');
export const insertSegment = (row: TablesInsert<'segments'>) => supabase.from('segments').insert(row);
export const updateSegment = (id: string, patch: TablesUpdate<'segments'>) =>
  supabase.from('segments').update(patch).eq('id', id);
export const deleteSegment = (id: string) => supabase.from('segments').delete().eq('id', id);

// ----- Alertes -----
export const alertsOf = (wsId: string) =>
  supabase.from('alerts').select('*').eq('workspace_id', wsId).order('created_at', { ascending: true });
export const insertAlert = (row: TablesInsert<'alerts'>) => supabase.from('alerts').insert(row);
export const updateAlert = (id: string, patch: TablesUpdate<'alerts'>) =>
  supabase.from('alerts').update(patch).eq('id', id);
export const deleteAlert = (id: string) => supabase.from('alerts').delete().eq('id', id);
export const webhookTargets = (wsId: string) =>
  supabase.from('webhooks').select('url, events, state').eq('workspace_id', wsId);
export const alertEmailCleared = (userId: string) =>
  supabase.from('notification_settings').select('alert_email_cleared_at').eq('user_id', userId).maybeSingle();
export const updateNotificationSettings = (userId: string, patch: TablesUpdate<'notification_settings'>) =>
  supabase.from('notification_settings').update(patch).eq('user_id', userId);

// ----- Tests A/B -----
/** Tests en cours, ou terminés depuis `from` (date ISO). */
export const abTestsOf = (demoId: string, from: string) =>
  supabase
    .from('ab_tests')
    .select('id, step_id, status, goal, label_b, started_at, ended_at')
    .eq('demo_id', demoId)
    .or(`status.eq.running,ended_at.gte.${from}`)
    .order('started_at', { ascending: false });

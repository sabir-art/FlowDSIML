import { supabase } from '../../../lib/supabase';

/**
 * Accès aux données des Intégrations appelé par les composants (Slack, fiche d'un webhook). Les webhooks
 * eux-mêmes passent par `webhooks.ts`. Chaque fonction rend la requête telle quelle : remplacer Supabase ne
 * touchera que ces deux fichiers.
 */

// ----- Slack -----
export const slackIsConnected = (wsId: string) => supabase.rpc('slack_webhook_connected', { p_ws: wsId });
export const slackInfo = (wsId: string) => supabase.rpc('slack_webhook_info', { p_ws: wsId });
export const slackSet = (wsId: string, url: string) =>
  supabase.rpc('slack_webhook_set', { p_ws: wsId, p_url: url });
export const slackAlerts = (wsId: string, on: boolean) =>
  supabase.rpc('slack_webhook_alerts', { p_ws: wsId, p_on: on });
export const slackRemove = (wsId: string) => supabase.rpc('slack_webhook_remove', { p_ws: wsId });
export const slackQueueTest = (wsId: string) => supabase.rpc('slack_webhook_test', { p_ws: wsId });
/** Envoi immédiat du message d'essai mis en file par `slackQueueTest`. */
export const slackSendTest = (queued: unknown) =>
  supabase.functions.invoke<{ ok: boolean }>('webhooks-dispatch', { body: { slack_test: queued } });

// ----- Fiche d'un webhook -----
export const webhookById = (id: string) => supabase.from('webhooks').select('*').eq('id', id).maybeSingle();
export const membersOf = (wsId: string) => supabase.rpc('list_members', { p_workspace: wsId });

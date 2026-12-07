import type { Database, TablesInsert, TablesUpdate } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données des notifications (cloche, réglages, démos en sourdine). Les composants n'appellent pas
 * Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const answerInvitation = (args: Args<'answer_invitation'>) => supabase.rpc('answer_invitation', args);
export const listMembers = (args: Args<'list_members'>) => supabase.rpc('list_members', args);
export const markNotificationsRead = (args: Args<'mark_notifications_read'>) =>
  supabase.rpc('mark_notifications_read', args);

// ----- Notifications -----
const COLS = 'id, kind, demo_id, step_id, comment_id, alert_id, data, actor_id, created_at, read_at';
export const notificationsOfWorkspace = (wsId: string, since: string) =>
  supabase
    .from('notifications')
    .select(COLS)
    .eq('workspace_id', wsId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(100);
export const inviteNotifications = (since: string) =>
  supabase
    .from('notifications')
    .select(COLS)
    .eq('kind', 'invite')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(20);
export const commentBodies = (ids: string[]) =>
  supabase.from('step_comments').select('id, body').in('id', ids);
export const demoTitles = (ids: string[]) => supabase.from('demos').select('id, title').in('id', ids);
export const stepPositions = (ids: string[]) => supabase.from('steps').select('id, position').in('id', ids);

// ----- Réglages et sourdine -----
export const notificationSettingsOf = (userId: string) =>
  supabase.from('notification_settings').select('prefs, email').eq('user_id', userId).maybeSingle();
export const insertNotificationSettings = (row: TablesInsert<'notification_settings'>) =>
  supabase.from('notification_settings').insert(row);
export const updateNotificationSettings = (userId: string, patch: TablesUpdate<'notification_settings'>) =>
  supabase.from('notification_settings').update(patch).eq('user_id', userId);
export const mutesOf = (wsId: string) =>
  supabase.from('notification_mutes').select('demo_id, demos(title)').eq('workspace_id', wsId);
export const insertMute = (row: TablesInsert<'notification_mutes'>) =>
  supabase.from('notification_mutes').insert(row);
export const deleteMute = (demoId: string) =>
  supabase.from('notification_mutes').delete().eq('demo_id', demoId);

// ----- E-mail et temps réel -----
export const notifyEmailStatus = () =>
  supabase.functions.invoke<{ available: boolean }>('notify-email', { body: { action: 'status' } });
export const openChannel = (name: string) => supabase.channel(name);
export const closeChannel = (channel: ReturnType<typeof openChannel>) => supabase.removeChannel(channel);

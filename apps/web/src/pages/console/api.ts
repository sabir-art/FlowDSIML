import type { Database } from '@flowdsiml/supabase-types';
import { supabase } from '../../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données de la Console (équipe TutoClick) et des Nouveautés. Les composants n'appellent pas Supabase :
 * ils passent par ces fonctions, une par fonction de la base, qui rendent la requête telle quelle (l'objet
 * d'arguments est celui de la base). Remplacer Supabase ne touchera que ce fichier.
 */
export const consoleAddOwner = (args: Args<'console_add_owner'>) => supabase.rpc('console_add_owner', args);
export const consoleArticles = (args: Args<'console_articles'>) => supabase.rpc('console_articles', args);
export const consoleAuditList = (args: Args<'console_audit_list'>) =>
  supabase.rpc('console_audit_list', args);
export const consoleComments = (args: Args<'console_comments'>) => supabase.rpc('console_comments', args);
export const consoleCreateItem = (args: Args<'console_create_item'>) =>
  supabase.rpc('console_create_item', args);
export const consoleDeleteComment = (args: Args<'console_delete_comment'>) =>
  supabase.rpc('console_delete_comment', args);
export const consoleItem = (args: Args<'console_item'>) => supabase.rpc('console_item', args);
export const consoleItems = () => supabase.rpc('console_items');
export const consoleLinkComments = (args: Args<'console_link_comments'>) =>
  supabase.rpc('console_link_comments', args);
export const consoleLogEvent = (args: Args<'console_log_event'>) => supabase.rpc('console_log_event', args);
export const consoleNews = () => supabase.rpc('console_news');
export const consoleOverview = (args: Args<'console_overview'>) => supabase.rpc('console_overview', args);
export const consoleRemoveOwner = (args: Args<'console_remove_owner'>) =>
  supabase.rpc('console_remove_owner', args);
export const consoleSaveNews = (args: Args<'console_save_news'>) => supabase.rpc('console_save_news', args);
export const consoleSetComments = (args: Args<'console_set_comments'>) =>
  supabase.rpc('console_set_comments', args);
export const consoleSetOwnerRole = (args: Args<'console_set_owner_role'>) =>
  supabase.rpc('console_set_owner_role', args);
export const consoleTeam = () => supabase.rpc('console_team');
export const consoleUpdateItem = (args: Args<'console_update_item'>) =>
  supabase.rpc('console_update_item', args);
export const consoleWithdrawNews = (args: Args<'console_withdraw_news'>) =>
  supabase.rpc('console_withdraw_news', args);
export const consoleWorkspaces = () => supabase.rpc('console_workspaces');
export const listProductNews = () => supabase.rpc('list_product_news');
export const newsMarkSeen = () => supabase.rpc('news_mark_seen');

/** Action de la Console sur la fonction Edge `ai` (modèles, clés des fournisseurs). */
export const invokeAi = (body: Record<string, unknown>) => supabase.functions.invoke('ai', { body });

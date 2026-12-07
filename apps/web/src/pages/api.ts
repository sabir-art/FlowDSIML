import type { Database } from '@flowdsiml/supabase-types';
import { supabase } from '../lib/supabase';

type Args<F extends keyof Database['public']['Functions']> = Database['public']['Functions'][F]['Args'];

/**
 * Accès aux données des écrans isolés à la racine de pages/ (premiers pas, désabonnement des e-mails). Les écrans
 * n'appellent pas Supabase : ils passent par ces fonctions, qui rendent la requête telle quelle.
 */

// ----- Fonctions de la base (une par RPC, objet d'arguments de la base) -----
export const createWorkspaceRow = (args: Args<'create_workspace'>) => supabase.rpc('create_workspace', args);

// ----- Premiers pas -----
export const extensionSeenAt = (userId: string) =>
  supabase.from('profiles').select('extension_seen_at').eq('id', userId).maybeSingle();
export const updateUserData = (data: Record<string, unknown>) => supabase.auth.updateUser({ data });

// ----- Désabonnement -----
export const unsubscribeEmail = (token: string) =>
  supabase.functions.invoke<{ ok: boolean }>('notify-email', { body: { action: 'unsubscribe', token } });

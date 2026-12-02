import { supabase } from '../../../lib/supabase';
import { APP_URL } from '../../../lib/env';

export function inviteUrl(token: string) {
  return `${APP_URL}#/invite/${token}`;
}

export type SendStatus = 'sent' | 'failed' | 'rate_limit' | 'budget' | 'sent_before' | 'not_found';

/**
 * E-mails P1 : envoi des invitations créées (fonction invite-email). Nouvelle adresse : e-mail Supabase
 * Auth ; compte existant : notification dans l'app et e-mail de TutoClick, avec la même réponse (l'admin
 * ne sait pas lequel). Réseau en échec : toutes en échec (repli sur le lien).
 */
export async function sendInvitations(ids: string[]): Promise<Record<string, SendStatus>> {
  const { data, error } = await supabase.functions.invoke<{
    results: Array<{ id: string; status: SendStatus }>;
  }>('invite-email', { body: { invitations: ids, appUrl: APP_URL } });
  const by = Object.fromEntries(ids.map((id) => [id, 'failed' as SendStatus]));
  if (!error) for (const r of data?.results ?? []) by[r.id] = r.status;
  return by;
}
export const delivered = (s: SendStatus | undefined) => s === 'sent';

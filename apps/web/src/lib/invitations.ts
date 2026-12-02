import { APP_URL } from './env';
import { supabase } from './supabase';

/** INVITE-01 §7.3 : résultat d'un renvoi. `not_sent` : nouveau lien créé, mais l'e-mail n'est pas parti. */
export type ResendResult =
  | { ok: true; id: string; email: string }
  | { ok: false; reason: 'limit' | 'not_sent' | 'error'; email?: string };

/**
 * Renvoie une invitation (Paramètres › Équipe ou la cloche) : nouveau lien, 14 jours, rôle conservé
 * (resend_invitation), puis l'e-mail part comme une première invitation (Edge Function invite-email).
 */
export async function resendInvitation(token: string): Promise<ResendResult> {
  const { data, error } = await supabase.rpc('resend_invitation', { p_token: token });
  if (error) return { ok: false, reason: /INVITE_RESEND_LIMIT/.test(error.message) ? 'limit' : 'error' };
  const row = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  const id = typeof row.id === 'string' ? row.id : '';
  const email = typeof row.email === 'string' ? row.email : '';
  if (!id) return { ok: false, reason: 'error' };
  const sent = await supabase.functions.invoke<{ results: Array<{ id: string; status: string }> }>(
    'invite-email',
    { body: { invitations: [id], appUrl: APP_URL } },
  );
  const status = sent.error ? 'failed' : sent.data?.results.find((r) => r.id === id)?.status;
  return status === 'sent' ? { ok: true, id, email } : { ok: false, reason: 'not_sent', email };
}

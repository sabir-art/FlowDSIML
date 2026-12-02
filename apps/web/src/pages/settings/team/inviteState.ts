/** INVITE-01 §7.1 : état d'une invitation en attente, côté admin (Paramètres › Équipe). */
export type InviteAdminState = 'requested' | 'not_sent' | 'expired' | 'soon' | 'sent';

/** Famille de couleur BADGE-01 (§8), lue par la pastille. */
export const STATE_TONE: Record<InviteAdminState, 'info' | 'attention' | 'danger'> = {
  sent: 'info',
  soon: 'attention',
  requested: 'attention',
  expired: 'danger',
  not_sent: 'danger',
};

export interface InviteLike {
  created_at: string;
  expires_at: string;
  sent_at: string | null;
  resent_at?: string | null;
  send_error?: string | null;
}

const HOUR = 3600_000;

/**
 * « Demande reçue » est prioritaire ; puis expirée, pas envoyée (l'envoi a échoué ou n'a pas eu lieu),
 * expire bientôt (moins de 48 h), envoyée.
 */
export function inviteAdminState(i: InviteLike, requestedAt: string | null, now: number = Date.now()) {
  const expires = new Date(i.expires_at).getTime();
  const state: InviteAdminState = requestedAt
    ? 'requested'
    : expires < now
      ? 'expired'
      : !i.sent_at
        ? 'not_sent'
        : expires - now < 48 * HOUR
          ? 'soon'
          : 'sent';
  return state;
}

/** Renvoi possible une fois par heure (§7.3) : heure du dernier renvoi et du prochain, sinon null. */
export function resendWait(i: InviteLike, now: number = Date.now()): { at: string; next: string } | null {
  if (!i.resent_at) return null;
  const at = new Date(i.resent_at).getTime();
  return now - at < HOUR ? { at: i.resent_at, next: new Date(at + HOUR).toISOString() } : null;
}

/** « Expire demain » quand l'expiration tombe le jour civil suivant. */
export function isTomorrow(iso: string, now: number = Date.now()): boolean {
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  return new Date(iso).toDateString() === d.toDateString();
}

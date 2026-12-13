/**
 * PLAN-01 §1 : places de l'espace. Une place = un membre ou une invitation en attente (ni acceptée ni expirée).
 * Fonctions pures, testées.
 */
import type { TFunction } from 'i18next';

interface Invite {
  accepted_at?: string | null;
  expires_at?: string | null;
}

/** Invitations qui occupent une place à l'instant `now`. */
export function pendingSeats(invites: Invite[], now = Date.now()): number {
  return invites.filter((i) => !i.accepted_at && (!i.expires_at || new Date(i.expires_at).getTime() > now))
    .length;
}

export interface Seats {
  members: number;
  invites: number;
  /** Places libres (null : sans limite). */
  left: number | null;
  full: boolean;
  /** « 3 membres et 1 invitation », ou « 3 membres » sans invitation. */
  who: (t: TFunction) => string;
}

export function seatsState(
  members: number,
  invites: Invite[],
  limit: number | null,
  now = Date.now(),
): Seats {
  const inv = pendingSeats(invites, now);
  const left = limit === null ? null : Math.max(0, limit - members - inv);
  return {
    members,
    invites: inv,
    left,
    full: left === 0,
    who: (t) => {
      const m = t('members.seatsMembers', { count: members });
      return inv
        ? t('members.seatsWho', { members: m, invites: t('members.seatsInvites', { count: inv }) })
        : m;
    },
  };
}

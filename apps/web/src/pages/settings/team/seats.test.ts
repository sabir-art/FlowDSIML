import { describe, expect, it } from 'vitest';
import { pendingSeats, seatsState } from './seats';

const now = Date.parse('2026-12-13T12:00:00Z');
const inv = (expires: string | null, accepted: string | null = null) => ({
  expires_at: expires,
  accepted_at: accepted,
});

describe('places de l’espace (PLAN-01 §1)', () => {
  it('une invitation en attente occupe une place ; expirée ou acceptée, non', () => {
    expect(
      pendingSeats(
        [inv('2026-12-20T00:00:00Z'), inv('2026-12-01T00:00:00Z'), inv('2026-12-20T00:00:00Z', '2026-12-02')],
        now,
      ),
    ).toBe(1);
  });

  it('complet quand membres + invitations atteignent la limite ; sans limite, jamais', () => {
    const full = seatsState(1, [inv('2026-12-20T00:00:00Z')], 2, now);
    expect(full).toMatchObject({ members: 1, invites: 1, left: 0, full: true });
    expect(seatsState(1, [], 2, now)).toMatchObject({ left: 1, full: false });
    expect(seatsState(30, [], null, now)).toMatchObject({ left: null, full: false });
  });

  it('« 1 membre et 1 invitation », ou les membres seuls', () => {
    const t = ((k: string, o: Record<string, unknown>) =>
      k === 'members.seatsWho' ? `${o.members} et ${o.invites}` : `${o.count} ${k}`) as never;
    expect(seatsState(1, [inv(null)], 2, now).who(t)).toBe(
      '1 members.seatsMembers et 1 members.seatsInvites',
    );
    expect(seatsState(3, [], 5, now).who(t)).toBe('3 members.seatsMembers');
  });
});

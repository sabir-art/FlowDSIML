import { describe, expect, it } from 'vitest';
import { inviteAdminState, isTomorrow, resendWait } from './inviteState';

const now = Date.parse('2026-12-02T12:00:00Z');
const H = 3600_000;
const at = (ms: number) => new Date(now + ms).toISOString();
const base = { created_at: at(-48 * H), expires_at: at(10 * 24 * H), sent_at: at(-48 * H) };

describe('inviteAdminState (INVITE-01 §7.1)', () => {
  it('« Demande reçue » est prioritaire', () => {
    expect(inviteAdminState({ ...base, expires_at: at(-H) }, at(-H), now)).toBe('requested');
  });
  it('expirée, pas envoyée, expire bientôt, envoyée', () => {
    expect(inviteAdminState({ ...base, expires_at: at(-H) }, null, now)).toBe('expired');
    expect(inviteAdminState({ ...base, sent_at: null }, null, now)).toBe('not_sent');
    expect(inviteAdminState({ ...base, expires_at: at(47 * H) }, null, now)).toBe('soon');
    expect(inviteAdminState(base, null, now)).toBe('sent');
  });
});

describe('resendWait (INVITE-01 §7.3)', () => {
  it('un renvoi par heure', () => {
    expect(resendWait({ ...base, resent_at: at(-10 * 60_000) }, now)?.next).toBe(at(50 * 60_000));
    expect(resendWait({ ...base, resent_at: at(-61 * 60_000) }, now)).toBeNull();
    expect(resendWait(base, now)).toBeNull();
  });
});

describe('isTomorrow', () => {
  it('jour civil suivant seulement', () => {
    expect(isTomorrow(new Date(2026, 11, 3, 9).toISOString(), new Date(2026, 11, 2, 23).getTime())).toBe(
      true,
    );
    expect(isTomorrow(new Date(2026, 11, 2, 23, 30).toISOString(), new Date(2026, 11, 2, 9).getTime())).toBe(
      false,
    );
  });
});

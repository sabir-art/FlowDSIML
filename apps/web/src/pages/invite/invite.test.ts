import { describe, expect, it, vi } from 'vitest';
import { parseStatus } from './inviteApi';
import { longDate, retryAfter } from './inviteDates';

describe('parseStatus (INVITE-01 §4)', () => {
  it('lit un cas connu et ses trois éléments', () => {
    expect(
      parseStatus({
        state: 'expired',
        workspace: 'Acme Analytics',
        inviter: 'Camille M.',
        email: 'c••••@acme.example',
        at: '2026-11-12T10:00:00Z',
        requested_at: '2026-12-01T09:00:00Z',
      }),
    ).toEqual({
      state: 'expired',
      workspace: 'Acme Analytics',
      workspaceId: undefined,
      inviter: 'Camille M.',
      email: 'c••••@acme.example',
      me: undefined,
      role: undefined,
      at: '2026-11-12T10:00:00Z',
      requestedAt: '2026-12-01T09:00:00Z',
    });
  });

  it('prend l’expiration comme date d’une invitation en attente', () => {
    expect(parseStatus({ state: 'pending', expires: '2026-12-20T10:00:00Z' }).at).toBe(
      '2026-12-20T10:00:00Z',
    );
  });

  it('réponse inattendue : lien non valide, sans aucun détail', () => {
    expect(parseStatus(null)).toEqual({ state: 'invalid' });
    expect(parseStatus([])).toEqual({ state: 'invalid' });
    expect(parseStatus({ state: 'autre', workspace: 'Acme' })).toEqual({ state: 'invalid' });
    expect(parseStatus({ state: 'invalid', workspace: 'Acme' })).toEqual({ state: 'invalid' });
  });
});

describe('dates de la page (INVITE-01 §2)', () => {
  const now = new Date('2026-12-02T12:00:00');

  it('date longue sans l’année en cours, avec une autre année', () => {
    vi.useFakeTimers({ toFake: ['Date'], now });
    expect(longDate('2026-11-12T10:00:00')).toBe('12 novembre');
    expect(longDate('2025-11-12T10:00:00')).toBe('12 novembre 2025');
    expect(longDate(undefined)).toBe('');
    vi.useRealTimers();
  });

  it('nouvel essai 24 h après : « demain » seulement si ce n’est plus aujourd’hui', () => {
    expect(retryAfter('2026-12-02T09:00:00', now).tomorrow).toBe(true);
    expect(retryAfter('2026-12-01T13:00:00', now).tomorrow).toBe(false);
  });
});

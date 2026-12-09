import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const links = [
  { id: 'l1', name: '', created_at: '2026-12-03T10:00:00Z', tail: 'k3f9', is_active: true, expires_at: null },
  {
    id: 'l2',
    name: 'Ancien',
    created_at: '2026-11-01T10:00:00Z',
    tail: 'a1b2',
    is_active: false,
    expires_at: null,
  },
];
const snap = (mode = 'link') =>
  ({ steps: [], hotspots: [], access: { mode, domains: [] }, links }) as unknown as EditSnapshot;

describe('create_share_link : lien de partage (C)', () => {
  it('fenêtre avec l’accès actuel, action faite par le panneau après le clic', () => {
    const r = planEdit('create_share_link', { label: '  Équipe vente  ' }, snap('domain'));
    expect(r.ok && r.edit).toMatchObject({
      tool: 'create_share_link',
      part: 'share',
      action: 'link_create',
      share: { name: 'Équipe vente' },
      changes: [],
      confirm: { kind: 'create_share_link', count: 1, mode: 'domain' },
    });
  });
  it('sans nom : nom vide, comme dans Partager ; jamais d’adresse avant la création', () => {
    const r = planEdit('create_share_link', {}, snap());
    expect(r.ok && r.edit.share).toEqual({ name: '' });
  });
});

describe('revoke_share_link : désactiver un lien (C, réversible)', () => {
  it('lien actif : fenêtre avec sa date et ses 4 derniers caractères, jamais son adresse', () => {
    const r = planEdit('revoke_share_link', { link: 'l1' }, snap());
    expect(r.ok && r.edit).toMatchObject({
      tool: 'revoke_share_link',
      part: 'share',
      action: 'link_off',
      share: { id: 'l1', tail: 'k3f9', at: '2026-12-03T10:00:00Z' },
      confirm: { kind: 'revoke_share_link', link: { name: '', at: '2026-12-03T10:00:00Z', tail: 'k3f9' } },
    });
  });
  it('lien inconnu : refusé ; lien déjà désactivé : rien à faire', () => {
    expect(planEdit('revoke_share_link', { link: 'lx' }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('revoke_share_link', { link: 'l2' }, snap())).toEqual({ ok: false, code: 'NO_CHANGE' });
  });
});

import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (mode = 'link') =>
  ({ steps: [], hotspots: [], access: { mode, domains: [] } }) as unknown as EditSnapshot;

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

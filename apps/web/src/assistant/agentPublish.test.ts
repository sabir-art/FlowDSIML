import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (status: string): EditSnapshot =>
  ({ steps: [], hotspots: [], demo: { id: 'd1', settings: {}, title: 'Démo CRM', status } }) as EditSnapshot;

describe('publier et dépublier (C2)', () => {
  it('publier : aucune ligne changée, fenêtre avec le titre, action faite par le panneau', () => {
    const r = planEdit('publish_demo', {}, snap('draft'));
    expect(r.ok && r.edit).toMatchObject({
      part: 'publish',
      changes: [],
      action: 'publish',
      confirm: { kind: 'publish_demo', count: 1, title: 'Démo CRM' },
    });
  });

  it('dépublier : seulement une démo en ligne', () => {
    expect(planEdit('unpublish_demo', {}, snap('draft'))).toEqual({ ok: false, code: 'NO_CHANGE' });
    const r = planEdit('unpublish_demo', {}, snap('published'));
    expect(r.ok && [r.edit.action, r.edit.confirm?.kind]).toEqual(['unpublish', 'unpublish_demo']);
  });
});

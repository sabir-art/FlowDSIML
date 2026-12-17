import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, undoPatches, type EditSnapshot } from './agentEdits';
import { domainOf } from './agentContentDeletes';

const snap = (steps: Array<Record<string, unknown>>): EditSnapshot =>
  ({ steps, hotspots: [], demo: { id: 'd1', settings: {} } }) as unknown as EditSnapshot;

describe('bouton d’action supprimé par l’assistant (delete_cta, C)', () => {
  const s = snap([
    { id: 'a', title: 'Accueil', cta: null },
    {
      id: 'b',
      title: 'Offre',
      cta: { label: 'Essayer gratuitement', url: 'https://www.acme.example/essai?x=1' },
    },
    { id: 'c', title: 'Fin', cta: { label: 'Continuer', url: '' } },
  ]);

  it('retire le bouton de l’étape, fenêtre avec le libellé et le seul domaine', () => {
    const r = planEdit('delete_cta', { step: '2' }, s);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit).toMatchObject({ tool: 'delete_cta', part: 'delete', step: 2, count: 1 });
    expect(r.edit.changes).toEqual([
      {
        table: 'steps',
        id: 'b',
        before: { cta: { label: 'Essayer gratuitement', url: 'https://www.acme.example/essai?x=1' } },
        after: { cta: null },
      },
    ]);
    expect(r.edit.confirm).toEqual({
      kind: 'delete_cta',
      count: 1,
      items: [],
      n: 2,
      title: 'Essayer gratuitement',
      domain: 'acme.example',
    });
    // « Annuler » remet le bouton tel quel (la ligne n'a pas bougé depuis)
    const u = undoPatches(r.edit.changes, () => ({ cta: null }));
    expect(u.skipped).toBe(0);
    expect(u.patches[0]?.after).toEqual({
      cta: { label: 'Essayer gratuitement', url: 'https://www.acme.example/essai?x=1' },
    });
  });

  it('sans destination : pas de domaine (la fenêtre dit « passe à l’étape suivante »)', () => {
    const r = planEdit('delete_cta', { step: 'c' }, s);
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.confirm?.domain).toBeNull();
  });

  it('refus : étape sans bouton, étape inconnue, champ en trop', () => {
    expect(planEdit('delete_cta', { step: '1' }, s)).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(planEdit('delete_cta', { step: '9' }, s)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_cta', { step: '2', url: 'x' }, s)).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('domainOf : jamais l’adresse complète', () => {
    expect(domainOf('https://app.acme.example/a/b?c=1')).toBe('app.acme.example');
    expect(domainOf('pas une adresse')).toBeNull();
  });

  it('registre : classe C, livrée', () => {
    expect(core.toolByName('delete_cta')?.base).toBe('C');
    expect(core.SHIPPED_C.has('delete_cta')).toBe(true);
  });
});

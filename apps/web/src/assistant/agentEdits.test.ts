import { describe, expect, it } from 'vitest';
import { planEdit, undoPatches, wordDiff, type EditSnapshot } from './agentEdits';

const snap = (): EditSnapshot =>
  ({
    steps: [
      {
        id: 's1',
        kind: 'image',
        title: 'Accueil',
        body: '',
        options: { display: 'screen' },
        cta: null,
        video: {},
      },
      {
        id: 's2',
        kind: 'video',
        title: 'Vidéo',
        body: '',
        options: {},
        cta: { label: 'Essayer', url: 'https://acme.example/' },
        video: { pauses: [{ id: 'p1', t: 1000, title: 'Pause', body: '' }], cuts: [] },
      },
    ],
    hotspots: [
      { id: 'h2', step_id: 's1', position: 2, title: '', body: 'Deuxième', placement: 'auto', pulse: true },
      {
        id: 'h1',
        step_id: 's1',
        position: 1,
        title: 'Titre',
        body: 'Cliquez ici pour créer',
        placement: 'auto',
        pulse: true,
      },
    ],
  }) as unknown as EditSnapshot;

describe('modifications de l’agent (A3a)', () => {
  it('set_hotspot : bulle repérée (étape 1 · bulle 1), champs touchés seulement, aperçu texte et réglage', () => {
    const r = planEdit(
      'set_hotspot',
      { hotspot: 'h1', body: 'Cliquez pour créer', placement: 'top' },
      snap(),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect([r.edit.step, r.edit.bubble, r.edit.part]).toEqual([1, 1, 'bubble']);
    expect(r.edit.changes).toEqual([
      {
        table: 'hotspots',
        id: 'h1',
        before: { body: 'Cliquez ici pour créer', placement: 'auto' },
        after: { body: 'Cliquez pour créer', placement: 'top' },
      },
    ]);
    expect(r.edit.preview.map((l) => [l.field, l.kind])).toEqual([
      ['body', 'text'],
      ['placement', 'setting'],
    ]);
  });

  it('set_texts : étapes, bulles et pauses vidéo, regroupés par ligne ; identifiant inconnu refusé', () => {
    const r = planEdit(
      'set_texts',
      {
        items: [
          { id: 's:s1:title', text: 'Bienvenue' },
          { id: 'h:h2:body', text: 'Second' },
          { id: 'p:s2:title:p1', text: 'Pause 1' },
        ],
      },
      snap(),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.edit.count).toBe(3);
    const video = r.edit.changes.find((c) => c.id === 's2')!;
    expect(video.after.video).toEqual({
      pauses: [{ id: 'p1', t: 1000, title: 'Pause 1', body: '' }],
      cuts: [],
    });
    expect(r.edit.preview[1]).toMatchObject({ step: 1, bubble: 2 });
    expect(planEdit('set_texts', { items: [{ id: 's:autre:title', text: 'x' }] }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('set_texts', { items: [{ id: 'x:s1:title', text: 'x' }] }, snap()).ok).toBe(false);
  });

  it('set_step : numéro ou identifiant ; libellé du bouton dans les options, le reste des options gardé', () => {
    const r = planEdit('set_step', { step: 1, buttonLabel: 'Commencer' }, snap());
    expect(r.ok && r.edit.changes[0]!.after).toEqual({
      options: { display: 'screen', buttonLabel: 'Commencer' },
    });
    expect(planEdit('set_step', { step: 9, title: 'x' }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('set_step', { step: 's1', title: 'x'.repeat(201) }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });

  it('set_cta : https seulement, adresse montrée en clair ; javascript:, data: et http distant refusés', () => {
    const r = planEdit(
      'set_cta',
      { step: 2, label: 'Démarrer', destination: 'https://acme.example/essai' },
      snap(),
    );
    expect(r.ok && r.edit.preview.map((l) => l.after)).toEqual(['Démarrer', 'https://acme.example/essai']);
    for (const destination of ['javascript:alert(1)', 'data:text/html,x', 'http://acme.example/', 'étape 3'])
      expect(planEdit('set_cta', { step: 2, label: 'X', destination }, snap())).toEqual({
        ok: false,
        code: 'BAD_URL',
      });
  });

  it('rien ne change → NO_CHANGE ; outil d’un autre lot → NOT_YET', () => {
    expect(planEdit('set_step', { step: 1, title: 'Accueil' }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
    expect(planEdit('translate_texts', { lang: 'en', items: ['x'] }, snap())).toEqual({
      ok: false,
      code: 'NOT_YET',
    });
  });

  it('annulation : remet l’avant ; un champ modifié depuis par la personne est sauté et compté', () => {
    const r = planEdit('set_hotspot', { hotspot: 'h1', body: 'Court', placement: 'top' }, snap());
    if (!r.ok) throw new Error('attendu');
    // La personne a ensuite changé le placement elle-même
    const rows: Record<string, Record<string, unknown>> = { h1: { body: 'Court', placement: 'left' } };
    const u = undoPatches(r.edit.changes, (_t, id) => rows[id]);
    expect(u.skipped).toBe(1);
    expect(u.patches).toEqual([
      { table: 'hotspots', id: 'h1', before: { body: 'Court' }, after: { body: 'Cliquez ici pour créer' } },
    ]);
    // Ligne disparue : tout est sauté
    expect(undoPatches(r.edit.changes, () => undefined)).toEqual({ patches: [], skipped: 2 });
  });

  it('différence mot à mot : barré puis ajouté, espaces gardés', () => {
    expect(wordDiff('Cliquez ici pour créer', 'Cliquez pour créer vite')).toEqual([
      { kind: 'same', text: 'Cliquez ' },
      { kind: 'removed', text: 'ici ' },
      { kind: 'same', text: 'pour créer ' },
      { kind: 'added', text: 'vite' },
    ]);
  });
});

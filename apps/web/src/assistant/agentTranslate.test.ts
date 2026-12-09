import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const steps = [1, 2, 3, 4, 5].map((n) => ({
  id: `s${n}`,
  kind: 'image',
  title: `Étape ${n}`,
  body: n === 2 ? 'Bonjour {{prenom}}, cliquez ici.' : `Texte ${n}`,
  position: n - 1,
}));
const snap = { steps, hotspots: [], chapters: [] } as unknown as EditSnapshot;

describe('translate_texts : textes traduits dans une langue', () => {
  it('reprend la réécriture de textes, avec la langue cible', () => {
    const r = planEdit(
      'translate_texts',
      {
        lang: 'en',
        items: [
          { id: 's:s1:title', text: 'Step 1' },
          { id: 's:s2:body', text: 'Hello {{prenom}}, click here.' },
          { id: 's:s5:title', text: 'Step 5' },
        ],
      },
      snap,
    );
    expect(r.ok && r.edit).toMatchObject({ tool: 'translate_texts', part: 'texts', lang: 'en', count: 3 });
    expect(r.ok && r.edit.preview.map((l) => l.step)).toEqual([1, 2, 5]);
    expect(r.ok && r.edit.changes.length).toBe(3);
  });
  it('une variable traduite, retirée ou ajoutée : refusé', () => {
    for (const text of [
      'Hello {{firstname}}, click here.',
      'Hello, click here.',
      'Hello {{prenom}} {{nom}}.',
    ])
      expect(planEdit('translate_texts', { lang: 'en', items: [{ id: 's:s2:body', text }] }, snap)).toEqual({
        ok: false,
        code: 'VARS_CHANGED',
      });
  });
  it('langue absente ou inconnue : refusé', () => {
    const items = [{ id: 's:s1:title', text: 'Step 1' }];
    expect(planEdit('translate_texts', { items }, snap).ok).toBe(false);
    expect(planEdit('translate_texts', { lang: 'xx', items }, snap).ok).toBe(false);
  });
});

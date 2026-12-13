import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (): EditSnapshot =>
  ({
    steps: [
      { id: 's1', title: 'Accueil' },
      { id: 's2', title: 'Paramètres' },
      { id: 's3', title: '' },
    ],
    hotspots: [
      { id: 'h1', step_id: 's2', position: 0, title: 'Ouvrir' },
      { id: 'h2', step_id: 's2', position: 1, title: '' },
    ],
    chapters: [{ id: 'c1', title: 'Vente', position: 0 }],
    questions: [
      { id: 'q1', prompt: 'Où publier ?', position: 0 },
      { id: 'q2', prompt: 'Qui invite ?', position: 1 },
    ],
  }) as unknown as EditSnapshot;

describe('suppressions de classe C (C1)', () => {
  it('delete_steps : numéros ou identifiants, fenêtre avec la liste, jamais de changement direct', () => {
    const r = planEdit('delete_steps', { steps: ['2', 's3'] }, snap());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.edit.changes).toEqual([]);
    expect(r.edit.struct).toEqual({ op: 'delete_steps', ids: ['s2', 's3'] });
    expect(r.edit.confirm).toEqual({
      kind: 'delete_steps',
      count: 2,
      items: [
        { n: 2, text: 'Paramètres' },
        { n: 3, text: '' },
      ],
    });
    expect([r.edit.part, r.edit.step, r.edit.count]).toEqual(['delete', 2, 2]);
  });

  it('cibles inconnues ou entrée vide : refusées', () => {
    expect(planEdit('delete_steps', { steps: ['9'] }, snap())).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_steps', { steps: [] }, snap())).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_steps', {}, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(planEdit('delete_hotspots', { hotspots: ['hx'] }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('delete_chapter', { chapter: 'cx' }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
  });

  it('delete_hotspots : étape et numéro de bulle ; delete_chapter : son titre', () => {
    const h = planEdit('delete_hotspots', { hotspots: ['h2'] }, snap());
    expect(h.ok && h.edit.confirm?.items).toEqual([{ n: 2, b: 2, text: '' }]);
    expect(h.ok && [h.edit.step, h.edit.bubble]).toEqual([2, 2]);
    const c = planEdit('delete_chapter', { chapter: 'c1' }, snap());
    expect(c.ok && c.edit.confirm).toMatchObject({ kind: 'delete_chapter', count: 1, title: 'Vente' });
    expect(c.ok && c.edit.chapter).toBe('Vente');
  });

  it('delete_questions : une question nommée par son numéro, plusieurs par leur nombre', () => {
    const one = planEdit('delete_questions', { questions: ['q2'] }, snap());
    expect(one.ok && one.edit.confirm).toEqual({
      kind: 'delete_questions',
      count: 1,
      items: [{ n: 2, text: 'Qui invite ?' }],
      n: 2,
    });
    const two = planEdit('delete_questions', { questions: ['q1', 'q2', 'q1'] }, snap());
    expect(two.ok && two.edit.confirm?.count).toBe(2);
    expect(two.ok && two.edit.confirm?.n).toBeUndefined();
  });

  it('delete_quiz (A3d) : toutes les questions, dans l’ordre, même suppression que delete_questions', () => {
    const r = planEdit('delete_quiz', {}, snap());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.edit).toMatchObject({ tool: 'delete_quiz', part: 'delete', count: 2, changes: [] });
    expect(r.edit.struct).toEqual({ op: 'delete_questions', ids: ['q1', 'q2'], whole: true });
    expect(r.edit.confirm).toEqual({ kind: 'delete_quiz', count: 2, items: [] });
    expect(r.edit.preview.map((l) => [l.field, l.before, l.bubble])).toEqual([
      ['deletedQuestion', 'Où publier ?', 1],
      ['deletedQuestion', 'Qui invite ?', 2],
    ]);
    const empty = { ...snap(), questions: [] } as EditSnapshot;
    expect(planEdit('delete_quiz', {}, empty)).toEqual({ ok: false, code: 'NO_CHANGE' });
  });
});

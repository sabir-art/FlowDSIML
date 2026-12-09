import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (): EditSnapshot =>
  ({
    steps: ['s1', 's2', 's3', 's4'].map((id, i) => ({
      id,
      kind: 'image',
      title: `Écran ${i + 1}`,
      body: '',
      options: {},
      cta: null,
      video: {},
      chapter_id: id === 's2' || id === 's3' ? 'c1' : null,
    })),
    hotspots: [],
    chapters: [{ id: 'c1', title: 'Vente', position: 0 }],
  }) as unknown as EditSnapshot;

describe('structure de l’agent (A3b)', () => {
  it('add_step : étape de texte insérée après le numéro donné (0 : au début), aperçu titre et texte', () => {
    const r = planEdit('add_step', { after: 2, title: 'Bravo', body: 'C’est fini.' }, snap());
    expect(r.ok && r.edit.struct).toEqual({ op: 'add_step', at: 2, title: 'Bravo', body: 'C’est fini.' });
    expect(r.ok && [r.edit.step, r.edit.part, r.edit.count]).toEqual([3, 'newStep', 2]);
    expect(planEdit('add_step', { after: 0, title: 'Début' }, snap()).ok).toBe(true);
    expect(planEdit('add_step', { after: 9, title: 'x' }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('add_step', { after: 1, title: ' ' }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('move_steps : ordre avant / après complet, places montrées ; ancre déplacée ou rien qui bouge refusés', () => {
    const r = planEdit('move_steps', { steps: [4], after: 1 }, snap());
    expect(r.ok && r.edit.struct).toEqual({
      op: 'move_steps',
      before: ['s1', 's2', 's3', 's4'],
      after: ['s1', 's4', 's2', 's3'],
    });
    expect(r.ok && r.edit.preview.map((l) => [l.before, l.after])).toEqual([['4', '2']]);
    expect(planEdit('move_steps', { steps: ['s2', 's3'], after: 0 }, snap()).ok).toBe(true);
    expect(planEdit('move_steps', { steps: [2], after: 2 }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
    expect(planEdit('move_steps', { steps: [2], after: 1 }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
    expect(planEdit('move_steps', { steps: ['x'], after: 1 }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
  });

  it('add_chapter : titre et étapes rangées, chapitres d’avant gardés pour l’annulation', () => {
    const r = planEdit('add_chapter', { title: 'Fin', steps: [3, 4] }, snap());
    expect(r.ok && r.edit.struct).toEqual({
      op: 'add_chapter',
      title: 'Fin',
      steps: ['s3', 's4'],
      previous: { s3: 'c1', s4: null },
    });
    expect(r.ok && r.edit.chapter).toBe('Fin');
  });

  it('set_chapter : titre, et la liste remplace les étapes du chapitre (entrées et sorties)', () => {
    const r = planEdit('set_chapter', { chapter: 'c1', title: 'Ventes', steps: [3, 4] }, snap());
    expect(r.ok && r.edit.changes).toEqual([
      { table: 'chapters', id: 'c1', before: { title: 'Vente' }, after: { title: 'Ventes' } },
      { table: 'steps', id: 's2', before: { chapter_id: 'c1' }, after: { chapter_id: null } },
      { table: 'steps', id: 's4', before: { chapter_id: null }, after: { chapter_id: 'c1' } },
    ]);
    expect(r.ok && r.edit.preview.map((l) => [l.field, l.before, l.after])).toEqual([
      ['chapterTitle', 'Vente', 'Ventes'],
      ['chapterSteps', '2, 3', '3, 4'],
    ]);
    expect(planEdit('set_chapter', { chapter: 'c9', title: 'x' }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('set_chapter', { chapter: 'c1', title: 'Vente' }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
  });
});

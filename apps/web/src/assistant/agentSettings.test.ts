import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (): EditSnapshot =>
  ({
    steps: [
      { id: 's1', kind: 'image', title: 'Écran 1', body: '', options: {}, voice_transcript: 'Bonjour.' },
    ],
    hotspots: [],
    demo: {
      id: 'd1',
      settings: {
        locale: 'fr',
        theme: { primary: '#A3195B', radius: 20 },
        voice: { captions: true, player: 'bubble' },
      },
    },
    questions: [
      { id: 'q2', prompt: 'Deuxième ?', position: 1 },
      { id: 'q1', prompt: 'Première ?', position: 0 },
    ],
  }) as unknown as EditSnapshot;

describe('quiz, voix et design de l’agent (A3d)', () => {
  it('set_voice_script : script de l’étape (voice_transcript), avant / après en texte', () => {
    const r = planEdit('set_voice_script', { step: 1, script: 'Bienvenue.' }, snap());
    expect(r.ok && r.edit.changes[0]).toEqual({
      table: 'steps',
      id: 's1',
      before: { voice_transcript: 'Bonjour.' },
      after: { voice_transcript: 'Bienvenue.' },
    });
    expect(planEdit('set_voice_script', { step: 1, script: 'Bonjour.' }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
  });

  it('set_theme : seules les clés données changent, le reste des réglages est gardé ; couleur invalide refusée', () => {
    const r = planEdit('set_theme', { primary: '#1f6feb', radius: 8 }, snap());
    expect(r.ok && r.edit.changes[0]!.after).toEqual({
      settings: {
        locale: 'fr',
        theme: { primary: '#1F6FEB', radius: 8 },
        voice: { captions: true, player: 'bubble' },
      },
    });
    expect(r.ok && r.edit.preview.map((l) => [l.field, l.before, l.after])).toEqual([
      ['primary', '#A3195B', '#1F6FEB'],
      ['radius', '20', '8'],
    ]);
    expect(planEdit('set_theme', { primary: 'rouge' }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(planEdit('set_theme', { font: 'Arial' }, snap())).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('set_voice_settings : lecteur et orbe dans les valeurs permises ; rien qui change → NO_CHANGE', () => {
    const r = planEdit('set_voice_settings', { player: 'orb', orbLook: 'pearl' }, snap());
    expect(r.ok && r.edit.preview.map((l) => l.field)).toEqual(['player', 'orbLook']);
    expect(planEdit('set_voice_settings', { player: 'bulle' }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
    expect(planEdit('set_voice_settings', { captions: true }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
  });

  it('set_question : énoncé d’une question (numérotée dans l’ordre du quiz)', () => {
    const r = planEdit('set_question', { question: 'q2', text: 'Laquelle ?' }, snap());
    expect(r.ok && [r.edit.bubble, r.edit.changes[0]!.table]).toEqual([2, 'quiz_questions']);
    expect(planEdit('set_question', { question: 'qx', text: 'x' }, snap())).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
  });

  it('add_questions : choix unique, bonne réponse marquée ; réponses ou numéro invalides refusés', () => {
    const r = planEdit(
      'add_questions',
      { questions: [{ text: 'Où publier ?', answers: ['Partager', 'Réglages'], correct: 0 }] },
      snap(),
    );
    expect(r.ok && r.edit.struct).toEqual({
      op: 'add_questions',
      rows: [
        {
          prompt: 'Où publier ?',
          answers: [
            { label: 'Partager', correct: true },
            { label: 'Réglages', correct: false },
          ],
        },
      ],
    });
    expect(r.ok && r.edit.preview[0]!.bubble).toBe(3);
    // Carte : « Quiz · Question 3 » (une seule question), énoncé puis bonne réponse
    expect(r.ok && [r.edit.bubble, r.edit.count, r.edit.preview[0]!.after]).toEqual([
      3,
      1,
      'Où publier ?\nPartager',
    ]);
    expect(
      planEdit('add_questions', { questions: [{ text: 'x', answers: ['a'], correct: 0 }] }, snap()).ok,
    ).toBe(false);
    expect(
      planEdit('add_questions', { questions: [{ text: 'x', answers: ['a', 'b'], correct: 2 }] }, snap()).ok,
    ).toBe(false);
  });
});

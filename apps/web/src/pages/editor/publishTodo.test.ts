import { describe, expect, it } from 'vitest';
import { publishTodo, todoLines } from './publishTodo';

const base = {
  title: 'Créer un rendez-vous',
  defaultTitle: 'Nouvelle démo',
  steps: [] as Array<{ id: string; kind: string; title: string }>,
  hotspots: [] as Array<{ step_id: string; title: string; body: string | null }>,
  quizOpened: false,
  questions: 0,
};

describe('publishTodo', () => {
  it('démo complète : rien à signaler', () => {
    expect(
      publishTodo({
        ...base,
        steps: [{ id: 's1', kind: 'image', title: 'Ouvrir l’agenda' }],
        hotspots: [{ step_id: 's1', title: 'Cliquez sur Agenda', body: '' }],
      }),
    ).toEqual([]);
  });
  it('bulle à placer : à la place de « aucun hotspot », sur une capture ou une page HTML ; masquée, elle ne compte pas', () => {
    const options = { anchor: 'missing' };
    const steps = [
      { id: 's1', kind: 'image', title: 'Un', options },
      { id: 's2', kind: 'html', title: 'Deux', options },
      { id: 's3', kind: 'image', title: 'Trois', options: { ...options, hidden: true } },
      { id: 's4', kind: 'image', title: 'Quatre', options: { anchor: 'center' } },
    ];
    const hotspots = steps.map((s) => ({ step_id: s.id, title: 'Cliquez', body: '' }));
    const attendu = [
      { kind: 'toPlace', index: 0 },
      { kind: 'toPlace', index: 1 },
    ];
    expect(publishTodo({ ...base, steps, hotspots })).toEqual(attendu);
    // Sa bulle supprimée : il n'y a plus rien à placer
    expect(publishTodo({ ...base, steps: steps.slice(0, 1), hotspots: [] })).toEqual([
      { kind: 'noBubble', index: 0 },
    ]);
  });
  it('titre par défaut ou vide', () => {
    expect(publishTodo({ ...base, title: 'Nouvelle démo' })).toEqual([{ kind: 'demoTitle' }]);
    expect(publishTodo({ ...base, title: '  ' })).toEqual([{ kind: 'demoTitle' }]);
  });
  it('étapes sans titre, sans bulle, bulle vide (balises et espaces ignorés) ; étapes de texte ignorées', () => {
    const r = publishTodo({
      ...base,
      steps: [
        { id: 's1', kind: 'image', title: '' },
        { id: 's2', kind: 'image', title: 'Étape 2' },
        { id: 's3', kind: 'text', title: '' },
        { id: 's4', kind: 'image', title: 'Étape 4' },
      ],
      hotspots: [
        { step_id: 's2', title: ' ', body: '<p>&nbsp;</p>' },
        { step_id: 's4', title: '', body: '<p>Cliquez sur Enregistrer</p>' },
      ],
    });
    expect(r).toEqual([
      { kind: 'untitled', index: 0 },
      { kind: 'noBubble', index: 0 },
      { kind: 'emptyBubble', index: 1 },
    ]);
  });
  it('quiz ouvert sans question', () => {
    expect(publishTodo({ ...base, quizOpened: true })).toEqual([{ kind: 'quizEmpty' }]);
    expect(publishTodo({ ...base, quizOpened: true, questions: 2 })).toEqual([]);
  });
  it('A8 : guide du Sandbox activé sans étape (non bloquant)', () => {
    expect(publishTodo({ ...base, guideEmpty: true })).toEqual([{ kind: 'guideEmpty' }]);
    expect(publishTodo({ ...base, guideEmpty: false })).toEqual([]);
  });
  it('lignes regroupées par étape, titre de la démo en premier, quiz en dernier', () => {
    expect(
      todoLines([
        { kind: 'untitled', index: 2 },
        { kind: 'quizEmpty' },
        { kind: 'noBubble', index: 2 },
        { kind: 'emptyBubble', index: 0 },
        { kind: 'demoTitle' },
      ]),
    ).toEqual([
      { key: 'demoTitle', kinds: ['demoTitle'] },
      { key: 's0', index: 0, kinds: ['emptyBubble'] },
      { key: 's2', index: 2, kinds: ['untitled', 'noBubble'] },
      { key: 'quizEmpty', kinds: ['quizEmpty'] },
    ]);
  });
  it('image ajoutée visible sans texte alternatif ni mention décorative', () => {
    const img = { id: 'i1', path: 'ws/demo/a.webp', x: 0, y: 0, w: 0.2, h: 0.2 };
    const step = (images: unknown[]) => ({ id: 's1', kind: 'image', title: 'Accueil', options: { images } });
    const hotspots = [{ step_id: 's1', title: 'Cliquez', body: '' }];
    expect(publishTodo({ ...base, steps: [step([img])], hotspots })).toEqual([
      { kind: 'imageNoAlt', index: 0 },
    ]);
    expect(
      publishTodo({
        ...base,
        steps: [
          step([
            { ...img, alt: 'Flèche' },
            { ...img, id: 'i2', decorative: true },
            { ...img, id: 'i3', hidden: true },
          ]),
        ],
        hotspots,
      }),
    ).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { manifestSchema, type Manifest } from '@flowdsiml/manifest';
import {
  hiddenNext,
  hiddenNotes,
  hiddenOptions,
  isLastShown,
  shownBranchIssues,
  shownIndex,
  skipHidden,
  wouldHideAll,
} from './hiddenSteps';
import { publishBlocker } from './publishBlocker';
import { publishDiff } from './publishDiff';
import type { HotspotRow, StepRow } from './types';

/** P2-3 : mêmes règles que la publication (migration 20261227110000, etapes_masquees.test.sql). */
const step = (id: string, o: Record<string, unknown> = {}, x: Partial<StepRow> = {}) =>
  ({
    id,
    title: id,
    body: '',
    kind: 'image',
    image_path: `x/${id}`,
    chapter_id: null,
    options: o,
    ...x,
  }) as StepRow;
const go = (stepId: string) => ({ type: 'goto', stepId });
const spot = (step_id: string, action: unknown) => ({ id: `h-${step_id}`, step_id, action }) as HotspotRow;
const H = { hidden: true };

const manifest = (steps: StepRow[], hotspots: HotspotRow[] = [], more: object = {}): Manifest =>
  manifestSchema.parse({
    schemaVersion: 1,
    demoId: 'd',
    versionId: 'v',
    workspaceId: 'w',
    title: 'D',
    locale: 'fr',
    publishedAt: '2026-12-27T00:00:00Z',
    theme: {},
    variables: [],
    chapters: [],
    forms: [],
    allowedEmbedOrigins: [],
    steps: steps.map((s) => ({
      id: s.id,
      chapterId: s.chapter_id,
      kind: 'image',
      image: null,
      title: s.title,
      body: '',
      blurs: [],
      zoom: null,
      cta: null,
      gateFormId: s.gate_form_id ?? null,
      options: s.options,
      hotspots: hotspots
        .filter((h) => h.step_id === s.id)
        .map((h) => ({ id: h.id, x: 0, y: 0, w: 0.1, h: 0.1, title: '', body: '', action: h.action })),
    })),
    ...more,
  });

describe('étapes visibles', () => {
  const steps = [step('a'), step('b', H), step('c'), step('d', H)];
  it('rang dans l’aperçu : étape masquée, la visible suivante, sinon la dernière', () => {
    expect([0, 1, 2, 3].map((i) => shownIndex(steps, i))).toEqual([0, 1, 1, 1]);
  });
  it('la dernière étape visible ne se masque pas', () => {
    expect(isLastShown(steps, steps[0]!)).toBe(false);
    expect(isLastShown([step('a'), step('b', H)], step('a'))).toBe(true);
    expect(isLastShown([step('a'), step('b', H)], step('b', H))).toBe(false);
  });
  it('masquer puis afficher rend les options d’origine', () => {
    const s = step('a', { buttonLabel: 'Voir' });
    expect(hiddenOptions(s, true)).toEqual({ buttonLabel: 'Voir', hidden: true });
    expect(hiddenOptions(step('a', { buttonLabel: 'Voir', hidden: true }), false)).toEqual({
      buttonLabel: 'Voir',
    });
  });
});

describe('liens vers une étape masquée', () => {
  const steps = [
    step('a', {
      choices: [
        { label: 'X', action: go('b') },
        { label: 'Y', action: { type: 'chapter', chapterId: 'k' } },
      ],
    }),
    step('b', H, { chapter_id: 'k', gate_form_id: 'f' }),
    step('c', {
      rules: [
        { when: { cond: { source: 'answer', stepId: 'b', op: 'isNot', value: 'Interne' } }, goto: go('a') },
      ],
      rulesElse: go('d'),
    }),
    step('d', H),
  ];
  const spots = [spot('a', go('d')), spot('c', go('b'))];

  it('étape suivante, chapitre masqué en entier, fin de la démo', () => {
    expect([...hiddenNext(steps)]).toEqual([
      ['b', 'c'],
      ['d', null],
      ['k', 'c'],
    ]);
    expect([...hiddenNext([step('a', H, { chapter_id: 'k' }), step('b', {}, { chapter_id: 'k' })])]).toEqual([
      ['a', 'b'],
    ]);
  });

  it('manifeste de l’aperçu', () => {
    const m = skipHidden(
      manifest(steps, spots, {
        chapters: [{ id: 'k', title: 'Interne' }],
        forms: [{ id: 'f', title: 'F', fields: [{ key: 'email', label: 'E', type: 'email' }] }],
      }),
      steps,
    );
    expect(m.steps.map((s) => s.id)).toEqual(['a', 'c']);
    expect(m.chapters).toEqual([]);
    expect(m.forms).toEqual([]);
    expect(m.steps[0]!.options.choices.map((c) => c.action)).toEqual([go('c'), go('c')]);
    expect(m.steps[0]!.hotspots[0]!.action).toEqual({ type: 'end' });
    expect(m.steps[1]!.hotspots[0]!.action).toEqual(go('c'));
    expect(m.steps[1]!.options.rules[0]!.when).toEqual({ choice: { stepId: 'b', index: 0 } });
    expect(m.steps[1]!.options.rulesElse).toEqual({ type: 'end' });
    expect(JSON.stringify(m)).not.toContain('hidden');
  });

  it('rien de masqué : manifeste inchangé', () => {
    const m = manifest([step('a'), step('b')]);
    expect(skipHidden(m, [step('a'), step('b')])).toBe(m);
  });

  it('lignes du bilan, avec les numéros de l’éditeur', () => {
    const cover = 'w/d/cover-b-m3abcdef.webp';
    expect(hiddenNotes({ steps, hotspots: spots, chapters: [{ id: 'k' }] }, cover)).toEqual([
      { kind: 'steps', list: [2, 4] },
      { kind: 'choice', label: 'X', from: 1, to: 3 },
      { kind: 'choice', label: 'Y', from: 1, to: 3 },
      { kind: 'button', label: '', from: 1, to: null },
      { kind: 'button', label: '', from: 3, to: null },
      { kind: 'button', label: '', from: 3, to: 3 },
      { kind: 'form', step: 2 },
      { kind: 'cond', step: 3, on: 2, only: true },
      { kind: 'cover', step: 2, to: 1 },
    ]);
    expect(hiddenNotes({ steps: [step('a')], hotspots: [], chapters: [] }, cover)).toEqual([]);
  });

  it('branchements : contrôlés sur ce que voit le visiteur, numéros de l’éditeur', () => {
    const s = [step('a'), step('b', H), step('m', { choices: [{ label: 'X', action: go('a') }] }), step('z')];
    expect(shownBranchIssues({ steps: s, hotspots: [], chapters: [] })).toEqual({
      unreachable: [3],
      dead: [],
      loops: [2],
    });
  });
});

describe('publication', () => {
  const demo = { settings: {} };
  it('une étape masquée incomplète ne bloque pas ; affichée, elle bloque sous son numéro', () => {
    const bad = { kind: 'video', image_path: null, video_path: null } as Partial<StepRow>;
    expect(publishBlocker({ demo, questions: [], steps: [step('a'), step('b', H, bad)] })).toBeNull();
    expect(publishBlocker({ demo, questions: [], steps: [step('x', H), step('b', {}, bad)] })).toMatchObject({
      key: 'errors.videoMissing',
      step: 1,
    });
  });
  it('aucune étape visible : refus', () => {
    expect(publishBlocker({ demo, questions: [], steps: [step('a', H)] })?.key).toBe(
      'editor.hiddenStep.allHidden',
    );
  });
  it('différences : étape masquée, pas supprimée ; numéros de l’éditeur', () => {
    const steps = [step('a'), step('b', H), { ...step('c'), title: 'Nouveau' }];
    const live = {
      manifest: manifest([step('a'), step('b'), step('c')]),
      publishedAt: '2026-12-27T00:00:00Z',
    };
    expect(publishDiff(live, skipHidden(manifest(steps), steps), steps)).toMatchObject({
      lines: [
        { key: 'stepsHidden', count: 1, target: { n: 2 } },
        { key: 'titles', count: 1, target: { list: [3] } },
      ],
    });
  });
});

describe('SEL-M : masquer plusieurs étapes', () => {
  const steps = [step('a'), step('b', { hidden: true }), step('c')];
  it('refusé si plus rien ne serait visible', () => {
    expect(wouldHideAll(steps, ['a', 'c'])).toBe(true);
    expect(wouldHideAll(steps, ['a', 'b'])).toBe(false);
    expect(wouldHideAll(steps, [])).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import type { PathInfo, ProgressData, RawLearner, RawModule } from './progress';
import { MIN_GROUP, heatLevel, structureStats, structuresCsv, trainedByWeek, weekTicks } from './structures';

const NOW = Date.parse('2026-12-17T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const path: PathInfo = {
  id: 'p1',
  title: 'Parcours',
  ordered: false,
  goal: 80,
  modules: [
    { demoId: 'm1', title: 'Prise en main', required: true, hasQuiz: false, threshold: 0 },
    { demoId: 'm2', title: 'Agenda', required: true, hasQuiz: false, threshold: 0 },
  ],
};
const mod = (demoId: string, status: RawModule['status'], at: string | null): RawModule => ({
  demoId,
  total: 5,
  seen: status === 'validated' ? 5 : 2,
  completed: status === 'validated',
  hasQuiz: false,
  best: null,
  used: 0,
  max: null,
  status,
  lastActivity: at,
});
let n = 0;
const learner = (
  structureId: string,
  m1: RawModule['status'],
  m2: RawModule['status'],
  at = daysAgo(1),
): RawLearner => ({
  id: `l${++n}`,
  email: `l${n}@acme.example`,
  name: `Apprenant ${n}`,
  source: 'lead',
  structureId,
  createdAt: daysAgo(30),
  lastReminder: null,
  modules: [mod('m1', m1, at), mod('m2', m2, at)],
});
// Nord : 5 personnes, 4 formées (dont 1 il y a 10 jours) ; Sud : 4 personnes (masquée) ; Est : aucune
const data: ProgressData = {
  paths: [path],
  structures: [
    { id: 'nord', name: 'Antenne Nord' },
    { id: 'sud', name: 'Antenne Sud' },
    { id: 'est', name: 'Antenne Est' },
  ],
  learners: [
    learner('nord', 'validated', 'validated', daysAgo(10)),
    learner('nord', 'validated', 'validated'),
    learner('nord', 'validated', 'validated'),
    learner('nord', 'validated', 'validated'),
    learner('nord', 'validated', 'in_progress'),
    learner('sud', 'validated', 'in_progress'),
    learner('sud', 'in_progress', 'not_started'),
    learner('sud', 'validated', 'validated'),
    learner('sud', 'validated', 'in_progress'),
  ],
};

describe('pilotage par structure (F3 §2)', () => {
  it('paliers de la carte de chaleur : 0, < 25, < 50, < 80, ≥ 80 %', () => {
    expect([0, 0.1, 0.25, 0.49, 0.5, 0.79, 0.8, 1].map(heatLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('une structure de moins de 5 personnes est masquée ; une structure sans personne n’apparaît pas', () => {
    const s = structureStats(data, path, NOW);
    expect(MIN_GROUP).toBe(5);
    expect(s.rows.map((r) => [r.name, r.people, r.cells, r.trained])).toEqual([
      ['Antenne Nord', 5, [1, 0.8], 0.8],
      ['Antenne Sud', 4, [null, null], null],
    ]);
  });

  it('KPI : formées, structures au-dessus de l’objectif (comptées si ≥ 5), 7 jours, module le moins validé', () => {
    const s = structureStats(data, path, NOW);
    expect(s.people).toBe(9);
    expect(s.trained).toBeCloseTo(5 / 9);
    expect(s.weekAgo).toBeCloseTo(1 / 9);
    expect([s.above, s.counted, s.mustDo, s.goal]).toEqual([['Antenne Nord'], 1, 2, 0.8]);
    expect(s.weakest).toEqual({ title: 'Agenda', index: 2, pct: 5 / 9 });
  });

  it('courbe : part formée à la fin de chaque semaine, semaine ISO en libellé', () => {
    const w = trainedByWeek(data, path, NOW, 4);
    expect(w.map((x) => x.label)).toEqual(['S48', 'S49', 'S50', 'S51']);
    expect(w.map((x) => Math.round(x.pct * 9))).toEqual([0, 0, 1, 5]);
    expect(trainedByWeek(data, path, NOW, 'all').length).toBe(6);
  });

  it('CSV structure × module : valeurs en %, structure de moins de 5 personnes masquée', () => {
    const csv = structuresCsv(structureStats(data, path, NOW), {
      structure: 'Structure',
      people: 'Personnes',
      trained: 'Formées (%)',
      masked: '—',
    });
    expect(csv.split('\n')).toEqual([
      'Structure;Personnes;1 · Prise en main;2 · Agenda;Formées (%)',
      'Antenne Nord;5;100;80;80',
      'Antenne Sud;—;—;—;—',
    ]);
  });
});

describe('weekTicks', () => {
  it('au plus 4 étiquettes, la dernière toujours, 40 px d’écart au moins', () => {
    expect(weekTicks(8, 600)).toEqual([1, 4, 7]);
    expect(weekTicks(4, 600)).toEqual([0, 1, 2, 3]);
    // 390 px : zone de ~280 px, 12 semaines (dx ≈ 25 px) → pas de 4 au moins
    const t = weekTicks(12, 280);
    expect(t.length).toBeLessThanOrEqual(4);
    expect(t[t.length - 1]).toBe(11);
    for (let i = 1; i < t.length; i++) expect(((t[i]! - t[i - 1]!) * 280) / 11).toBeGreaterThanOrEqual(40);
    expect(weekTicks(3, 30)).toEqual([2]);
    expect(weekTicks(1, 100)).toEqual([0]);
    expect(weekTicks(0, 100)).toEqual([]);
  });
});

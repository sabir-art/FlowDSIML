import { describe, expect, it } from 'vitest';
import {
  dayOf,
  groupLog,
  iconOf,
  linesOf,
  manualOf,
  restorableSteps,
  restoreStateOf,
  restoredContext,
  stepIdOf,
  stillOnline,
  timeFr,
  valuesOf,
  type LogRow,
} from './historyModel';

const now = new Date(2026, 11, 9, 15, 0);
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
const row = (
  id: number,
  when: string,
  run: string | null,
  user = 'u1',
  patch: Partial<LogRow> = {},
): LogRow => ({
  id,
  at: when,
  user_id: user,
  run_id: run,
  tool: 'set_hotspot',
  summary_key: 'agent.history.set_hotspot',
  summary_params: { step: 1, bubble: 1 },
  confirm_label: null,
  before: null,
  after: null,
  ...patch,
});

describe('Historique de la démo (AGENT-01)', () => {
  it('jours : aujourd’hui, hier, puis la date', () => {
    expect([dayOf(at(9, 10), now), dayOf(at(8, 23), now), dayOf(at(3, 9), now)]).toEqual([
      'today',
      'yesterday',
      '2026-12-03',
    ]);
  });

  it('heure à la française, espaces insécables', () => {
    expect(timeFr(at(9, 10, 42))).toBe('10 h 42');
    expect(timeFr(at(9, 9, 7))).toBe('9 h 07');
    expect(timeFr(at(9, 0, 5))).toBe('0 h 05');
  });

  it('regroupe par jour puis par demande ; une ligne sans demande est seule', () => {
    const days = groupLog(
      [
        row(5, at(9, 10, 42), 'r1'),
        row(4, at(9, 10, 41), 'r1'),
        row(3, at(9, 9, 15), null),
        row(2, at(9, 9, 14), null),
        row(1, at(8, 17, 3), 'r0', 'u2'),
      ],
      now,
    );
    expect(days.map((d) => [d.day, d.runs.map((r) => r.rows.length)])).toEqual([
      ['today', [2, 1, 1]],
      ['yesterday', [1]],
    ]);
  });

  it('avant / après : valeurs texte et titre de ce qui a été créé, jamais les identifiants', () => {
    expect(
      valuesOf([{ table: 'hotspots', id: 'h1', values: { body: 'Cliquez ici.', step_id: 's1' } }]),
    ).toEqual(['Cliquez ici.']);
    expect(valuesOf([{ struct: { op: 'add_step', title: 'Bienvenue', created: 's9' } }])).toEqual([
      'Bienvenue',
    ]);
    expect(valuesOf(null)).toEqual([]);
  });

  it('voix off : ni chemin ni durée du fichier audio dans « Voir » (spec §6)', () => {
    const before = [
      {
        table: 'steps',
        id: 's1',
        values: { voice_path: 'ws/d1/s1.mp3', voice_duration_ms: 4200, voice_transcript: 'Bienvenue.' },
      },
    ];
    expect(valuesOf(before)).toEqual(['Bienvenue.']);
    expect(
      valuesOf([{ table: 'steps', id: 's1', values: { voice_path: null, voice_duration_ms: null } }]),
    ).toEqual([]);
  });

  it('étape visée : ligne d’étape, étape d’une bulle, ou étape créée', () => {
    const steps = row(1, at(9, 9), null, 'u1', { after: [{ table: 'steps', id: 's2', values: {} }] });
    const bubble = row(2, at(9, 9), null, 'u1', { after: [{ table: 'hotspots', id: 'h1', values: {} }] });
    expect(stepIdOf(steps, () => undefined)).toBe('s2');
    expect(stepIdOf(bubble, (id) => (id === 'h1' ? 's1' : undefined))).toBe('s1');
  });

  it('icône de l’outil', () => {
    expect(['set_hotspot', 'set_cta', 'set_texts', 'delete_steps', 'add_step'].map(iconOf)).toEqual([
      'bubble',
      'cta',
      'texts',
      'delete',
      'step',
    ]);
  });

  it('lignes de réglage du journal (thème, voix off) ; entrées mal formées ignorées', () => {
    const lines = [{ field: 'primary', before: '#A3195B', after: '#1F6FEB' }];
    expect(linesOf({ step: 0, lines: [...lines, { field: 'radius', before: 20 }, 'x'] })).toEqual(lines);
    expect(linesOf({ step: 0 })).toEqual([]);
    expect(linesOf(null)).toEqual([]);
  });
});

describe('AGENT-03 : Rétablir depuis l’Historique', () => {
  const ctx = (steps: Array<[string, string | null]>, missing: number[] = []) => ({
    steps: new Map(steps),
    voices: [{ id: 'vt1', step_id: 's1', voice_path: 'ws/d/old.mp3' }],
    blocked: new Map(missing.map((id) => [id, 'file' as const])),
  });
  const voice = (patch: Partial<LogRow> = {}) =>
    row(7, at(9, 10), null, 'u1', {
      tool: 'delete_voice',
      restore_ref: { kind: 'voice', trash: 'vt1' },
      ...patch,
    });
  it('sans corbeille : rien à rétablir', () => {
    expect(restoreStateOf(row(1, at(9, 10), null), now, ctx([])).kind).toBe('none');
  });
  it('voix supprimée, étape sans voix : rétablissable 30 jours', () => {
    const s = restoreStateOf(voice(), now, ctx([['s1', null]]));
    expect(s.kind).toBe('available');
    expect(s.kind === 'available' && s.until.getTime() - new Date(at(9, 10)).getTime()).toBe(30 * 86_400_000);
  });
  it('la même voix est revenue (Annuler) : pas de « Rétablir » qui la reposerait', () => {
    expect(restoreStateOf(voice(), now, ctx([['s1', 'ws/d/old.mp3']])).kind).toBe('back');
  });
  it('autre voix en place : rétablissable (la fenêtre de remplacement suit)', () => {
    expect(restoreStateOf(voice(), now, ctx([['s1', 'ws/d/new.mp3']])).kind).toBe('available');
  });
  it('étape supprimée : bloqué, avec la raison', () => {
    expect(restoreStateOf(voice(), now, ctx([]))).toMatchObject({ kind: 'blocked', reason: 'step' });
  });
  it('audio introuvable découvert au clic : bloqué, avec la raison', () => {
    expect(restoreStateOf(voice(), now, ctx([['s1', null]], [7]))).toMatchObject({
      kind: 'blocked',
      reason: 'file',
    });
  });
  it('au-delà de 30 jours : supprimé définitivement', () => {
    const old = voice({ at: new Date(2026, 10, 1).toISOString() });
    expect(restoreStateOf(old, now, ctx([['s1', null]])).kind).toBe('purged');
  });
  it('déjà rétabli : la date et qui', () => {
    expect(restoreStateOf(voice({ restored_at: at(9, 11), restored_by: 'u1' }), now, ctx([]))).toEqual({
      kind: 'restored',
      at: at(9, 11),
      by: 'u1',
    });
  });
  it('étapes toutes revenues pendant la session : rien à rétablir', () => {
    const r = row(8, at(9, 10), null, 'u1', {
      tool: 'delete_steps',
      restore_ref: { kind: 'steps', ids: ['s1'] },
    });
    expect(restoreStateOf(r, now, ctx([['s1', null]])).kind).toBe('none');
    expect(restoreStateOf(r, now, ctx([])).kind).toBe('available');
  });
  it('bulles (§7) : rétablissables, « Déjà en place. », étape supprimée', () => {
    const r = row(9, at(9, 10), null, 'u1', {
      tool: 'delete_hotspots',
      summary_params: { step: 1, count: 2 },
      restore_ref: { kind: 'bubbles', trash: 'ht1' },
    });
    const c = (steps: string[], hotspots: string[]) => ({
      steps: new Map(steps.map((id) => [id, null] as [string, null])),
      voices: [],
      blocked: new Map(),
      hotspots: new Set(hotspots),
      bubbles: [{ id: 'ht1', ids: ['h1', 'h2'], steps: ['s1'] }],
    });
    expect(restoreStateOf(r, now, c(['s1'], [])).kind).toBe('available');
    expect(restoreStateOf(r, now, c(['s1'], ['h1', 'h2'])).kind).toBe('back');
    expect(restoreStateOf(r, now, c([], []))).toMatchObject({ kind: 'blocked', reason: 'step' });
    expect(restoredContext(r)).toBe('pl');
  });
  it('accord : quiz au masculin, plusieurs éléments au pluriel', () => {
    expect(
      restoredContext(row(1, at(9, 10), null, 'u1', { tool: 'delete_quiz', summary_params: { count: 3 } })),
    ).toBe('m');
    expect(
      restoredContext(row(1, at(9, 10), null, 'u1', { tool: 'delete_steps', summary_params: { count: 2 } })),
    ).toBe('pl');
    expect(restoredContext(voice())).toBeUndefined();
  });
});

describe('étapes supprimées à la main (AG3-6)', () => {
  const gone = (id: number, ids: string[], d = 9, patch: Partial<LogRow> = {}) =>
    row(id, at(d, 10), null, 'u1', {
      tool: 'delete_steps',
      summary_params: { manual: true, count: ids.length, title: 'Écran 4', image: 'x/4.webp' },
      restore_ref: { kind: 'steps', ids, online: 'v2' },
      ...patch,
    });
  const ctx = (steps: string[]) => ({
    steps: new Map(steps.map((id) => [id, null] as [string, null])),
    voices: [],
    blocked: new Map(),
  });
  it('titre et image de la première ; rien pour une action de l’assistant', () => {
    expect(manualOf(gone(1, ['s4']))).toEqual({ title: 'Écran 4', image: 'x/4.webp', items: [] });
    expect(manualOf(row(1, at(9, 10), null))).toBeNull();
  });
  it('SEL-M : numéro et titre de chaque étape du groupe', () => {
    const items = [{ step: 2, title: 'Écran 2' }, { step: 4 }, 'x', { title: 'sans numéro' }];
    const r = gone(1, ['s2', 's4'], 9, { summary_params: { manual: true, count: 2, items } });
    expect(manualOf(r)?.items).toEqual([
      { step: 2, title: 'Écran 2' },
      { step: 4, title: '' },
    ]);
  });
  it('encore en ligne : tant que la même version est en ligne, et pas une fois rétablie', () => {
    expect(stillOnline(gone(1, ['s4']), 'v2')).toBe(true);
    expect(stillOnline(gone(1, ['s4']), 'v3')).toBe(false);
    expect(stillOnline(gone(1, ['s4']), null)).toBe(false);
    expect(stillOnline(gone(1, ['s4'], 9, { restored_at: at(9, 11) }), 'v2')).toBe(false);
  });
  it('étapes à rétablir : comptées une fois, sans les revenues, les rétablies ni les plus de 30 jours', () => {
    const old = gone(4, ['s9'], 9, { at: new Date(2026, 10, 1).toISOString() });
    const rows = [
      gone(1, ['s4', 's5']),
      gone(2, ['s5']),
      gone(3, ['s6'], 9, { restored_at: at(9, 11) }),
      old,
      row(5, at(9, 10), null),
    ];
    expect(restorableSteps(rows, now, ctx(['s1']))).toBe(2);
    expect(restorableSteps(rows, now, ctx(['s1', 's5']))).toBe(1);
  });
});

import { describe, expect, it } from 'vitest';
import { dayOf, groupLog, iconOf, linesOf, stepIdOf, timeFr, valuesOf, type LogRow } from './historyModel';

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

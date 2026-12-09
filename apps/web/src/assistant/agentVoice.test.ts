import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';
import { voiceTime } from './agentVoice';

const step = (id: string, script: string | null, path: string | null = null) => ({
  id,
  voice_transcript: script,
  voice_path: path,
});
const snap = (steps: ReturnType<typeof step>[]): EditSnapshot =>
  ({
    steps,
    hotspots: [],
    demo: { id: 'd1', settings: {} },
    variables: [{ key: 'company', default_value: 'Acme' }],
  }) as unknown as EditSnapshot;

describe('voix off générée par l’assistant (C4)', () => {
  it('fenêtre : étapes dans l’ordre, durée estimée, ancien audio compté, script avec ses variables', () => {
    const s = snap([
      step('a', 'Bienvenue chez {{company}}.'),
      step('b', 'x'.repeat(150), 'old.mp3'),
      step('c', 'Cliquez ici.'),
    ]);
    const r = planEdit('generate_voice', { steps: ['3', 'b'] }, s);
    expect(r.ok && r.edit).toMatchObject({
      tool: 'generate_voice',
      part: 'voiceGen',
      step: 2,
      count: 2,
      changes: [],
      confirm: { kind: 'generate_voice', count: 2, replaced: 1 },
    });
    expect(r.ok && r.edit.voice?.steps.map((x) => x.n)).toEqual([2, 3]);
    expect(r.ok && r.edit.confirm?.seconds).toBeGreaterThan(10);
    const one = planEdit('generate_voice', { steps: ['1'] }, s);
    expect(one.ok && one.edit.voice?.steps[0]).toMatchObject({
      text: 'Bienvenue chez Acme.',
      raw: 'Bienvenue chez {{company}}.',
    });
    expect(one.ok && one.edit.confirm?.n).toBe(1);
  });

  it('refus : étape inconnue, étape sans script, liste vide', () => {
    const s = snap([step('a', 'Texte'), step('b', '  ')]);
    expect(planEdit('generate_voice', { steps: ['9'] }, s)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('generate_voice', { steps: ['1', '2'] }, s)).toEqual({ ok: false, code: 'NO_SCRIPT' });
    expect(planEdit('generate_voice', { steps: [] }, s)).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('durées : « 40 s », « 1 min », « 12 min 30 s », espaces insécables', () => {
    expect(voiceTime(40)).toBe('40 s');
    expect(voiceTime(60)).toBe('1 min');
    expect(voiceTime(750)).toBe('12 min 30 s');
  });
});

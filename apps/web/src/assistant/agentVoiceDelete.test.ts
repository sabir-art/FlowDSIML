import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, undoPatches, type EditSnapshot } from './agentEdits';

const step = (
  id: string,
  o: { path?: string | null; ms?: number | null; script?: string | null; title?: string; ai?: boolean } = {},
) => ({
  id,
  title: o.title ?? null,
  voice_path: o.path ?? null,
  voice_duration_ms: o.ms ?? null,
  voice_transcript: o.script ?? null,
  options: o.ai ? { aiVoice: true, aiVoiceName: 'Léa', other: 1 } : { other: 1 },
});
const snap = (steps: ReturnType<typeof step>[]): EditSnapshot =>
  ({ steps, hotspots: [], demo: { id: 'd1', settings: {} } }) as unknown as EditSnapshot;

describe('voix off supprimée par l’assistant (delete_voice, C)', () => {
  const s = snap([
    step('a', { path: 'v/a.mp3', ms: 4200, script: 'Bienvenue.', title: 'Accueil', ai: true }),
    step('b', { script: 'Sans audio.' }),
  ]);

  it('retire l’audio de l’étape (chemin, durée, repère IA), garde le script et les autres options', () => {
    const r = planEdit('delete_voice', { steps: ['1'] }, s);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.edit).toMatchObject({ tool: 'delete_voice', part: 'delete', step: 1, count: 1 });
    expect(r.edit.changes).toEqual([
      {
        table: 'steps',
        id: 'a',
        before: {
          voice_path: 'v/a.mp3',
          voice_duration_ms: 4200,
          options: { aiVoice: true, aiVoiceName: 'Léa', other: 1 },
        },
        after: { voice_path: null, voice_duration_ms: null, options: { aiVoiceName: 'Léa', other: 1 } },
      },
    ]);
    expect('voice_transcript' in r.edit.changes[0]!.after).toBe(false);
    expect(r.edit.preview).toEqual([
      { field: 'deletedVoice', kind: 'text', before: 'Bienvenue.', after: '', step: 1 },
    ]);
    expect(r.edit.confirm).toEqual({
      kind: 'delete_voice',
      count: 1,
      items: [{ n: 1, text: 'Accueil' }],
      n: 1,
    });
  });

  it('étape visée par son identifiant comme par son numéro', () => {
    const a = planEdit('delete_voice', { steps: ['a'] }, s);
    const b = planEdit('delete_voice', { steps: [1] }, s);
    expect(a.ok && a.edit.changes).toEqual(b.ok && b.edit.changes);
  });

  it('refus : étape sans audio, étape inconnue, entrée invalide', () => {
    expect(planEdit('delete_voice', { steps: ['2'] }, s)).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(planEdit('delete_voice', { steps: ['9'] }, s)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_voice', { steps: ['zz'] }, s)).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    expect(planEdit('delete_voice', { steps: [] }, s)).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(planEdit('delete_voice', {}, s)).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('« Tout annuler » remet l’audio d’avant (le fichier n’a pas été retiré)', () => {
    const r = planEdit('delete_voice', { steps: ['1'] }, s);
    if (!r.ok) throw new Error('plan');
    const now = { ...r.edit.changes[0]!.after };
    const { patches, skipped } = undoPatches(r.edit.changes, () => now);
    expect(skipped).toBe(0);
    expect(patches[0]?.after).toMatchObject({ voice_path: 'v/a.mp3', voice_duration_ms: 4200 });
  });

  it('plusieurs étapes : dans l’ordre, sans doublon, celles sans audio laissées de côté', () => {
    const m = snap([
      step('a', { path: 'v/a.mp3', ms: 1000, title: 'Accueil' }),
      step('b'),
      step('c', { path: 'v/c.mp3', ms: 2000 }),
    ]);
    const r = planEdit('delete_voice', { steps: ['3', 'b', 'a', 'c'] }, m);
    expect(r.ok && r.edit).toMatchObject({ step: 1, count: 2 });
    expect(r.ok && r.edit.changes.map((c) => c.id)).toEqual(['a', 'c']);
    expect(r.ok && r.edit.confirm).toEqual({
      kind: 'delete_voice',
      count: 2,
      items: [
        { n: 1, text: 'Accueil' },
        { n: 3, text: '' },
      ],
    });
  });

  it('25 étapes au plus par demande', () => {
    const many = snap(Array.from({ length: 26 }, (_, k) => step(`s${k}`, { path: `v/${k}.mp3` })));
    const refs = Array.from({ length: 26 }, (_, k) => String(k + 1));
    expect(planEdit('delete_voice', { steps: refs }, many)).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(planEdit('delete_voice', { steps: refs.slice(0, 25) }, many).ok).toBe(true);
  });

  it('proposé au modèle avec sa fenêtre de confirmation (SHIPPED_C), compté par étapes', () => {
    expect(core.SHIPPED_C.has('delete_voice')).toBe(true);
    expect(core.toolByName('delete_voice')?.countField).toBe('steps');
  });
});

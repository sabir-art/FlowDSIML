import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (settings: Record<string, unknown> = {}): EditSnapshot =>
  ({ steps: [], hotspots: [], demo: { id: 'd1', settings } }) as unknown as EditSnapshot;
const plan = (input: Record<string, unknown>, settings?: Record<string, unknown>) =>
  planEdit('set_player_settings', input, snap(settings));
const lines = (r: ReturnType<typeof plan>) =>
  r.ok ? r.edit.preview.map((l) => [l.field, l.before, l.after]) : r;
const after = (r: ReturnType<typeof plan>) =>
  r.ok ? (r.edit.changes[0]!.after.settings as Record<string, unknown>) : null;

describe('set_player_settings (A3d, spec §3.5)', () => {
  it('lecture automatique : une ligne « non → 5 s par étape » ; un délai seul l’allume', () => {
    const r = plan({ autoplay: true, autoplaySeconds: 5 });
    expect(lines(r)).toEqual([['autoplay', 'off', '5']]);
    expect(after(r)!.autoplay).toEqual({ enabled: true, delayMs: 5000 });
    expect(lines(plan({ autoplaySeconds: 2.5 }))).toEqual([['autoplay', 'off', '2.5']]);
    expect(lines(plan({ autoplay: false }, { autoplay: { enabled: true, delayMs: 4000 } }))).toEqual([
      ['autoplay', '4', 'off'],
    ]);
  });

  it('barre de progression (dans le thème), checklist : clés données seulement', () => {
    const r = plan(
      {
        progress: false,
        checklist: true,
        checklistTitle: 'Votre parcours',
        checklistPosition: 'left',
      },
      { locale: 'fr', theme: { primary: '#123456' }, voice: { player: 'orb' } },
    );
    expect(lines(r)).toEqual([
      ['progress', 'true', 'false'],
      ['checklist', 'false', 'true'],
      ['checklistTitle', '', 'Votre parcours'],
      ['checklistPosition', 'right', 'left'],
    ]);
    expect(after(r)).toEqual({
      locale: 'fr',
      theme: { primary: '#123456', progress: false },
      voice: { player: 'orb' },
      checklist: { enabled: true, title: 'Votre parcours', position: 'left' },
    });
  });

  it('refus : hors liste fermée (voix off, sous-titres, orbe…), valeurs hors bornes ; rien qui change', () => {
    for (const input of [
      { player: 'orb' },
      { captions: true },
      { language: 'nl' },
      // D23 (r105) : une seule langue, la langue du lecteur n'est plus un champ de l'outil
      { language: 'en' },
      { autoplaySeconds: 1 },
      { autoplaySeconds: 31 },
      { checklistPosition: 'top' },
      { progress: 'oui' },
    ])
      expect(plan(input)).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(plan({ progress: true })).toEqual({ ok: false, code: 'NO_CHANGE' });
  });

  it('proposé au modèle (SHIPPED_M)', () => {
    expect(core.SHIPPED_M.has('set_player_settings')).toBe(true);
    expect(core.toolByName('set_player_settings')?.status).toBe('ready');
  });
});

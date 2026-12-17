import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, type EditSnapshot } from './agentEdits';

const snap = (settings: Record<string, unknown> = {}): EditSnapshot =>
  ({ steps: [], hotspots: [], demo: { id: 'd1', settings } }) as unknown as EditSnapshot;
const plan = (input: Record<string, unknown>, settings?: Record<string, unknown>) =>
  planEdit('set_spotlight', input, snap(settings));
const lines = (r: ReturnType<typeof plan>) =>
  r.ok ? r.edit.preview.map((l) => [l.field, l.before, l.after]) : r;
const after = (r: ReturnType<typeof plan>) =>
  r.ok ? (r.edit.changes[0]!.after.settings as Record<string, unknown>) : null;

describe('set_spotlight (outils « plus tard », groupe 2)', () => {
  it('allumer : une ligne, valeurs du panneau gardées ; le reste des réglages est intact', () => {
    const r = plan({ enabled: true }, { locale: 'en', theme: { primary: '#123456' } });
    expect(lines(r)).toEqual([['spotlight', 'false', 'true']]);
    expect(after(r)).toEqual({
      locale: 'en',
      theme: { primary: '#123456' },
      spotlight: { enabled: true, size: 220, dim: 55 },
    });
    expect(r.ok && r.edit.part).toBe('spotlight');
  });

  it('une taille ou un assombrissement seul allume le projecteur ; valeurs arrondies', () => {
    expect(lines(plan({ size: 300 }))).toEqual([
      ['spotlight', 'false', 'true'],
      ['spotlightSize', '220', '300'],
    ]);
    expect(lines(plan({ dim: 70.4 }, { spotlight: { enabled: true, size: 260, dim: 40 } }))).toEqual([
      ['spotlightDim', '40', '70'],
    ]);
  });

  it('éteindre : une ligne, taille et assombrissement gardés pour la prochaine fois', () => {
    const was = { enabled: true, size: 260, dim: 40, fixedOnReducedMotion: false };
    const r = plan({ enabled: false, size: 300 }, { spotlight: was });
    expect(lines(r)).toEqual([['spotlight', 'true', 'false']]);
    expect(after(r)!.spotlight).toEqual({ ...was, enabled: false, size: 300 });
  });

  it('refus : clé inconnue, bornes du panneau, type ; rien qui change', () => {
    for (const input of [
      { step: 1 },
      { size: 119 },
      { size: 401 },
      { dim: 19 },
      { dim: 81 },
      { enabled: 'oui' },
      { size: '300' },
    ])
      expect(plan(input)).toEqual({ ok: false, code: 'BAD_INPUT' });
    expect(plan({ enabled: false })).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(plan({ size: 220 }, { spotlight: { enabled: true } })).toEqual({ ok: false, code: 'NO_CHANGE' });
  });

  it('proposé au modèle (SHIPPED_M), plus « plus tard »', () => {
    expect(core.SHIPPED_M.has('set_spotlight')).toBe(true);
    expect(core.toolByName('set_spotlight')?.status).toBe('ready');
  });
});

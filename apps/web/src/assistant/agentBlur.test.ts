import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, type EditSnapshot } from './agentEdits';

const step = (id: string, kind: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind,
  title: id,
  body: '',
  options: {},
  cta: null,
  video: {},
  chapter_id: null,
  zoom: null,
  blurs: [],
  image_path: kind === 'image' ? `cap/${id}.png` : null,
  ...extra,
});
const snap = (): EditSnapshot =>
  ({
    steps: [
      step('s1', 'image', { blurs: [{ x: 0.5, y: 0.5, w: 0.1, h: 0.1, intensity: 6 }] }),
      step('s2', 'text'),
      step('s3', 'image', { image_path: null }),
    ],
    hotspots: [],
    demo: { id: 'd1', settings: {} },
  }) as unknown as EditSnapshot;
const plan = (input: Record<string, unknown>) => planEdit('add_blur_zones', input, snap());

describe('add_blur_zones (outils « plus tard », groupe 2)', () => {
  it('ajoute après les zones existantes, en fractions de la capture, intensité par défaut', () => {
    const r = plan({
      step: 1,
      zones: [
        { x: 10, y: 20, w: 30, h: 5 },
        { x: 0, y: 90, w: 100, h: 10, style: 'solid' },
      ],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.edit.changes).toEqual([
      {
        table: 'steps',
        id: 's1',
        before: { blurs: [{ x: 0.5, y: 0.5, w: 0.1, h: 0.1, intensity: 6 }] },
        after: {
          blurs: [
            { x: 0.5, y: 0.5, w: 0.1, h: 0.1, intensity: 6 },
            { x: 0.1, y: 0.2, w: 0.3, h: 0.05, intensity: 12 },
            { x: 0, y: 0.9, w: 1, h: 0.1, intensity: 12, style: 'solid' },
          ],
        },
      },
    ]);
    expect(r.edit.preview).toEqual([
      { field: 'blurZones', kind: 'setting', before: '1', after: '3', step: 1 },
    ]);
    expect([r.edit.step, r.edit.part]).toEqual([1, 'step']);
  });

  it('refus : étape sans capture, zone hors de la capture, trop petite, style inconnu, liste vide', () => {
    const z = { x: 10, y: 10, w: 10, h: 10 };
    expect(plan({ step: 9, zones: [z] })).toEqual({ ok: false, code: 'UNKNOWN_TARGET' });
    for (const input of [
      { step: 2, zones: [z] },
      { step: 3, zones: [z] },
      { step: 1, zones: [] },
      { step: 1, zones: [{ ...z, x: 95 }] },
      { step: 1, zones: [{ ...z, w: 0.5 }] },
      { step: 1, zones: [{ ...z, style: 'ellipse' }] },
      { step: 1, zones: [{ ...z, url: 'https://x.example' }] },
      { step: 1, zones: [z], remove: true },
    ])
      expect(plan(input)).toEqual({ ok: false, code: 'BAD_INPUT' });
  });

  it('livré (SHIPPED_M), compté pour le seuil des 25 ; aucun outil pour retirer un flou', () => {
    expect(core.SHIPPED_M.has('add_blur_zones')).toBe(true);
    expect(core.toolByName('add_blur_zones')?.countField).toBe('zones');
    expect(core.AGENT_TOOLS.some((t) => /remove_blur|delete_blur/.test(t.name))).toBe(false);
  });
});

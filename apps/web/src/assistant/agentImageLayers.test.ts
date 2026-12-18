import { describe, expect, it } from 'vitest';
import { agent as core } from '@flowdsiml/core';
import { planEdit, type EditSnapshot } from './agentEdits';
import { zoneOf } from './agentImageLayers';

const media = [
  {
    id: 'm1',
    name: 'logo-acme.png',
    path: 'ws/m1.png',
    mime: 'image/png',
    width: 200,
    height: 100,
    created_at: '2026-12-01T10:00:00Z',
  },
  {
    id: 'm2',
    name: 'notes.pdf',
    path: 'ws/m2.pdf',
    mime: 'application/pdf',
    width: null,
    height: null,
    created_at: '',
  },
];
const L1 = { id: 'L1', path: 'ws/l1.png', name: 'logo.png', x: 0.05, y: 0.05, w: 0.2, h: 0.1 };
const snap = (images: unknown[] = [L1]) =>
  ({
    steps: [
      { id: 'a', kind: 'image', image_path: 'ws/a.png', options: { zoom: 1, images } },
      { id: 'b', kind: 'text', image_path: null, options: {} },
    ],
    hotspots: [],
    media,
  }) as unknown as EditSnapshot;

describe('add_image_layer (M, agent-01-outils-plus-tard.md §1)', () => {
  it('image de la médiathèque, texte alternatif proposé : aperçu en deux lignes', () => {
    const r = planEdit('add_image_layer', { step: '1', media: 'm1', alt: 'Logo Acme' }, snap());
    if (!r.ok) throw new Error(r.code);
    expect(r.edit).toMatchObject({ tool: 'add_image_layer', step: 1, part: 'step', changes: [] });
    expect(r.edit.imageLayer).toEqual({
      stepId: 'a',
      media: { id: 'm1', name: 'logo-acme.png', path: 'ws/m1.png', mime: 'image/png' },
      alt: 'Logo Acme',
    });
    expect(r.edit.preview.map((l) => [l.field, l.after])).toEqual([
      ['layerAdded', 'logo-acme.png'],
      ['layerAltAdded', 'Logo Acme'],
    ]);
  });
  it('sans texte alternatif : image décorative (dit dans l’aperçu)', () => {
    const r = planEdit('add_image_layer', { step: '1', media: 'm1' }, snap());
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.preview[1]).toMatchObject({ field: 'layerAltAdded', after: '' });
  });
  it('refus : 10 images, image introuvable ou pas une image, étape sans capture', () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({ ...L1, id: `L${i}` }));
    expect(planEdit('add_image_layer', { step: '1', media: 'm1' }, snap(ten))).toEqual({
      ok: false,
      code: 'LAYERS_FULL',
      params: { n: 1, max: 10 },
    });
    expect(planEdit('add_image_layer', { step: '1', media: 'm9' }, snap())).toEqual({
      ok: false,
      code: 'MEDIA_NOT_FOUND',
    });
    expect(planEdit('add_image_layer', { step: '1', media: 'm2' }, snap())).toEqual({
      ok: false,
      code: 'MEDIA_NOT_FOUND',
    });
    expect(planEdit('add_image_layer', { step: '2', media: 'm1' }, snap())).toEqual({
      ok: false,
      code: 'NO_CAPTURE',
    });
    expect(planEdit('add_image_layer', { step: '1', media: 'm1', alt: 'x'.repeat(121) }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });
});

describe('set_image_layer (M, §2)', () => {
  it('centre et largeur en % : proportions gardées, position en zones, taille', () => {
    const r = planEdit('set_image_layer', { layer: 'L1', x: 50, y: 50, w: 40 }, snap());
    if (!r.ok) throw new Error(r.code);
    const after = (r.edit.changes[0]!.after.options as { images: Array<Record<string, number>> }).images[0]!;
    expect(after).toMatchObject({ x: 0.3, y: 0.4, w: 0.4, h: 0.2 });
    expect(r.edit.preview.map((l) => [l.field, l.before, l.after])).toEqual([
      ['layerPos', 'tl', 'mc'],
      ['layerSize', '20', '40'],
    ]);
    expect(r.edit.labelKey).toBeUndefined();
  });
  it('même zone : « déplacée légèrement » ; opacité, texte alternatif', () => {
    const r = planEdit('set_image_layer', { layer: 'L1', x: 16, opacity: 60, alt: 'Logo Acme' }, snap());
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.preview.map((l) => [l.field, l.before, l.after])).toEqual([
      ['layerPos', 'tl', '|same'],
      ['layerOpacity', '100', '60'],
      ['layerAlt', '', 'Logo Acme'],
    ]);
  });
  it('seul « masquée » change : libellé « Masquer l’image », puis « Afficher »', () => {
    const r = planEdit('set_image_layer', { layer: 'L1', hidden: true }, snap());
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.labelKey).toBe('set_image_layer_hide');
    const back = planEdit('set_image_layer', { layer: 'L1', hidden: false }, snap([{ ...L1, hidden: true }]));
    if (!back.ok) throw new Error(back.code);
    expect(back.edit.labelKey).toBe('set_image_layer_show');
  });
  it('refus : image introuvable, valeurs hors bornes, rien ne change', () => {
    expect(planEdit('set_image_layer', { layer: 'L9', w: 30 }, snap())).toEqual({
      ok: false,
      code: 'LAYER_NOT_FOUND',
    });
    expect(planEdit('set_image_layer', { layer: 'L1', w: 2 }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
    expect(planEdit('set_image_layer', { layer: 'L1', opacity: 5 }, snap())).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
    expect(planEdit('set_image_layer', { layer: 'L1', w: 20 }, snap())).toEqual({
      ok: false,
      code: 'NO_CHANGE',
    });
  });
  it('largeur seule : le centre est gardé, pas de ligne de position', () => {
    const r = planEdit('set_image_layer', { layer: 'L1', w: 10 }, snap());
    if (!r.ok) throw new Error(r.code);
    expect(r.edit.preview.map((l) => l.field)).toEqual(['layerSize']);
    const after = (r.edit.changes[0]!.after.options as { images: Array<Record<string, number>> }).images[0]!;
    expect(after).toMatchObject({ x: 0.1, y: 0.075, w: 0.1, h: 0.05 });
  });
  it('l’image reste dans la capture : centre près d’un bord, image trop haute', () => {
    const r = planEdit('set_image_layer', { layer: 'L1', x: 0, y: 100 }, snap());
    if (!r.ok) throw new Error(r.code);
    const a = (r.edit.changes[0]!.after.options as { images: Array<Record<string, number>> }).images[0]!;
    expect(a).toMatchObject({ x: 0, y: 0.9, w: 0.2, h: 0.1 });
    const tall = planEdit('set_image_layer', { layer: 'L1', w: 100 }, snap([{ ...L1, w: 0.1, h: 0.5 }]));
    if (!tall.ok) throw new Error(tall.code);
    const t = (tall.edit.changes[0]!.after.options as { images: Array<Record<string, number>> }).images[0]!;
    expect(t.h).toBe(1);
    expect(t.w).toBe(0.2);
    expect(t.y).toBe(0);
  });
  it('zones : 9 cases', () => {
    expect([zoneOf(0.1, 0.1), zoneOf(0.5, 0.5), zoneOf(0.9, 0.5), zoneOf(0.5, 0.9)]).toEqual([
      'tl',
      'mc',
      'mr',
      'bc',
    ]);
  });
  it('registre : M, livrés', () => {
    for (const n of ['add_image_layer', 'set_image_layer']) {
      expect(core.toolByName(n)?.base).toBe('M');
      expect(core.SHIPPED_M.has(n)).toBe(true);
    }
  });
});

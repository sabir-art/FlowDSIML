import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const media = (id: string, width: number, height: number, mime = 'image/png') => ({
  id,
  name: `${id}.png`,
  path: `ws/media/${id}.png`,
  mime,
  width,
  height,
  created_at: '2026-12-03T10:00:00Z',
});
const snap = {
  steps: [
    {
      id: 's1',
      kind: 'image',
      title: 'Liste',
      image_path: 'ws/s1.webp',
      image_width: 1280,
      image_height: 800,
      blurs: [{ x: 0, y: 0, w: 1, h: 1 }],
      zoom: { x: 50, y: 50, scale: 2 },
    },
    { id: 's2', kind: 'html', title: 'Page', image_path: null },
  ],
  hotspots: [
    { id: 'h1', step_id: 's1', position: 0 },
    { id: 'h2', step_id: 's1', position: 1 },
  ],
  media: [
    media('ecran-export', 2560, 1600),
    media('carre', 800, 800),
    media('doc', 10, 10, 'application/pdf'),
  ],
} as unknown as EditSnapshot;

describe('replace_capture : capture remplacée par une image de la médiathèque', () => {
  it('mêmes proportions : rien à vérifier', () => {
    const r = planEdit('replace_capture', { step: 1, media: 'ecran-export' }, snap);
    expect(r.ok && r.edit).toMatchObject({
      tool: 'replace_capture',
      step: 1,
      count: 1,
      changes: [],
      capture: {
        stepId: 's1',
        before: 'ws/s1.webp',
        media: { id: 'ecran-export', name: 'ecran-export.png', at: '2026-12-03T10:00:00Z' },
        mismatch: null,
      },
    });
  });
  it('autres proportions : bulles, flous et zoom comptés, jamais retirés', () => {
    const r = planEdit('replace_capture', { step: 's1', media: 'carre' }, snap);
    expect(r.ok && r.edit.capture?.mismatch).toEqual({ bubbles: 2, blurs: 1, zoom: true });
  });
  it('étape HTML, image inconnue ou fichier qui n’est pas une image : refusé', () => {
    expect(planEdit('replace_capture', { step: 2, media: 'carre' }, snap)).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(planEdit('replace_capture', { step: 1, media: 'absente' }, snap).ok).toBe(false);
    expect(planEdit('replace_capture', { step: 1, media: 'doc' }, snap).ok).toBe(false);
  });
});

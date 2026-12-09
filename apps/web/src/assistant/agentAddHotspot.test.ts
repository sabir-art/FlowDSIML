import { describe, expect, it } from 'vitest';
import { planEdit, type EditSnapshot } from './agentEdits';

const meta = {
  tag: 'BUTTON',
  label: 'Exporter',
  element: { left: 640, top: 400, width: 128, height: 40 },
  viewport: { width: 1280, height: 800 },
};
const snap = {
  steps: [
    { id: 's1', kind: 'image', title: 'Liste', image_path: 'ws/s1.webp', element_meta: meta },
    {
      id: 's2',
      kind: 'html',
      title: 'Page',
      image_path: null,
      html_meta: { links: [{ sel: '#export', href: 'https://app.example/x', label: 'Exporter' }] },
    },
  ],
  hotspots: [{ id: 'h1', step_id: 's1', position: 0 }],
} as unknown as EditSnapshot;

describe('add_hotspot : bulle sur un élément désigné', () => {
  it('capture image : boîte de l’élément cliqué, bulle suivante, vignette', () => {
    const r = planEdit('add_hotspot', { step: 1, target: 'clicked', body: 'Exportez ici.' }, snap);
    expect(r.ok && r.edit).toMatchObject({
      tool: 'add_hotspot',
      part: 'bubble',
      step: 1,
      bubble: 2,
      struct: { op: 'add_hotspot', stepId: 's1', rect: { x: 0.5, y: 0.5, w: 0.1, h: 0.05 }, sel: null },
      spot: { image: 'ws/s1.webp', rect: { x: 0.5, y: 0.5, w: 0.1, h: 0.05 } },
      preview: [
        { field: 'spotOn', after: '|clicked' },
        { field: 'spotText', after: 'Exportez ici.' },
      ],
    });
  });

  it('page HTML : le sélecteur, boîte de secours vide, pas de vignette entourée', () => {
    const r = planEdit('add_hotspot', { step: 's2', target: '#export', title: 'Exporter' }, snap);
    expect(r.ok && r.edit.struct).toMatchObject({ sel: '#export', rect: { x: 0, y: 0, w: 0, h: 0 } });
    expect(r.ok && r.edit.preview[0]).toMatchObject({ field: 'spotOn', after: 'Exporter' });
    expect(r.ok && r.edit.spot).toEqual({ image: null, rect: null });
  });

  it('jamais de position devinée', () => {
    expect(planEdit('add_hotspot', { step: 1, target: '0.4,0.4' }, snap)).toEqual({
      ok: false,
      code: 'NO_ELEMENT',
    });
  });
});

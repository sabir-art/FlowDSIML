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
        { field: 'spotWhere', after: 'middle|center' },
        { field: 'spotText', after: 'Exportez ici.' },
      ],
    });
  });

  it('page HTML : le sélecteur, boîte de secours vide, pas de vignette entourée', () => {
    const r = planEdit('add_hotspot', { step: 's2', target: '#export', title: 'Exporter' }, snap);
    expect(r.ok && r.edit.struct).toMatchObject({ sel: '#export', rect: { x: 0, y: 0, w: 0, h: 0 } });
    expect(r.ok && r.edit.preview[0]).toMatchObject({ field: 'spotOn', after: 'Exporter' });
    expect(r.ok && r.edit.spot).toEqual({ image: null, rect: null, crop: null, size: null });
    expect(r.ok && r.edit.preview.map((l) => l.field)).toEqual(['spotOn', 'spotText']);
  });

  it('jamais de position devinée', () => {
    expect(planEdit('add_hotspot', { step: 1, target: '0.4,0.4' }, snap)).toEqual({
      ok: false,
      code: 'NO_ELEMENT',
    });
  });
});

describe('add_hotspot : élément relevé d’une capture (AGENT-01 b, spec agent-01-elements §1)', () => {
  const step = {
    id: 's3',
    kind: 'image',
    title: 'Factures',
    image_path: 'ws/s3.webp',
    image_width: 1280,
    image_height: 800,
    options: { crop: { x: 0, y: 0, w: 0.5, h: 1 } },
    element_meta: {
      ...meta,
      targets: [{ id: 't1', rect: { x: 0.3, y: 0.05, w: 0.1, h: 0.05 }, label: 'Exporter', role: 'button' }],
    },
  };
  const s3 = { steps: [step], hotspots: [] } as unknown as EditSnapshot;

  it('la carte dit le rôle et le libellé, puis la position en mots ; la vignette montre le cadre', () => {
    const r = planEdit('add_hotspot', { step: 's3', target: 't1', title: 'Exporter' }, s3);
    expect(r.ok && r.edit.preview.slice(0, 2)).toMatchObject([
      { field: 'spotOn', after: '|el|button|Exporter' },
      { field: 'spotWhere', after: 'top|right' },
    ]);
    expect(r.ok && r.edit.spot).toEqual({
      image: 'ws/s3.webp',
      rect: { x: 0.6, y: 0.05, w: 0.2, h: 0.05 },
      crop: { x: 0, y: 0, w: 0.5, h: 1 },
      size: { width: 1280, height: 800 },
    });
    // La bulle est posée à la boîte de la vignette (relative au cadre)
    expect(r.ok && r.edit.struct).toMatchObject({ rect: { x: 0.6, y: 0.05, w: 0.2, h: 0.05 }, sel: null });
  });
});

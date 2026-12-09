import { describe, expect, it } from 'vitest';
import { checkAddHotspot, targetsOf } from './agentHotspotTarget';

const clicked = {
  tag: 'BUTTON',
  label: 'Nouvelle opportunité',
  element: { left: 128, top: 80, width: 256, height: 40 },
  viewport: { width: 1280, height: 800 },
};
const image = { id: 's1', kind: 'image', element_meta: clicked };
const bare = { id: 's2', kind: 'image', element_meta: null };
const html = {
  id: 's3',
  kind: 'html',
  html_meta: {
    links: [
      { sel: '#export', href: 'https://app.example/export', label: 'Exporter' },
      { sel: '#export', href: 'https://app.example/x', label: 'Doublon' },
      { sel: 'nav a:nth-of-type(2)', href: 'https://app.example/contacts', label: 'Contacts' },
    ],
  },
};
const steps = [image, bare, html];

describe('add_hotspot : éléments désignables (option a)', () => {
  it('capture image : seulement l’élément cliqué ; page HTML : ses éléments, sans l’adresse visée', () => {
    expect(targetsOf(image)).toEqual([{ id: 'clicked', label: 'Nouvelle opportunité', kind: 'clicked' }]);
    expect(targetsOf(bare)).toEqual([]);
    expect(targetsOf(html)).toEqual([
      { id: '#export', label: 'Exporter', kind: 'element' },
      { id: 'nav a:nth-of-type(2)', label: 'Contacts', kind: 'element' },
    ]);
    expect(JSON.stringify(targetsOf(html))).not.toContain('app.example');
  });

  it('élément cliqué : boîte relative à l’écran', () => {
    expect(checkAddHotspot({ step: 1, target: 'clicked', title: 'Ici' }, steps)).toEqual({
      ok: true,
      step: image,
      n: 1,
      target: { kind: 'rect', rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 }, label: 'Nouvelle opportunité' },
      title: 'Ici',
      body: '',
    });
  });

  it('page HTML : le sélecteur de l’élément désigné', () => {
    const r = checkAddHotspot({ step: 's3', target: '#export', body: 'Exportez ici.' }, steps);
    expect(r.ok && r.target).toEqual({ kind: 'sel', sel: '#export', label: 'Exporter' });
  });

  it('jamais de position devinée : élément inconnu, capture sans élément cliqué, coordonnées', () => {
    expect(checkAddHotspot({ step: 2, target: 'clicked' }, steps)).toEqual({ ok: false, code: 'NO_ELEMENT' });
    expect(checkAddHotspot({ step: 3, target: '#inconnu' }, steps)).toEqual({
      ok: false,
      code: 'NO_ELEMENT',
    });
    expect(checkAddHotspot({ step: 1, target: '0.5,0.5' }, steps)).toEqual({ ok: false, code: 'NO_ELEMENT' });
    expect(checkAddHotspot({ step: 9, target: 'clicked' }, steps)).toEqual({
      ok: false,
      code: 'UNKNOWN_TARGET',
    });
    expect(checkAddHotspot({ step: 1, target: 'clicked', title: 'x'.repeat(201) }, steps)).toEqual({
      ok: false,
      code: 'BAD_INPUT',
    });
  });

  it('boîte hors de l’écran : refusée', () => {
    const off = {
      ...image,
      element_meta: { ...clicked, element: { left: 1200, top: 0, width: 200, height: 10 } },
    };
    expect(checkAddHotspot({ step: 1, target: 'clicked' }, [off])).toEqual({ ok: false, code: 'NO_ELEMENT' });
  });
});

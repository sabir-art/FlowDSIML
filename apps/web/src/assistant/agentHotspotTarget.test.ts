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
    expect(targetsOf(image)).toEqual([
      { id: 'clicked', label: 'Nouvelle opportunité', kind: 'clicked', where: 'top left' },
    ]);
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
      target: {
        kind: 'rect',
        rect: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 },
        label: 'Nouvelle opportunité',
        id: 'clicked',
      },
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

describe('add_hotspot : étape recadrée (défaut corrigé le 10/12)', () => {
  // Élément cliqué : x 0,1 à 0,3, y 0,1 à 0,15 de l'image entière. Cadre : la moitié gauche, du haut en bas.
  const cropped = { ...image, id: 's4', options: { crop: { x: 0, y: 0, w: 0.5, h: 1 } } };
  it('la boîte est relative au cadre, comme les bulles (avant : relative à l’image entière, donc décalée)', () => {
    const r = checkAddHotspot({ step: 's4', target: 'clicked' }, [cropped]);
    expect(r.ok && r.target.kind === 'rect' && r.target.rect).toEqual({ x: 0.2, y: 0.1, w: 0.4, h: 0.05 });
    // Trace du défaut : sans le cadre, la bulle tombait à x = 0,1 et faisait 0,2 de large (moitié de la bonne place)
    expect(r.ok && r.target.kind === 'rect' && r.target.rect).not.toEqual({
      x: 0.1,
      y: 0.1,
      w: 0.2,
      h: 0.05,
    });
  });
  it('élément hors du cadre : non proposé, jamais une bulle hors de l’image', () => {
    const outside = { ...image, id: 's5', options: { crop: { x: 0.5, y: 0.5, w: 0.5, h: 0.5 } } };
    expect(targetsOf(outside)).toEqual([]);
    expect(checkAddHotspot({ step: 's5', target: 'clicked' }, [outside])).toEqual({
      ok: false,
      code: 'NO_ELEMENT',
    });
  });
  it('recadrage invalide ou plein cadre : boîte inchangée', () => {
    const full = { ...image, id: 's6', options: { crop: { x: 0, y: 0, w: 1, h: 1 } } };
    const r = checkAddHotspot({ step: 's6', target: 'clicked' }, [full]);
    expect(r.ok && r.target.kind === 'rect' && r.target.rect).toEqual({ x: 0.1, y: 0.1, w: 0.2, h: 0.05 });
  });
});

describe('add_hotspot : éléments relevés à la capture (AGENT-01 b)', () => {
  const meta = {
    ...clicked,
    targets: [
      { id: 't1', rect: { x: 0.8, y: 0.05, w: 0.1, h: 0.04 }, label: 'Exporter', role: 'button' },
      { id: 't2', rect: { x: 0.05, y: 0.3, w: 0.15, h: 0.04 }, label: 'Factures', role: 'link' },
      { id: 't3', rect: { x: 0.05, y: 0.6, w: 0.15, h: 0.04 }, label: 'Jean Martin', role: 'link' },
      {
        id: 't4',
        rect: { x: 0.5, y: 0.6, w: 0.2, h: 0.04 },
        label: 'Écrire à camille@exemple.fr',
        role: 'button',
      },
      { id: 't5', rect: { x: 0.5, y: 0.8, w: 0.2, h: 0.04 }, label: 'Tableau de bord', role: 'inconnu' },
    ],
  };
  // Flou de l'éditeur, ajouté après la capture, sur « Jean Martin »
  const step = { id: 's7', kind: 'image', element_meta: meta, blurs: [{ x: 0, y: 0.55, w: 0.3, h: 0.1 }] };

  it('l’agent voit l’élément cliqué et les éléments relevés, avec leur rôle', () => {
    expect(targetsOf(step)).toEqual([
      { id: 'clicked', label: 'Nouvelle opportunité', kind: 'clicked', where: 'top left' },
      { id: 't1', label: 'Exporter', kind: 'element', role: 'button', where: 'top right' },
      { id: 't2', label: 'Factures', kind: 'element', role: 'link', where: 'top left' },
      { id: 't5', label: 'Tableau de bord', kind: 'element', role: 'other', where: 'bottom center' },
    ]);
  });

  it('élément sous un flou ou avec une donnée personnelle : jamais nommé, même réponse qu’un élément inconnu', () => {
    const seen = JSON.stringify(targetsOf(step));
    expect(seen).not.toContain('Jean Martin');
    expect(seen).not.toContain('camille');
    const unknown = checkAddHotspot({ step: 's7', target: 't99' }, [step]);
    expect(checkAddHotspot({ step: 's7', target: 't3' }, [step])).toEqual(unknown);
    expect(checkAddHotspot({ step: 's7', target: 't4' }, [step])).toEqual(unknown);
    expect(unknown).toEqual({ ok: false, code: 'NO_ELEMENT' });
  });

  it('un élément relevé se résout en sa boîte, et la carte le nomme', () => {
    const r = checkAddHotspot({ step: 's7', target: 't1', title: 'Exporter' }, [step]);
    expect(r.ok && r.target).toEqual({
      kind: 'rect',
      rect: { x: 0.8, y: 0.05, w: 0.1, h: 0.04 },
      label: 'Exporter',
      id: 't1',
      role: 'button',
    });
  });

  it('étape recadrée : boîtes dans le cadre, élément hors cadre non proposé', () => {
    const cropped = { ...step, id: 's8', blurs: [], options: { crop: { x: 0, y: 0, w: 0.5, h: 0.5 } } };
    const ids = targetsOf(cropped).map((t) => t.id);
    expect(ids).toEqual(['clicked', 't2']);
    const r = checkAddHotspot({ step: 's8', target: 't2' }, [cropped]);
    expect(r.ok && r.target.kind === 'rect' && r.target.rect).toEqual({ x: 0.1, y: 0.6, w: 0.3, h: 0.08 });
    expect(checkAddHotspot({ step: 's8', target: 't1' }, [cropped])).toEqual({
      ok: false,
      code: 'NO_ELEMENT',
    });
  });

  it('ancienne capture sans relevé : seulement l’élément cliqué ; entrées invalides ignorées', () => {
    expect(targetsOf(image).map((t) => t.id)).toEqual(['clicked']);
    const bad = {
      id: 's9',
      kind: 'image',
      element_meta: {
        targets: [
          { id: 'clicked', rect: { x: 0, y: 0, w: 0.1, h: 0.1 }, label: 'Usurpe', role: 'button' },
          { id: 't1', rect: { x: 0.9, y: 0, w: 0.2, h: 0.1 }, label: 'Déborde', role: 'button' },
          { id: 't2', rect: { x: 0, y: 0, w: 0.1, h: 0.1 }, label: '   ', role: 'button' },
          { id: 't3', rect: { x: 0, y: 0, w: 0.1 }, label: 'Incomplet', role: 'button' },
          { id: 't4', rect: { x: 0, y: 0, w: 0.1, h: 0.1 }, label: 'Valide', role: 'tab' },
          { id: 't4', rect: { x: 0.2, y: 0, w: 0.1, h: 0.1 }, label: 'Doublon', role: 'tab' },
        ],
      },
    };
    expect(targetsOf(bad)).toEqual([
      { id: 't4', label: 'Valide', kind: 'element', role: 'tab', where: 'top left' },
    ]);
  });

  it('61 éléments au plus (cliqué + 60)', () => {
    const many = {
      id: 's10',
      kind: 'image',
      element_meta: {
        ...clicked,
        targets: Array.from({ length: 90 }, (_, i) => ({
          id: `t${i + 1}`,
          rect: { x: 0.5, y: i / 100, w: 0.1, h: 0.005 },
          label: `Élément ${i + 1}`,
          role: 'button',
        })),
      },
    };
    expect(targetsOf(many)).toHaveLength(61);
  });
});

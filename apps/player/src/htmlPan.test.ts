import { describe, expect, it } from 'vitest';
import { clampZoom, panTo, panZoom } from './htmlPan';

const vue = { w: 358, h: 448 };

describe('page HTML sur téléphone (VT-01)', () => {
  it('texte de l’élément à 12 px au moins, jamais plus grand que la page réelle', () => {
    expect(14 * panZoom({ w: 300, h: 40 }, 14, vue)).toBeGreaterThanOrEqual(12);
    expect(panZoom({ w: 40, h: 20 }, 14, vue)).toBe(1);
    expect(panZoom({ w: 100, h: 40 }, 32, vue)).toBe(1);
  });
  it('40 % de la largeur au moins quand le texte est déjà grand', () => {
    const z = panZoom({ w: 200, h: 40 }, 24, vue);
    expect(200 * z).toBeGreaterThanOrEqual(0.4 * vue.w);
    expect(z).toBeLessThan(0.8);
  });
  it('élément entier, sauf s’il deviendrait illisible', () => {
    expect(400 * panZoom({ w: 400, h: 40 }, 14, vue)).toBeLessThanOrEqual(vue.w - 32);
    expect(panZoom({ w: 1200, h: 600 }, 14, vue)).toBe(0.5);
  });
  it('taille du texte inconnue : 14 px supposés', () => {
    expect(panZoom({ w: 300, h: 40 }, undefined, vue)).toBe(panZoom({ w: 300, h: 40 }, 14, vue));
  });
  it('élément au centre ; trop grand, on montre son début', () => {
    expect(panTo(640, 100, 1, 358)).toBe(690 - 179);
    expect(panTo(640, 1000, 0.5, 358)).toBe(320 - 16);
  });
  it('zoom au doigt borné', () => {
    expect([clampZoom(3, 0.3), clampZoom(0.1, 0.3), clampZoom(0.6, 0.3)]).toEqual([1, 0.3, 0.6]);
  });
});

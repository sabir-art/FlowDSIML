import { describe, expect, it } from 'vitest';
import { maskBox, maskGroups, maskStrength } from './maskDraw';

describe('masques : force selon la taille de la zone', () => {
  const styles = [
    {},
    { intensity: 2 },
    { intensity: 24 },
    { style: 'pixels' as const },
    { style: 'pixels' as const, intensity: 2 },
  ];

  it('un bloc fait au moins la moitié du petit côté, à tous les réglages', () => {
    for (const b of styles)
      for (const [w, h] of [
        [180, 6],
        [600, 40],
        [900, 160],
        [120, 700],
      ] as const)
        expect(maskStrength(b, { w, h }, 1).block).toBeGreaterThanOrEqual(Math.min(w, h) / 2);
  });

  it('l’intensité ne fait qu’ajouter', () => {
    const box = { w: 300, h: 24 };
    expect(maskStrength({ style: 'pixels', intensity: 24 }, box, 1).block).toBe(30);
    expect(maskStrength({ intensity: 2 }, box, 1).blur).toBe(6);
    expect(maskStrength({ intensity: 24 }, box, 1).blur).toBe(24);
    expect(maskStrength({ intensity: 2 }, { w: 900, h: 160 }, 1).blur).toBe(40);
  });

  it('zone en pixels : jusqu’au dernier pixel, dans le cadre gardé', () => {
    const b = maskBox({ x: 0.1, y: 98 / 720, w: 0.2, h: 18 / 720 }, { x: 0, y: 0, w: 1280, h: 720 });
    expect([b.x, b.y]).toEqual([128, 97]);
    expect(b.x + b.w).toBeGreaterThanOrEqual(384);
    expect(b.y + b.h).toBeGreaterThanOrEqual(116);
    expect(maskBox({ x: 0, y: 0, w: 1, h: 0.5 }, { x: 250, y: 0, w: 750, h: 600 })).toEqual({
      x: 250,
      y: 0,
      w: 750,
      h: 300,
    });
  });
});

describe('groupes de zones d’une page', () => {
  const page = { w: 1000, h: 1000 };
  const z = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
  it('zones séparées : un groupe chacune ; zones qui se touchent : un seul, dans leur ordre', () => {
    expect(maskGroups([z(0, 0, 0.1, 0.1), z(0.5, 0.5, 0.1, 0.1)], page).map((g) => g.masks)).toEqual([
      [0],
      [1],
    ]);
    expect(maskGroups([z(0, 0, 0.25, 0.25), z(0.125, 0.125, 0.25, 0.25)], page)).toEqual([
      { box: { x: 0, y: 0, w: 375, h: 375 }, masks: [0, 1] },
    ]);
  });
  it('une zone qui en relie deux autres les réunit', () => {
    const [g, ...more] = maskGroups([z(0, 0, 0.1, 0.1), z(0.3, 0, 0.1, 0.1), z(0.05, 0.05, 0.3, 0.02)], page);
    expect(more).toEqual([]);
    expect(g!.masks).toEqual([0, 1, 2]);
  });
});

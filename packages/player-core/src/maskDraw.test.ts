import { describe, expect, it } from 'vitest';
import { maskBox, maskStrength } from './maskDraw';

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

import { describe, expect, it } from 'vitest';
import { centredZone, drawnZone, moveZone, pageSize, resizeZone } from './pageZones';

const size = { w: 1000, h: 4000 };

describe('zones d’une page entière', () => {
  it('taille de la page en pixels du site, même sur un écran à haute densité', () => {
    expect(pageSize({ width: 2560, height: 8000 }, { width: 1280 })).toEqual({ w: 1280, h: 4000 });
    expect(pageSize({ width: 1280, height: 4000 }, null)).toEqual({ w: 1280, h: 4000 });
  });
  it('zone ajoutée : 240 × 80 px au centre de ce qui se voit, jamais hors de la page', () => {
    expect(centredZone({ x: 0, y: 0.5, w: 1, h: 0.1 }, size)).toMatchObject({
      x: 0.38,
      y: 0.54,
      w: 0.24,
      h: 0.02,
    });
    expect(centredZone({ x: 0, y: 0.999, w: 1, h: 0.1 }, size).y).toBeCloseTo(0.98);
    expect(centredZone({ x: 0, y: 0, w: 1, h: 1 }, { w: 200, h: 60 })).toMatchObject({
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    });
  });
  it('déplacer d’un pixel, sans arrondi visible, et sans sortir', () => {
    const z = { x: 0.1, y: 0.1, w: 0.2, h: 0.1 };
    expect(moveZone(z, { x: 0.1, y: 0.1 + 1 / 4000 }).y * 4000).toBeCloseTo(401, 2);
    expect(moveZone(z, { x: 5, y: -5 })).toMatchObject({ x: 0.8, y: 0 });
  });
  it('redimensionner autour du coin fixe, 8 px au moins, dans la page', () => {
    const z = { x: 0.1, y: 0.1, w: 0.2, h: 0.1 };
    expect(resizeZone(z, { x: 0.5, y: 0.5 }, { x: 0.3, y: 0.7 }, size)).toMatchObject({
      x: 0.3,
      y: 0.5,
      w: 0.2,
      h: 0.2,
    });
    expect(resizeZone(z, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 }, size)).toMatchObject({ w: 0.008, h: 0.002 });
    expect(resizeZone(z, { x: 1, y: 1 }, { x: 1.2, y: 1.2 }, size)).toMatchObject({ x: 0.992, y: 0.998 });
    expect(drawnZone({ x: 0.1, y: 0.1, w: 0.2, h: 0.1 }, size)).toMatchObject({
      x: 0.1,
      w: 0.2,
      intensity: 12,
    });
  });
});

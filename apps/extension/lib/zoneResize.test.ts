import { describe, expect, it } from 'vitest';
import { coversTarget, dragCorner, nudgeEdge, sameRect } from './zoneResize';

const z = { x: 0.2, y: 0.2, w: 0.4, h: 0.3 };
const min = { w: 0.01, h: 0.01 };
const step = { x: 0.01, y: 0.02 };

describe('zone agrandie réduite à la main', () => {
  it('coin tiré : le coin opposé ne bouge pas', () => {
    expect(dragCorner(z, 'nw', { x: 0.3, y: 0.25 }, min)).toEqual({ x: 0.3, y: 0.25, w: 0.3, h: 0.25 });
    expect(dragCorner(z, 'se', { x: 0.5, y: 0.4 }, min)).toEqual({ x: 0.2, y: 0.2, w: 0.3, h: 0.2 });
    expect(dragCorner(z, 'ne', { x: 0.5, y: 0.3 }, min)).toEqual({ x: 0.2, y: 0.3, w: 0.3, h: 0.2 });
  });
  it('coin tiré au-delà du coin opposé ou hors de l’image : taille minimale, zone dans l’image', () => {
    expect(dragCorner(z, 'nw', { x: 0.9, y: 0.9 }, min)).toEqual({ x: 0.59, y: 0.49, w: 0.01, h: 0.01 });
    expect(dragCorner(z, 'se', { x: 4, y: -2 }, min)).toEqual({ x: 0.2, y: 0.2, w: 0.8, h: 0.01 });
  });
  it('Maj + flèche : le bord opposé avance, la zone réduit', () => {
    expect(nudgeEdge(z, 'ArrowRight', step, min)).toEqual({ x: 0.21, y: 0.2, w: 0.39, h: 0.3 });
    expect(nudgeEdge(z, 'ArrowLeft', step, min)).toEqual({ x: 0.2, y: 0.2, w: 0.39, h: 0.3 });
    expect(nudgeEdge(z, 'ArrowDown', step, min)).toEqual({ x: 0.2, y: 0.22, w: 0.4, h: 0.28 });
    expect(nudgeEdge(z, 'ArrowUp', step, min)).toEqual({ x: 0.2, y: 0.2, w: 0.4, h: 0.28 });
  });
  it('Maj + flèche : jamais sous la taille minimale', () => {
    const petit = { x: 0.2, y: 0.2, w: 0.015, h: 0.3 };
    expect(nudgeEdge(petit, 'ArrowLeft', step, min).w).toBeCloseTo(0.01, 5);
    expect(nudgeEdge({ ...petit, w: 0.005 }, 'ArrowLeft', step, min)).toEqual({ ...petit, w: 0.005 });
  });
  it('zone identique ou non, élément cliqué couvert ou non', () => {
    expect(sameRect(z, { ...z })).toBe(true);
    expect(sameRect(z, { ...z, w: 0.39 })).toBe(false);
    expect(coversTarget(z, { x: 0.5, y: 0.4, w: 0.2, h: 0.2 }, null)).toBe(true);
    expect(coversTarget(z, { x: 0.7, y: 0.4, w: 0.2, h: 0.2 }, null)).toBe(false);
    expect(coversTarget(z, null, { x: 0.3, y: 0.3 })).toBe(true);
    expect(coversTarget(z, null, { x: 0.9, y: 0.3 })).toBe(false);
    expect(coversTarget(z, null, null)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { cssWidth, fitCap, keepUnderPointer, stepLevel, wheelLevel, ZOOM_LEVELS } from './zoomMath';

describe('zoom du canevas (VIDEO-ZOOM-01 §5)', () => {
  it('7 entrées : Ajuster et 6 niveaux', () => {
    expect(ZOOM_LEVELS).toEqual([50, 75, 100, 125, 150, 200]);
  });
  it('niveau suivant et précédent depuis le pourcentage affiché', () => {
    expect(stepLevel(74, 1)).toBe(75);
    expect(stepLevel(75, 1)).toBe(100);
    expect(stepLevel(74, -1)).toBe(50);
    expect(stepLevel(200, 1)).toBe(200);
    expect(stepLevel(50, -1)).toBe(50);
  });
  it('molette : ± 10 %, entre 25 et 400 %', () => {
    expect(wheelLevel(74, -1)).toBe(84);
    expect(wheelLevel(74, 1)).toBe(64);
    expect(wheelLevel(30, 1)).toBe(25);
    expect(wheelLevel(395, -1)).toBe(400);
  });
  it('Ajuster : plafond imposé par la hauteur de la zone (contain), sans plafond fixe', () => {
    expect(fitCap(800, 34, 1.6)).toBe(Math.floor(766 * 1.6));
    expect(fitCap(2000, 34, 1.6)).toBe(Math.floor(1966 * 1.6));
    expect(fitCap(20, 34, 1.6)).toBeNull();
  });
  it('100 % = largeur de la capture divisée par la densité', () => {
    expect(cssWidth(2880, 2)).toBe(1440);
    expect(cssWidth(1440, null)).toBe(1440);
  });
  it('le point sous le pointeur reste en place', () => {
    // Cadre de 1000 px commençant à 100, pointeur à 600 (milieu) ; après : 2000 px commençant à 100
    expect(keepUnderPointer(600, { start: 100, size: 1000 }, { start: 100, size: 2000 })).toBe(500);
  });
});

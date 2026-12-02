import { describe, expect, it } from 'vitest';
import { MAX_HEIGHT, captureSize } from './captureSize';

describe('taille de capture de l’onglet (VIDEO-ZOOM-01 §4)', () => {
  it('taille réelle en pixels de l’écran, sous 1 080 px de haut', () => {
    expect(captureSize(1440, 900)).toEqual({ w: 1440, h: 900 });
    expect(captureSize(1280, 720, 1)).toEqual({ w: 1280, h: 720 });
  });
  it('au-delà de 1 080 px de haut : réduction proportionnelle (rapport gardé, pas de bande)', () => {
    const s = captureSize(1440, 900, 2)!; // écran Retina : 2 880 × 1 800
    expect(s.h).toBe(MAX_HEIGHT);
    expect(s.w).toBe(1728);
    expect(Math.abs(s.w / s.h - 1440 / 900)).toBeLessThan(0.01);
  });
  it('dimensions paires', () => {
    const s = captureSize(1001, 701)!;
    expect(s.w % 2).toBe(0);
    expect(s.h % 2).toBe(0);
  });
  it('taille illisible : null ; densité absurde : 1', () => {
    expect(captureSize(0, 900)).toBeNull();
    expect(captureSize(800, 600, Number.NaN)).toEqual({ w: 800, h: 600 });
  });
});

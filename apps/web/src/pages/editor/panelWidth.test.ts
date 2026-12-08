import { describe, expect, it } from 'vitest';
import { clampWidth, keyWidth, maxWidth, snapWidth } from './panelWidth';

describe('AGENT-01 §6.1 : largeur du panneau de l’assistant', () => {
  it('maximum : 560 px, et 560 px laissés au canevas (400 en superposition)', () => {
    // 1 440 px : la place permet 560
    expect(maxWidth(1440 - 48 - 264, false)).toBe(560);
    // 1 280 px : 1 280 − rail − étapes − 560 de canevas
    expect(maxWidth(1280 - 48 - 264, false)).toBe(408);
    // 1 024 px, superposé : 400 px de canevas restent visibles, 560 au plus
    expect(maxWidth(1024 - 48, true)).toBe(560);
    expect(maxWidth(800 - 48, true)).toBe(352);
    // Jamais sous le minimum
    expect(maxWidth(700, false)).toBe(320);
  });
  it('bornes et aimant', () => {
    expect(clampWidth(600, 560)).toBe(560);
    expect(clampWidth(200, 560)).toBe(320);
    expect(clampWidth(401.6, 408)).toBe(402);
    expect(snapWidth(366)).toBe(360);
    expect(snapWidth(352)).toBe(360);
    expect(snapWidth(369)).toBe(369);
  });
  it('clavier : ← élargit, → rétrécit, Maj 64 px, Début, Fin, Entrée', () => {
    expect(keyWidth('ArrowLeft', false, 360, 560)).toBe(376);
    expect(keyWidth('ArrowRight', false, 360, 560)).toBe(344);
    expect(keyWidth('ArrowLeft', true, 360, 560)).toBe(424);
    expect(keyWidth('ArrowLeft', true, 540, 560)).toBe(560);
    expect(keyWidth('ArrowRight', true, 340, 560)).toBe(320);
    expect(keyWidth('Home', false, 480, 560)).toBe(320);
    expect(keyWidth('End', false, 360, 408)).toBe(408);
    expect(keyWidth('Enter', false, 480, 560)).toBe(360);
    expect(keyWidth('a', false, 360, 560)).toBeNull();
  });
});

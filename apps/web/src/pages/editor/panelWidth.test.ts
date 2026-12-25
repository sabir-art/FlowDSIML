import { describe, expect, it } from 'vitest';
import { canWiden, clampWidth, foldBelow, keyWidth, maxWidth, snapWidth } from './panelWidth';

describe('AGENT-01 §6.1 : largeur du panneau de l’assistant', () => {
  it('maximum : 560 px, et 560 px laissés au canevas, jamais sous 360', () => {
    // 1 440 px : la place permet 560
    expect(maxWidth(1440 - 48 - 264)).toBe(560);
    // 1 280 px : 1 280 − rail − étapes − 560 de canevas
    expect(maxWidth(1280 - 48 - 264)).toBe(408);
    // 1 024 px, colonne des étapes ouverte ou repliée : moins de 360, donc 360
    expect(maxWidth(1024 - 48 - 264)).toBe(360);
    expect(maxWidth(1024 - 48 - 48)).toBe(368);
    // Jamais sous la largeur par défaut
    expect(maxWidth(700)).toBe(360);
    expect(canWiden(360)).toBe(false);
    expect(canWiden(408)).toBe(true);
  });
  it('ED-02 : la colonne des étapes se replie quand il ne reste plus 560 px au canevas', () => {
    expect(foldBelow(264, false)).toBe(1192);
    expect(foldBelow(264, true)).toBe(1232);
    // Colonne élargie à la main : elle se replie plus tôt
    expect(foldBelow(360, true)).toBe(1328);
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

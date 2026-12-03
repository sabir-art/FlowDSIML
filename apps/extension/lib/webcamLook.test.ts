import { describe, expect, it } from 'vitest';
import { asCamLook } from './webcamLook';
import { radioMove } from './webcamMenu';

describe('réglages de la bulle webcam (VIDEO-ZOOM-01 §1b)', () => {
  it('par défaut : en bas à droite, Moyenne', () => {
    expect(asCamLook(undefined)).toEqual({ pos: 'br', size: 'm' });
    expect(asCamLook({ pos: 'milieu', size: 'xl' })).toEqual({ pos: 'br', size: 'm' });
  });
  it('choix gardé', () => {
    expect(asCamLook({ pos: 'tl', size: 's' })).toEqual({ pos: 'tl', size: 's' });
  });
});

describe('groupes radio du menu au clavier', () => {
  it('grille de 2 × 2 : flèches dans les quatre sens, en boucle', () => {
    expect(radioMove(0, 'ArrowRight', 4, 2)).toBe(1);
    expect(radioMove(0, 'ArrowDown', 4, 2)).toBe(2);
    expect(radioMove(3, 'ArrowUp', 4, 2)).toBe(1);
    expect(radioMove(0, 'ArrowLeft', 4, 2)).toBe(3);
  });
  it('ligne de trois tailles ; Début et Fin ; autre touche ignorée', () => {
    expect(radioMove(2, 'ArrowRight', 3, 3)).toBe(0);
    expect(radioMove(1, 'Home', 3, 3)).toBe(0);
    expect(radioMove(0, 'End', 3, 3)).toBe(2);
    expect(radioMove(0, 'a', 3, 3)).toBeNull();
  });
});

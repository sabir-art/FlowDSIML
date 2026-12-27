import { describe, expect, it } from 'vitest';
import { NEUTRAL_RECT, anchorOptions, captureAnchorWhy } from './anchor';

const viewport = { width: 1000, height: 800 };
const element = { left: 100, top: 100, width: 120, height: 40 };
const click = { x: 150, y: 120 };

describe('« Bulle à placer » (0.4.30) : marqueur et cadre gardé', () => {
  it('marqueur accordé avec l’app : anchor et anchorWhy, rien quand la bulle est placée', () => {
    expect(anchorOptions('covered')).toEqual({ anchor: 'missing', anchorWhy: 'covered' });
    expect(anchorOptions(null)).toEqual({});
    expect(anchorOptions(undefined)).toEqual({});
    expect(NEUTRAL_RECT).toEqual({ x: 0.5, y: 0.5, w: 0.02, h: 0.02 });
  });

  it('sans cadre, sans raison relevée au clic : la bulle garde sa position', () => {
    expect(captureAnchorWhy({ click, element, viewport, crop: null })).toBeNull();
  });

  it('la raison relevée au clic l’emporte, cadre ou non', () => {
    expect(captureAnchorWhy({ anchorWhy: 'hidden', click, element, viewport, crop: null })).toBe('hidden');
    expect(
      captureAnchorWhy({ anchorWhy: 'covered', click, element, viewport, crop: { x: 0, y: 0, w: 1, h: 1 } }),
    ).toBe('covered');
  });

  it('cible hors du cadre gardé : hors de la partie copiée ; dans le cadre : position gardée', () => {
    // Cadre : moitié droite de la fenêtre ; l'élément est à gauche
    expect(captureAnchorWhy({ click, element, viewport, crop: { x: 0.5, y: 0, w: 0.5, h: 1 } })).toBe(
      'offscreen',
    );
    expect(captureAnchorWhy({ click, element, viewport, crop: { x: 0, y: 0, w: 0.5, h: 0.5 } })).toBeNull();
  });
});

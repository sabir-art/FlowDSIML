import { describe, expect, it } from 'vitest';
import { webcamBubble } from './webcam';

describe('bulle webcam (VIDEO-ZOOM-01 §1)', () => {
  it('exemple de la spec : 1 920 × 1 080, Moyenne, en bas à droite', () => {
    const b = webcamBubble(1920, 1080);
    expect(b.d).toBeCloseTo(237.6, 1);
    expect(b.left).toBeCloseTo(1920 - 32.4 - 237.6, 1);
    expect(b.top).toBeCloseTo(1080 - 32.4 - 237.6, 1);
  });
  it('affichée à 1 280 × 720 : environ 158 px', () => {
    expect(Math.round(webcamBubble(1280, 720).d)).toBe(158);
  });
  it('trois tailles : 16, 22 et 30 % du petit côté', () => {
    expect(webcamBubble(1000, 800, 's').d).toBeCloseTo(128);
    expect(webcamBubble(1000, 800, 'm').d).toBeCloseTo(176);
    expect(webcamBubble(1000, 800, 'l').d).toBeCloseTo(240);
  });
  it('quatre coins, marge de 3 % (16 px au moins)', () => {
    expect(webcamBubble(1000, 800, 'm', 'tl')).toMatchObject({ left: 24, top: 24 });
    expect(webcamBubble(1000, 800, 'm', 'tr')).toMatchObject({ left: 1000 - 24 - 176, top: 24 });
    expect(webcamBubble(1000, 800, 'm', 'bl')).toMatchObject({ left: 24, top: 800 - 24 - 176 });
    expect(webcamBubble(400, 225, 'm', 'tl')).toMatchObject({ left: 16, top: 16 });
  });
  it('plancher de 56 px à l’écran (petite vidéo, lecteur mobile)', () => {
    expect(webcamBubble(358, 201, 's').d).toBe(56);
  });
});

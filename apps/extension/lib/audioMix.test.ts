import { describe, expect, it } from 'vitest';
import { SOUND_THRESHOLD, hasSignal } from './audioMix';

describe('son de l’onglet (VIDEO-ZOOM-01 §2)', () => {
  it('silence : pas de son', () => {
    expect(hasSignal(new Float32Array(1024))).toBe(false);
    expect(hasSignal([0.001, -0.004, 0.009])).toBe(false);
  });
  it('un échantillon au-dessus du seuil, positif ou négatif : du son', () => {
    expect(hasSignal([0, -0.3, 0])).toBe(true);
    expect(hasSignal([0, SOUND_THRESHOLD * 2])).toBe(true);
  });
  it('seuil réglable', () => {
    expect(hasSignal([0.05], 0.1)).toBe(false);
  });
});

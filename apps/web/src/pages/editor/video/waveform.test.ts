import { describe, expect, it } from 'vitest';
import { barCount, isSilent, peaks, resample } from './waveform';

describe('forme d’onde de la frise (VIDEO-ZOOM-01 §3)', () => {
  it('barres de 2 px séparées de 1 px', () => {
    expect(barCount(0)).toBe(0);
    expect(barCount(2)).toBe(1);
    expect(barCount(5)).toBe(2);
    // 12 s sur 600 px : 200 barres, bien plus que les 50 demandées
    expect(barCount(600)).toBe(200);
  });

  it('crêtes ramenées entre 0 et 1, en valeur absolue', () => {
    expect(peaks([0, -0.5, 0.25, 0.1], 2)).toEqual([1, 0.5]);
    expect(peaks([0, 0, 0], 3)).toEqual([0, 0, 0]);
    expect(peaks([], 4)).toEqual([]);
    expect(peaks([0.2, 0.4], 0)).toEqual([]);
  });

  it('plus de tranches que d’échantillons : chaque tranche lit au moins un échantillon', () => {
    const p = peaks([0.5, 1], 4);
    expect(p).toHaveLength(4);
    expect(Math.max(...p)).toBe(1);
  });

  it('regroupe les crêtes au nombre de barres affichées (maximum du groupe)', () => {
    expect(resample([0.1, 0.9, 0.3, 0.2], 2)).toEqual([0.9, 0.3]);
    expect(resample([0.5], 3)).toEqual([0.5, 0.5, 0.5]);
    expect(resample([], 3)).toEqual([]);
  });

  it('son muet', () => {
    expect(isSilent([0, 0, 0])).toBe(true);
    expect(isSilent([0, 0.4, 0])).toBe(false);
  });
});

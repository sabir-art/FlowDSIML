import { describe, expect, it } from 'vitest';
import { flatWave, peaksOf, waveOf, WAVE_BARS, WAVE_MAX, WAVE_MIN } from './waveform';

// Son fictif : un bip qui monte puis retombe, 1 s à 8 kHz
function beep(rate = 8000): Float32Array {
  const out = new Float32Array(rate);
  for (let i = 0; i < rate; i++) out[i] = Math.sin((i / rate) * Math.PI) * Math.sin(i * 0.3);
  return out;
}

describe('r097 : onde des voix', () => {
  it('onde réelle : 32 barres, la plus forte au maximum, hauteurs variées', () => {
    const w = peaksOf(beep());
    expect(w).toHaveLength(WAVE_BARS);
    expect(Math.max(...w)).toBe(WAVE_MAX);
    expect(Math.min(...w)).toBeGreaterThanOrEqual(WAVE_MIN);
    // Le bip est fort au milieu, faible aux bords
    expect(w[16]).toBeGreaterThan(w[0] ?? 0);
    expect(new Set(w).size).toBeGreaterThan(5);
  });

  it('silence ou signal trop court : barres basses et égales, jamais une barre pleine', () => {
    expect(peaksOf(new Float32Array(8000))).toEqual(flatWave());
    expect(peaksOf(new Float32Array(10))).toEqual(flatWave());
    expect(flatWave().every((h) => h === WAVE_MIN)).toBe(true);
  });

  it('onde d’attente : 32 barres variées, stables pour une même piste', () => {
    const a = waveOf('voix-1');
    expect(a).toHaveLength(WAVE_BARS);
    expect(waveOf('voix-1')).toEqual(a);
    expect(waveOf('voix-2')).not.toEqual(a);
    expect(new Set(a).size).toBeGreaterThan(5);
    expect(a.every((h) => h >= WAVE_MIN && h <= WAVE_MAX)).toBe(true);
  });
});

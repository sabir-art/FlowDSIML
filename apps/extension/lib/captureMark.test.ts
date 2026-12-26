import { describe, expect, it } from 'vitest';
import { captureMark } from './captureMark';

describe('captureMark', () => {
  it('donne la version et le nombre de masques, rien d’autre', () => {
    expect(captureMark('0.4.15', 3)).toEqual({ ext: '0.4.15', masks: 3 });
    expect(Object.keys(captureMark('0.4.15', 3) ?? {})).toEqual(['ext', 'masks']);
  });
  it('sans masque : 0', () => {
    expect(captureMark('1.0', 0)).toEqual({ ext: '1.0', masks: 0 });
  });
  it('nombre de masques ramené à un entier positif', () => {
    expect(captureMark('0.4.15', 2.9)?.masks).toBe(2);
    expect(captureMark('0.4.15', -1)?.masks).toBe(0);
    expect(captureMark('0.4.15', Number.NaN)?.masks).toBe(0);
  });
  it('version hors forme : pas de repère', () => {
    expect(captureMark('', 1)).toBeNull();
    expect(captureMark('0.4.15-beta', 1)).toBeNull();
    expect(captureMark('1', 1)).toBeNull();
    expect(captureMark('0.4.15.1', 1)).toBeNull();
  });
});

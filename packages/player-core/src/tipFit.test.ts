import { describe, expect, it } from 'vitest';
import { fitTip } from './tipFit';
import { tipClass } from './index';

const at = (x: number, y: number) => ({ x: x - 0.02, y: y - 0.02, w: 0.04, h: 0.04 });
const GRAND = { w: 1200, h: 750 };
const TIP = { w: 300, h: 130 };

describe('bulle entière dans son cadre', () => {
  it('placement demandé gardé tant que la bulle tient', () => {
    for (const p of ['auto', 'top', 'bottom', 'left', 'right'])
      expect(fitTip(at(0.5, 0.5), p, GRAND, TIP), p).toBe(tipClass(at(0.5, 0.5), p));
    expect(fitTip(at(0.05, 0.3), 'auto', GRAND, TIP)).toBe('p-tip p-tip-bottom p-tip-shift-r');
  });

  it('sinon : côté opposé, décalage, puis à côté de l’élément', () => {
    expect(fitTip(at(0.5, 0.95), 'bottom', GRAND, TIP)).toBe('p-tip p-tip-top');
    expect(fitTip(at(0.05, 0.5), 'left', GRAND, TIP)).toBe('p-tip p-tip-right');
    // Bulle large : au centre de 30 %, elle sortirait à gauche
    expect(fitTip(at(0.3, 0.2), 'auto', { w: 332, h: 400 }, { w: 232, h: 130 })).toBe(
      'p-tip p-tip-bottom p-tip-shift-r',
    );
    expect(fitTip(at(0.2, 0.5), 'auto', { w: 600, h: 180 }, TIP)).toBe('p-tip p-tip-right');
  });

  it('aucune place : bandeau, à l’opposé de l’élément', () => {
    const petit = { w: 332, h: 226 };
    const bulle = { w: 232, h: 150 };
    expect(fitTip(at(0.46, 0.47), 'auto', petit, bulle)).toBe('p-tip p-tip-dock');
    expect(fitTip(at(0.46, 0.6), 'auto', petit, bulle)).toBe('p-tip p-tip-dock p-tip-dock--top');
  });

  it('cadre ou bulle pas encore mesurés : rien ne change', () => {
    expect(fitTip(at(0.5, 0.5), 'auto', { w: 0, h: 0 }, TIP)).toBe(tipClass(at(0.5, 0.5), 'auto'));
  });
});

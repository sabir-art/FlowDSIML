import { describe, expect, it } from 'vitest';
import { zoomBox } from './index';
import { tallView, toTall, viewCenter } from './tallView';

const at = (x: number, y: number) => ({ x: x - 0.02, y: y - 0.02, w: 0.04, h: 0.04 });
/** Centre de l'élément et bords de l'image, dans la scène. */
function vue(x: number, y: number, k: number) {
  const v = tallView(at(x, y), k);
  const dans = (b: ReturnType<typeof at>) => toTall(zoomBox(b, v, v.scale), k);
  const c = dans(at(x, y));
  const image = dans({ x: 0, y: 0, w: 1, h: 1 });
  return { scale: v.scale, cx: c.x + c.w / 2, cy: c.y + c.h / 2, image };
}

describe('scène plus haute que la capture', () => {
  it('élément au centre, image agrandie deux fois', () => {
    const v = vue(0.46, 0.47, 0.55);
    expect(v.scale).toBe(2);
    expect(v.cx).toBeCloseTo(0.5);
    expect(v.cy).toBeCloseTo(0.5);
  });

  it('l’image couvre toujours la scène, l’élément reste visible, même dans un coin', () => {
    for (const k of [1, 0.8, 0.5, 0.4])
      for (const [x, y] of [
        [0.02, 0.02],
        [0.98, 0.98],
        [0.02, 0.98],
        [0.5, 0.05],
        [0.3, 0.7],
      ] as const) {
        const { image, cx, cy } = vue(x, y, k);
        expect(image.x).toBeLessThanOrEqual(1e-9);
        expect(image.y).toBeLessThanOrEqual(1e-9);
        expect(image.x + image.w).toBeGreaterThanOrEqual(1 - 1e-9);
        expect(image.y + image.h).toBeGreaterThanOrEqual(1 - 1e-9);
        for (const c of [cx, cy]) expect(c > 0 && c < 1).toBe(true);
      }
  });

  it('scène très haute : agrandie juste assez pour la remplir', () => {
    expect(vue(0.5, 0.5, 0.4).scale).toBe(2.5);
  });

  it('zoom de l’auteur : même agrandissement, même cadrage si la scène ne grandit pas, contexte autour sinon', () => {
    const o = { x: 0.3, y: 0.8 };
    const pareil = tallView(viewCenter(o, 1.6), 1, 1.6);
    expect(pareil.scale).toBe(1.6);
    expect(pareil.x).toBeCloseTo(0.3);
    expect(pareil.y).toBeCloseTo(0.8);
    // Scène à la hauteur de l'image agrandie : elle la montre du haut en bas
    const haute = tallView(viewCenter(o, 1.6), 1 / 1.6, 1.6);
    expect(haute.x).toBeCloseTo(0.3);
    expect(haute.y).toBeCloseTo(0);
  });

  it('pas encore mesurée, ou image plus haute que la scène : comme une scène ordinaire', () => {
    expect(tallView(at(0.5, 0.5), 0)).toEqual({ x: 0.5, y: 0.5, scale: 2 });
    expect(tallView(at(0.5, 0.5), 1.4)).toEqual({ x: 0.5, y: 0.5, scale: 2 });
  });
});

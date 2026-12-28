import { describe, expect, it } from 'vitest';
import { cover, movedOf, zonesOf } from './scanWatch';

const r = (left: number, top: number, width = 100, height = 20) => ({ left, top, width, height });

describe('zones suivies jusqu’à l’image', () => {
  it('page immobile : la zone d’origine, une par ligne de texte', () => {
    const lignes = [r(10, 10), r(10, 30, 40)];
    expect(zonesOf([lignes, lignes, lignes])).toEqual(lignes);
  });
  it('page qui défile : la zone couvre toutes les places', () => {
    expect(zonesOf([[r(10, 100)], [r(10, 80)], [r(10, 40)]])).toEqual([r(10, 40, 100, 80)]);
    expect(cover([r(0, 0), r(50, 50)])).toEqual(r(0, 0, 150, 70));
  });
  it('donnée retirée puis remise, ou retour à la ligne changé', () => {
    expect(zonesOf([[r(10, 100)], [], [r(10, 120)]])).toEqual([r(10, 100, 100, 40)]);
    expect(zonesOf([[r(10, 100)], [r(10, 100, 60), r(10, 120, 40)]])).toEqual([r(10, 100, 100, 40)]);
    expect(zonesOf([[], []])).toEqual([]);
  });
  it('donnée déplacée : la zone est dite agrandie', () => {
    expect(movedOf([[r(10, 100)], [r(10, 80)], [r(10, 40)]])).toEqual([true]);
    expect(
      movedOf([
        [r(10, 10), r(10, 30)],
        [r(10, 10), r(10, 30)],
      ]),
    ).toEqual([false, false]);
    expect(
      movedOf([
        [r(10, 10), r(10, 30)],
        [r(10, 10), r(10, 60)],
      ]),
    ).toEqual([false, true]);
    expect(movedOf([[r(10, 100)], [r(10, 100, 60), r(10, 120, 40)]])).toEqual([true]);
    expect(movedOf([[r(10, 100)], [], [r(10, 101)]])).toEqual([false]);
    expect(movedOf([[], []])).toEqual([]);
  });
});

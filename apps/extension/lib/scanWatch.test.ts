import { describe, expect, it } from 'vitest';
import { cover, grownBy, lastOf, zonesOf } from './scanWatch';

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
  it('zone agrandie : la dernière place de la donnée est gardée à part', () => {
    const seen = [[r(10, 100)], [r(10, 80)], [r(10, 40)]];
    expect(lastOf(seen)).toEqual([r(10, 40)]);
    expect(grownBy(zonesOf(seen)[0]!, lastOf(seen)[0]!)).toBe(true);
    const fixe = [[r(10, 10)], [r(10, 10)]];
    expect(grownBy(zonesOf(fixe)[0]!, lastOf(fixe)[0]!)).toBe(false);
    expect(lastOf([[r(10, 100)], [r(10, 100, 60), r(10, 120, 40)]])).toEqual([r(10, 100, 60, 40)]);
    expect(lastOf([[r(10, 100)], []])).toEqual([r(10, 100)]);
  });
});

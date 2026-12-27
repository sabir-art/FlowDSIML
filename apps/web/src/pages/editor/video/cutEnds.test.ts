import { describe, expect, it } from 'vitest';
import { cutTails } from './cutEnds';

describe('prolongation des coupes', () => {
  it('de la fin demandée à la fin réelle ; rien sous un dixième de seconde', () => {
    expect(cutTails([{ from: 1000, to: 2000, end: 3400 }])).toEqual([{ from: 2000, to: 3400, start: 1000 }]);
    expect(cutTails([{ from: 1000, to: 2000, end: 2050 }])).toEqual([]);
  });
  it('sans repasser sur une autre coupe, ni deux fois au même endroit', () => {
    expect(
      cutTails([
        { from: 1000, to: 2000, end: 5000 },
        { from: 1900, to: 3000, end: 5000 },
      ]),
    ).toEqual([{ from: 3000, to: 5000, start: 1000 }]);
    expect(
      cutTails([
        { from: 1000, to: 2000, end: 5000 },
        { from: 3000, to: 5000, end: 5000 },
      ]),
    ).toEqual([{ from: 2000, to: 5000, start: 1000 }]);
  });
});

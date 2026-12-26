import { describe, expect, it } from 'vitest';
import { COLUMN_MIN, columnGroups } from './piiColumns';

const items = (n: number, column?: string, from = 0) =>
  Array.from({ length: n }, (_, i) => ({ key: `1:p${from + i}`, ...(column ? { column } : {}) }));

describe('columnGroups : une seule ligne pour les valeurs d’une même colonne de tableau', () => {
  it('au-delà de 20 valeurs d’une même colonne, elles sont regroupées', () => {
    const g = columnGroups(items(COLUMN_MIN, 'Name'));
    expect([...g.keys()]).toEqual(['Name']);
    expect(g.get('Name')).toHaveLength(21);
  });
  it('20 valeurs ou moins restent des lignes séparées', () => {
    expect(columnGroups(items(20, 'Name')).size).toBe(0);
  });
  it('les valeurs sans colonne ne sont jamais regroupées', () => {
    expect(columnGroups(items(200)).size).toBe(0);
  });
  it('la même colonne sur plusieurs pages compte ensemble ; chaque colonne a sa ligne', () => {
    const g = columnGroups([
      ...items(15, 'Name'),
      ...items(15, 'Name', 100).map((x) => ({ ...x, key: x.key.replace('1:', '2:') })),
      ...items(30, 'E-mail', 200),
      ...items(5, 'Ville', 300),
    ]);
    expect([...g.keys()]).toEqual(['Name', 'E-mail']);
    expect(g.get('Name')).toHaveLength(30);
    expect(g.get('E-mail')).toHaveLength(30);
  });
  it('l’en-tête est comparé sans tenir compte de la casse ni des espaces', () => {
    const g = columnGroups([...items(11, 'Nom '), ...items(11, 'nom', 50)]);
    expect(g.size).toBe(1);
    expect([...g.values()][0]).toHaveLength(22);
  });
});

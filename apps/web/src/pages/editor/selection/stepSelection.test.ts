import { describe, expect, it } from 'vitest';
import { between, dropBlock, nextAfter, shiftBlock } from './stepSelection';

const ids = [...'abcdef'];
const of = (s: string) => new Set(s);
const str = (l: string[]) => l.join('');

describe('SEL-M : sélection', () => {
  it('plage dans les deux sens ; étape inconnue : rien', () => {
    expect(str(between(ids, 'b', 'd'))).toBe('bcd');
    expect(str(between(ids, 'd', 'b'))).toBe('bcd');
    expect(between(ids, 'x', 'b')).toEqual([]);
  });
  it('focus après une suppression : la suivante, sinon la précédente, sinon rien', () => {
    expect(nextAfter(ids, of('bd'))).toBe('e');
    expect(nextAfter(ids, of('bf'))).toBe('e');
    expect(nextAfter(ids, of('ef'))).toBe('d');
    expect(nextAfter(ids, of('abcdef'))).toBeNull();
  });
});

describe('SEL-M : déplacer un bloc', () => {
  it('étapes voisines : un rang, et rien au bord', () => {
    expect(str(shiftBlock(ids, of('bc'), 'b', 1))).toBe('adbcef');
    expect(str(shiftBlock(ids, of('bc'), 'c', -1))).toBe('bcadef');
    expect(str(shiftBlock(ids, of('ab'), 'a', -1))).toBe('abcdef');
    expect(str(shiftBlock(ids, of('ef'), 'f', 1))).toBe('abcdef');
  });
  it('étapes non voisines : regroupées autour de celle qui a le focus, dans leur ordre', () => {
    expect(str(shiftBlock(ids, of('bdf'), 'd', 1))).toBe('acbdfe');
    expect(str(shiftBlock(ids, of('bdf'), 'f', -1))).toBe('acebdf');
    expect(str(shiftBlock(ids, of('bdf'), 'b', 1))).toBe('abdfce');
  });
  it('dépôt : après la cible en descendant, avant en montant ; sur une étape cochée : rien', () => {
    expect(str(dropBlock(ids, of('ac'), 'a', 'e'))).toBe('bdeacf');
    expect(str(dropBlock(ids, of('df'), 'f', 'b'))).toBe('adfbce');
    expect(str(dropBlock(ids, of('ac'), 'a', 'c'))).toBe('abcdef');
  });
});

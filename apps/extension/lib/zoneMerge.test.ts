import { describe, expect, it } from 'vitest';
import type { Detection } from './scan';
import { mergeTouching } from './zoneMerge';

const d = (
  left: number,
  top: number,
  width = 100,
  height = 20,
  more: Partial<Detection> = {},
): Detection => ({
  type: 'email',
  rect: { left, top, width, height },
  excerpt: 'c•••@exemple.example',
  ...more,
});
const covers = (big: Detection, small: Detection) =>
  big.rect.left <= small.rect.left &&
  big.rect.top <= small.rect.top &&
  big.rect.left + big.rect.width >= small.rect.left + small.rect.width &&
  big.rect.top + big.rect.height >= small.rect.top + small.rect.height;

describe('zones qui se touchent, réunies', () => {
  it('zones éloignées ou de nature différente : inchangées', () => {
    const list = [d(0, 0), d(0, 60), d(0, 21, 100, 20, { type: 'phone' })];
    expect(mergeTouching(list)).toEqual(list);
  });
  it('deux lignes qui se touchent : une seule zone, qui couvre les deux', () => {
    const [a, b] = [d(10, 10), d(10, 30, 40)];
    const out = mergeTouching([a, b]);
    expect(out).toHaveLength(1);
    expect(out[0]!.rect).toEqual({ left: 10, top: 10, width: 100, height: 40 });
    expect(covers(out[0]!, a) && covers(out[0]!, b)).toBe(true);
  });
  it('en chaîne : la réunion touche une troisième zone', () => {
    const list = [d(0, 0), d(0, 40), d(0, 20)];
    const out = mergeTouching(list);
    expect(out).toHaveLength(1);
    expect(list.every((z) => covers(out[0]!, z))).toBe(true);
  });
  it('extraits différents gardés, zone agrandie et place juste transmises', () => {
    const a = d(0, 0, 100, 60, { grown: true, tight: { left: 0, top: 40, width: 100, height: 20 } });
    const b = d(0, 61, 100, 20, { excerpt: 'i•••@exemple.example' });
    const [m] = mergeTouching([a, b]);
    expect(m!.excerpt).toBe('c•••@exemple.example · i•••@exemple.example');
    expect(m!.grown).toBe(true);
    expect(m!.tight).toEqual({ left: 0, top: 40, width: 100, height: 41 });
    expect(mergeTouching([d(0, 0), d(0, 20)])[0]!.grown).toBeUndefined();
  });
});

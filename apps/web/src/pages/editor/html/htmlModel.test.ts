import { describe, expect, it } from 'vitest';
import { scrollOf } from './htmlModel';

describe('scrollOf : défilement de la page à la capture', () => {
  it.each([
    [{ scroll: { x: 0, y: 900 } }, { x: 0, y: 900 }],
    [{ scroll: { x: 12.6, y: -4 } }, { x: 13, y: 0 }],
    [{ scroll: { x: 0, y: 1e300 } }, { x: 0, y: 1_000_000 }],
    [{ scroll: { x: 0, y: 0 } }, null],
    [{ scroll: { x: 'a', y: null } }, null],
    [{ scroll: '900' }, null],
    [{ title: 'Page' }, null],
    [null, null],
  ])('%j → %j', (meta, at) => expect(scrollOf(meta as never)).toEqual(at));
});

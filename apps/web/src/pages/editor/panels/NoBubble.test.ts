import { describe, expect, it } from 'vitest';
import { bubblePlace } from './NoBubble';

type Args = Parameters<typeof bubblePlace>[0];
const at = (element_meta: unknown, original: unknown = null) =>
  bubblePlace({ element_meta, original } as unknown as Args);

describe('ED-03 : place d’une bulle ajoutée', () => {
  const vue = { viewport: { w: 1000, h: 500 } };
  it('sur le clic de la capture', () => {
    expect(at({ click: { x: 250, y: 100 }, ...vue })).toEqual({ x: 0.25, y: 0.2 });
  });
  it('au centre quand le clic est inconnu ou hors de la fenêtre', () => {
    const centre = { x: 0.5, y: 0.5 };
    expect(at(null)).toEqual(centre);
    expect(at({ click: null, ...vue })).toEqual(centre);
    expect(at({ click: { x: 250, y: 100 } })).toEqual(centre);
    expect(at({ click: { x: 1200, y: 100 }, ...vue })).toEqual(centre);
  });
  it('suit un changement de format', () => {
    const layout = { ox: 0, oy: 250, dw: 1000, dh: 500, tw: 1000, th: 1000 };
    expect(at({ click: { x: 250, y: 100 }, ...vue }, { layout })).toEqual({ x: 0.25, y: 0.35 });
  });
});

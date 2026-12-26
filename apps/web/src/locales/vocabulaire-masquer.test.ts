import { describe, expect, it } from 'vitest';
import fr from './fr.json';

/**
 * Vocabulaire du masquage (docs/ux/microcopy.md) : le geste général est « masquer ». « Flou » reste le nom d'un effet, le
 * fond flouté d'une pop-up, et le geste de l'éditeur HTML, où « masquer » retire l'élément.
 */
const ALLOWED = [
  /^editor\.advanced\.popup\.bgBlur$/,
  /^editor\.blur\.(blur|help_blur|tintHelp)$/,
  /^editor\.html\.(fixedBandMasked|fixedPageMasked|blur|unblur|modBlur|undo_blur)$/,
  /^editor\.blurTool\.(htmlHelp|htmlBar|unblur|blur|blurred)$/,
];
type Tree = { [k: string]: string | Tree };
const texts = (o: Tree, at = ''): Array<[string, string]> =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [[`${at}${k}`, v] as [string, string]] : texts(v, `${at}${k}.`),
  );

describe('vocabulaire du masquage', () => {
  it('« flou » et « flouter » : seulement l’effet, la pop-up et l’éditeur HTML', () => {
    const wrong = texts(fr as unknown as Tree).filter(
      ([k, v]) => /flou/i.test(v) && !ALLOWED.some((r) => r.test(k)),
    );
    expect(wrong).toEqual([]);
  });
});

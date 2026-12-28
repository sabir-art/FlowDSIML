// @vitest-environment jsdom
import { bakeHtmlOps, type HtmlOp } from '@flowdsiml/core';
import { describe, expect, it } from 'vitest';
import { markMissing } from './missingImage';

/**
 * 0.4.34 : le passage de publication (bakeHtmlOps, le vrai, celui de l'app) ne réintroduit rien sur une image non
 * copiée : ni adresse, ni `<source>`. La page part de ce que la capture produit pour une image refusée dont
 * l'adresse figurait partout (src, srcset, sizes, data-*, style, <source>).
 */
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const ADDRESS = /https?:|\/\/|trop-lourde|\.png|\.webp|srcset|sizes=|<source|url\((?!\))/i;

function captured(): string {
  document.documentElement.innerHTML =
    '<head><meta charset="utf-8"><title>Catalogue</title></head><body><h1 id="t">Catalogue</h1>' +
    '<div id="bloc"><picture><source srcset="/trop-lourde.png?source 2x">' +
    '<img id="r" src="/trop-lourde.png?partout" srcset="/trop-lourde.png?partout 2x" sizes="40px" ' +
    'data-src="/trop-lourde.png?partout" data-original="https://cdn.example/trop-lourde.webp" data-role="logo" ' +
    'style="width:40px;height:40px" alt="Logo" width="40" height="40"></picture></div></body>';
  // Ce que fait la capture pour une image non copiée : médias multiples retirés, image marquée
  for (const s of [...document.querySelectorAll('picture source')]) s.remove();
  markMissing(document.getElementById('r')!);
  return `<!doctype html>${document.documentElement.outerHTML}`;
}
const redraw = async () => null;
const image = (html: string) => /<img[^>]*id="r"[^>]*>/.exec(html)?.[0] ?? '';

describe('image non copiée, après le passage de publication', () => {
  const cases: Array<[string, HtmlOp[]]> = [
    ['sans opération', []],
    ['un texte modifié ailleurs', [{ op: 'text', sel: '#t', value: 'Produits' } as HtmlOp]],
    ['l’image floutée', [{ op: 'blur', sel: '#r' } as HtmlOp]],
    ['son bloc flouté', [{ op: 'blur', sel: '#bloc' } as HtmlOp]],
    ['l’image masquée', [{ op: 'mask', sel: '#r' } as HtmlOp]],
    ['son bloc caché', [{ op: 'hide', sel: '#bloc' } as HtmlOp]],
  ];
  for (const [name, ops] of cases)
    it(`${name} : ni adresse ni <source>`, async () => {
      const copy = captured();
      expect(ADDRESS.test(copy.replaceAll(PIXEL, ''))).toBe(false);
      const published = await bakeHtmlOps(copy, ops, redraw, ['#t']);
      expect(published.replaceAll(PIXEL, '')).not.toMatch(ADDRESS);
      // L'image, si elle est encore là, ne porte que le pixel neutre
      const tag = image(published);
      if (tag) expect(tag.split('src="')[1]?.startsWith(PIXEL)).toBe(true);
    });
});

// @vitest-environment jsdom
/** Zones défilées de la copie fixe : sélecteurs que la page vivante saura retrouver (L21, liveScroll.ts). */
import { describe, expect, it } from 'vitest';
import { scrollZonesOf } from './liveScroll';

const html = (body: string) => `<!doctype html><html><body>${body}</body></html>`;

describe('scrollZonesOf', () => {
  it('sans zone défilée : rien ; valeur hors format : ignorée', () => {
    expect(scrollZonesOf(html('<div>a</div>'))).toEqual([]);
    expect(scrollZonesOf(html('<div data-fd-scroll="-1,0"></div><div data-fd-scroll="x"></div>'))).toEqual(
      [],
    );
  });

  it('identifiant, puis classes, puis chemin ; chaque sélecteur désigne la zone', () => {
    const src = html(
      '<main id="app"><section></section><section><ul class="liste haute" data-fd-scroll="300,12"></ul></section></main>',
    );
    const [z] = scrollZonesOf(src);
    expect(z).toMatchObject({ top: 300, left: 12 });
    expect(z!.sels).toHaveLength(3);
    const doc = new DOMParser().parseFromString(src, 'text/html');
    for (const s of z!.sels) expect(doc.querySelector(s)?.className).toBe('liste haute');
  });

  it('identifiant en double ou classes partagées : jamais utilisés ; caractères spéciaux échappés', () => {
    const src = html(
      '<div id="x" class="z" data-fd-scroll="5,0"></div><div id="x" class="z"></div><div id=\'a"b\' data-fd-scroll="7,0"></div>',
    );
    const [double, special] = scrollZonesOf(src);
    expect(double!.sels).toEqual(['body > div:nth-of-type(1)']);
    const doc = new DOMParser().parseFromString(src, 'text/html');
    expect(doc.querySelector(special!.sels[0]!)?.id).toBe('a"b');
  });
});

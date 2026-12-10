import { describe, expect, it } from 'vitest';
import { fontPreloadTags } from './fontPreload';

const bundle = (...names: string[]) => Object.fromEntries(names.map((n) => [n, { fileName: n }]));

describe('préchargement de la police du texte (P2)', () => {
  it('une seule balise, pour le fichier woff2 demandé, sous la base du site', () => {
    expect(
      fontPreloadTags(
        bundle(
          'assets/plus-jakarta-sans-latin-wght-normal-AbC.woff2',
          'assets/plus-jakarta-sans-latin-ext-wght-normal-XyZ.woff2',
          'assets/index-1.js',
        ),
        '/lecteur/',
        'latin-wght',
      ),
    ).toEqual([
      {
        tag: 'link',
        attrs: {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          crossorigin: true,
          href: '/lecteur/assets/plus-jakarta-sans-latin-wght-normal-AbC.woff2',
        },
        injectTo: 'head-prepend',
      },
    ]);
  });
  it('aucun fichier, ou plusieurs : rien (jamais un préchargement au hasard)', () => {
    expect(fontPreloadTags(undefined, '/', 'latin-wght')).toEqual([]);
    expect(fontPreloadTags(bundle('assets/a.js'), '/', 'latin-wght')).toEqual([]);
    expect(
      fontPreloadTags(
        bundle('assets/x-latin-wght-1.woff2', 'assets/y-latin-wght-2.woff2'),
        '/',
        'latin-wght',
      ),
    ).toEqual([]);
  });
});

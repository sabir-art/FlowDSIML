// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { embedOfTag } from '@flowdsiml/core';
import {
  backdropFrames,
  collectFrames,
  fixedFrame,
  frameKind,
  keepEmbeds,
  liveWeight,
  markBackdrops,
  markFrames,
  sameOrigin,
  FRAME_LIMITS,
} from './liveFrames';
import type { LiveRaw } from './liveCapture';

const PAGE = 'https://app.acme.example/clients';
const raw = (over: Partial<LiveRaw> = {}): LiveRaw => ({
  url: 'https://app.acme.example/cadre',
  html: '<p>x</p>',
  scripts: [],
  responses: [],
  missing: 0,
  ...over,
});

describe('liveFrames (L20) : cadres du même site', () => {
  it('même origine : protocole, hôte et port', () => {
    expect(sameOrigin('https://app.acme.example/a', PAGE)).toBe(true);
    expect(sameOrigin('http://app.acme.example/a', PAGE)).toBe(false);
    expect(sameOrigin('https://app.acme.example:8443/a', PAGE)).toBe(false);
    expect(sameOrigin('https://cdn.acme.example/a', PAGE)).toBe(false);
    expect(sameOrigin('about:blank', PAGE)).toBe(false);
  });
  it('cadre à adresse de la même origine : gardé avec son adresse', () => {
    expect(
      frameKind({ src: '/cadre?x=1', innerUrl: 'https://app.acme.example/cadre?x=1', elId: '' }, PAGE),
    ).toEqual({
      url: 'https://app.acme.example/cadre?x=1',
      src: 'https://app.acme.example/cadre?x=1',
    });
    // Le cadre a navigué : c'est le document affiché qui est gardé, l'attribut sert à le retrouver dans la source
    expect(
      frameKind({ src: '/graph', innerUrl: 'https://app.acme.example/graph/2', elId: '' }, PAGE),
    ).toEqual({
      url: 'https://app.acme.example/graph/2',
      src: 'https://app.acme.example/graph',
    });
  });
  it('cadre d’un autre site : jamais gardé', () => {
    expect(
      frameKind({ src: 'https://autre.example/x', innerUrl: 'https://autre.example/x', elId: 'a' }, PAGE),
    ).toBeNull();
    // Pas encore chargé : page vide lisible, mais il vise un autre site
    expect(
      frameKind({ src: 'https://autre.example/x', innerUrl: 'about:blank', elId: 'a' }, PAGE),
    ).toBeNull();
  });
  it('cadre sans adresse rempli par un script : gardé par l’attribut id, sinon écarté', () => {
    expect(frameKind({ src: null, innerUrl: 'about:blank', elId: 'texte_ifr' }, PAGE)).toEqual({
      el: 'texte_ifr',
    });
    expect(frameKind({ src: null, innerUrl: 'about:srcdoc', elId: '' }, PAGE)).toBeNull();
    expect(frameKind({ src: null, innerUrl: 'about:blank', elId: 'a"><script>' }, PAGE)).toBeNull();
  });
  it('marque dans la source : attributs sûrs seulement, une marque déjà écrite ne vaut rien', () => {
    const doc = new DOMParser().parseFromString(
      `<body><iframe id="g" class="c" title="Graphique" width="300" height="200" src="/cadre" sandbox="allow-same-origin" allow="camera" srcdoc="<p>x</p>" onload="x()"></iframe>
       <iframe src="https://autre.example/pub"></iframe><iframe data-fd-frame="f9" src="/faux"></iframe></body>`,
      'text/html',
    );
    markFrames(doc, PAGE, [{ id: 'f1', src: 'https://app.acme.example/cadre' }]);
    const marked = [...doc.querySelectorAll('iframe[data-fd-frame]')];
    expect(marked).toHaveLength(1);
    expect(marked[0]!.outerHTML).toBe(
      '<iframe id="g" title="Graphique" class="c" width="300" height="200" data-fd-frame="f1"></iframe>',
    );
  });
  it('copie fixe : document complet du bloc du cadre, sans script', () => {
    const page =
      '<html><head><style>.p{color:red}</style></head><body><p>Page</p><div data-fd-frame="2" style="width:300px"><div data-fd-fb="2"><p>Texte du cadre</p><script>alert(1)</script></div></div></body></html>';
    const fixed = fixedFrame(page, '2', '[data-fd-frame="2"] p{color:blue}')!;
    expect(fixed.startsWith('<!doctype html>')).toBe(true);
    expect(fixed).toContain('Texte du cadre');
    expect(fixed).toContain('[data-fd-frame="2"] p{color:blue}');
    expect(fixed).not.toContain('<script');
    expect(fixed).not.toContain('Page</p>');
    expect(fixedFrame(page, '7', '')).toBeNull();
  });
  it('totaux communs : un cadre qui ferait dépasser garde sa copie fixe seule', async () => {
    const lourd = raw({
      scripts: [{ id: 's1', code: 'x'.repeat(1000), keep: true, source: 'page', category: 'page' }],
    });
    expect(liveWeight(lourd)).toEqual({ scripts: 1000, responses: 0, total: 1008 });
    const picked = [
      {
        id: 'f1',
        box: '1',
        css: '',
        frame: null as unknown as HTMLIFrameElement,
        url: 'https://app.acme.example/a',
      },
      {
        id: 'f2',
        box: '2',
        css: '',
        frame: null as unknown as HTMLIFrameElement,
        url: 'https://app.acme.example/b',
      },
      { id: 'f3', box: '3', css: '', frame: null as unknown as HTMLIFrameElement, el: 'texte_ifr' },
    ];
    const got = await collectFrames({
      picked,
      used: { scripts: FRAME_LIMITS.scriptsTotal - 1500, responses: 0, total: 0 },
      collect: async () => lourd,
    });
    expect(got.map((f) => [f.id, !!f.live, f.url ?? f.el])).toEqual([
      ['f1', true, 'https://app.acme.example/a'],
      ['f2', false, 'https://app.acme.example/b'],
      ['f3', false, 'texte_ifr'],
    ]);
  });
});

// ===== Vidéos de fond (vivant-video §9, VV-02) =====
describe('vidéo de fond : décidée sur la page affichée, portée dans l’enregistrement et la copie', () => {
  const page = (body: string) => new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html');
  const YT = 'https://www.youtube-nocookie.com/embed/c2pz2mlSfXA';

  it('backdropFrames : seulement les vidéos admises qui ne reçoivent pas les clics', () => {
    document.body.innerHTML = `
      <iframe id="fond" src="${YT}?autoplay=1" style="pointer-events:none"></iframe>
      <iframe id="vraie" src="${YT}"></iframe>
      <iframe id="pub" src="https://pub.example/x" style="pointer-events:none"></iframe>
      <iframe id="carte" src="https://www.google.com/maps/embed?pb=x" style="pointer-events:none"></iframe>`;
    expect(backdropFrames(document, 'https://site.example/').map((f) => f.el.id)).toEqual(['fond']);
    expect(backdropFrames(document, 'https://site.example/')[0]!.key).toBe('youtube:c2pz2mlSfXA');
  });

  it('keepEmbeds : la vidéo signalée prend l’adresse « de fond », l’autre garde la sienne', () => {
    const doc = page(
      `<iframe src="${YT}?autoplay=1&x=1" class="bg"></iframe><iframe src="https://www.youtube.com/embed/aaaaaaaaaaa"></iframe>`,
    );
    const kept = [...keepEmbeds(doc, 'https://site.example/', new Set(['youtube:c2pz2mlSfXA']))];
    const fond = embedOfTag({ src: YT, tabindex: '-1' })!;
    expect(fond.decor).toBe(true);
    expect(kept.map((k) => k.getAttribute('src'))).toEqual([
      fond.src,
      'https://www.youtube-nocookie.com/embed/aaaaaaaaaaa',
    ]);
    // Rien d'autre que l'adresse canonique et les attributs sûrs : pas de tabindex ni de marque écrite ici
    expect(kept[0]!.getAttributeNames().sort()).toEqual(['class', 'src']);
  });

  it('keepEmbeds : une vidéo que la page cache elle-même (aria-hidden, nom en majuscules) est un fond aussi', () => {
    const doc = page(`<iframe SRC="${YT}" ARIA-HIDDEN="true"></iframe>`);
    const [k] = [...keepEmbeds(doc, 'https://site.example/')];
    expect(k!.getAttribute('src')).toBe(embedOfTag({ src: YT, 'aria-hidden': 'true' })!.src);
    expect(k!.hasAttribute('aria-hidden')).toBe(false);
  });

  it('keepEmbeds : sans signal, rien ne change', () => {
    const doc = page(`<iframe src="${YT}?autoplay=1"></iframe>`);
    expect([...keepEmbeds(doc, 'https://site.example/')][0]!.getAttribute('src')).toBe(YT);
  });

  it('markBackdrops : tabindex="-1" sur la copie, jamais sur la page du client', () => {
    document.body.innerHTML = `<div><iframe id="fond" src="${YT}" style="pointer-events:none"></iframe><iframe id="vraie" src="${YT}"></iframe></div>`;
    const clone = document.body.cloneNode(true) as HTMLElement;
    const map = new Map<Node, Node>();
    const live = [...document.body.querySelectorAll('iframe')];
    const copies = [...clone.querySelectorAll('iframe')];
    live.forEach((el, i) => map.set(el, copies[i]!));
    markBackdrops(document, 'https://site.example/', map);
    expect(copies.map((c) => c.getAttribute('tabindex'))).toEqual(['-1', null]);
    expect(live.map((c) => c.hasAttribute('tabindex'))).toEqual([false, false]);
  });
});

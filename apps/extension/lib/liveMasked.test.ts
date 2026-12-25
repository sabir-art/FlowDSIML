// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { blurredImage, decodeCode, hasMasked, markRefused, maskedValues } from './liveMasked';
import type { LiveSend } from './htmlUpload';

const live = (over: Partial<LiveSend> = {}): LiveSend => ({
  url: 'https://site.example/app',
  html: '<html><body><p>Bonjour</p></body></html>',
  scripts: [],
  modules: [],
  responses: [],
  ...over,
});
const script = (code: string, source = 'https://site.example/app.js') => ({
  id: 's1',
  code,
  keep: true,
  source,
  category: 'page' as const,
});

describe('valeurs masquées de toute la capture', () => {
  const pages = [
    {
      piiOriginals: { p1: { original: 'Camille Durand', masked: 'Xxxxxxx Xxxxxx', node: 0, start: 0 } },
      kept: [],
    },
    { piiOriginals: { p1: { texts: ['Inès Müller', ' ', 'ab'] } }, kept: [] },
    {
      piiOriginals: { p1: { original: 'Paul Martin', masked: 'Xxxx Xxxxxx', node: 0, start: 0 } },
      kept: ['p1'],
    },
  ];
  it('réunit les valeurs de toutes les pages, sans celles que l’auteur garde ni les trop courtes', () => {
    expect(maskedValues(pages).sort()).toEqual(['Camille Durand', 'Inès Müller']);
  });
});

describe('recherche dans ce qui n’est pas réécrit', () => {
  const values = ['Camille Durand', 'Inès Müller', 'Ana'];

  it('une valeur dans un module : trouvée', () => {
    const l = live({
      modules: [{ url: 'https://site.example/m.js', code: 'export const rows=[{name:"Camille Durand"}]' }],
    });
    expect(hasMasked(l, values)).toBe(true);
  });

  it('une valeur dans un script à la demande, sous forme échappée : trouvée', () => {
    for (const code of [
      'push([{n:"In\\u00e8s M\\u00fcller"}])',
      'push([{n:"In\\xe8s M\\xfcller"}])',
      'push([{n:"In\\u{e8}s M\\u{fc}ller"}])',
      "x='Camille\\u0020Durand'",
      'html="<td>In&egrave;s M&uuml;ller</td>"',
      'html="<td>In&#232;s M&#xfc;ller</td>"',
    ])
      expect(hasMasked(live({ chunks: [{ url: 'https://site.example/c.js', code }] }), values), code).toBe(
        true,
      );
  });

  it('une valeur dans un script externe, une réponse, le document ou un cadre : trouvée', () => {
    expect(hasMasked(live({ scripts: [script('var a="Camille Durand"')] }), values)).toBe(true);
    expect(
      hasMasked(
        live({
          responses: [
            {
              method: 'GET',
              url: 'https://site.example/api',
              status: 200,
              type: 'application/json',
              body: '{"n":"Camille Durand"}',
            },
          ],
        }),
        values,
      ),
    ).toBe(true);
    expect(hasMasked(live({ html: '<p>Camille Durand</p>' }), values)).toBe(true);
    expect(
      hasMasked(
        live({
          frames: [
            {
              id: 'f1',
              live: { html: '', scripts: [script('x="Camille Durand"')], modules: [], responses: [] },
            },
          ],
        }),
        values,
      ),
    ).toBe(true);
    expect(hasMasked(live({ frames: [{ id: 'f1', fixed: '<p>Camille Durand</p>' }] }), values)).toBe(true);
  });

  it('aucune valeur : l’enregistrement peut partir', () => {
    const l = live({
      scripts: [script('var a="Camille Dupont";function Analytics(){}; var banana=1')],
      modules: [{ url: 'https://site.example/m.js', code: 'export const x="Durand Camille"' }],
    });
    expect(hasMasked(l, values)).toBe(false);
    expect(hasMasked(l, [])).toBe(false);
  });

  it('mot entier seulement : un prénom court n’est pas trouvé au milieu d’un autre mot', () => {
    expect(hasMasked(live({ scripts: [script('Analytics.banana()')] }), ['Ana'])).toBe(false);
    expect(hasMasked(live({ scripts: [script('names=["Ana","Léa"]')] }), ['Ana'])).toBe(true);
    expect(hasMasked(live({ scripts: [script('x="Ana-Maria"')] }), ['Ana'])).toBe(true);
  });

  it('une valeur avec des signes de ponctuation est cherchée telle quelle', () => {
    expect(
      hasMasked(live({ scripts: [script('m="c.durand+test@acme.example"')] }), [
        'c.durand+test@acme.example',
      ]),
    ).toBe(true);
    expect(
      hasMasked(live({ scripts: [script('m="cXdurand+test@acme.example"')] }), [
        'c.durand+test@acme.example',
      ]),
    ).toBe(false);
  });
});

describe('décodage des échappements du code', () => {
  it('JavaScript, JSON et entités HTML', () => {
    expect(decodeCode("L\\u00e9a \\x41 \\u{1F600} l\\'a \\/ &eacute; &#233; &#xE9; &amp; &quot;")).toBe(
      'Léa A 😀 l\'a / é é é & "',
    );
  });
});

describe('image floutée dans la copie', () => {
  it('une image floutée, ou un élément flouté qui contient une image : oui', () => {
    expect(blurredImage('<p><img src="a.png" data-fd-blurred=""></p>')).toBe(true);
    expect(blurredImage('<div data-fd-blurred=""><span><img src="a.png"></span></div>')).toBe(true);
    expect(
      blurredImage('<div data-fd-blurred="" style="background-image:url(data:image/png;base64,AAAA)"></div>'),
    ).toBe(true);
  });
  it('un texte flouté, ou une image non floutée : non', () => {
    expect(blurredImage('<td data-fd-blurred="">Xxxx</td><img src="a.png">')).toBe(false);
    expect(blurredImage('<p>rien</p>')).toBe(false);
  });
});

describe('base pas encore à jour', () => {
  it('seul le refus de la contrainte des étapes HTML fait renvoyer sans la marque', () => {
    expect(
      markRefused({
        code: '23514',
        message: 'new row for relation "steps" violates check constraint "steps_html_ok"',
      }),
    ).toBe(true);
    expect(markRefused({ code: '23514', message: 'violates check constraint "steps_kind_ok"' })).toBe(false);
    expect(markRefused({ code: '23505', message: 'duplicate key' })).toBe(false);
    expect(markRefused(null)).toBe(false);
  });
});

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sanitizeSvg } from './svgSanitize';

const svg = (inner: string, attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg"${attrs}>${inner}</svg>`;
const FORBIDDEN =
  /script|\son\w+\s*=|javascript|foreignobject|https?:\/\/(?!www\.w3\.org\/(2000\/svg|1999\/xlink)")|@|<animate|<set|<a[\s>]|<iframe/i;

const parse = (s: string) => {
  const doc = new DOMParser().parseFromString(s, 'image/svg+xml');
  expect(doc.querySelector('parsererror')).toBeNull();
  return doc.documentElement;
};

describe('SVG ordinaire : dessin identique', () => {
  it('cadrage, dégradés, filtres, styles et textes gardés, noms en majuscules et minuscules d’origine', () => {
    const inner =
      '<title>Acme &amp; Cie</title>' +
      '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" gradientTransform="rotate(9)"><stop offset="0" stop-color="#A3195B"/></linearGradient>' +
      '<clipPath id="c"><rect width="9" height="9"/></clipPath><filter id="f"><feGaussianBlur stdDeviation="2"/></filter></defs>' +
      '<rect class="a" width="10" height="10" fill="url(#g)" clip-path="url(#c)" filter="url(#f)"/>' +
      '<use href="#c"/><text x="1"><tspan>A</tspan> <tspan style="fill:#1D4ED8;font-weight:700">B</tspan></text>';
    const src = svg(inner, ' viewBox="0 0 10 10" preserveAspectRatio="xMinYMin"');
    expect(sanitizeSvg(src)).toBe(src);
  });

  it('feuille de style d’un logiciel de dessin gardée, avec ou sans CDATA', () => {
    const rule = '.a{fill:#1D4ED8}';
    expect(sanitizeSvg(svg(`<style type="text/css">${rule}</style><path class="a" d="M0 0h9"/>`))).toBe(
      svg(`<style>${rule}</style><path class="a" d="M0 0h9"/>`),
    );
    expect(sanitizeSvg(svg(`<style><![CDATA[ ${rule} ]]></style>`))).toBe(svg(`<style>${rule}</style>`));
    expect(sanitizeSvg(svg('<style>.a>.b,.c{fill:red;stroke:url(#g)}</style>'))).toBe(
      svg('<style>.a&gt;.b,.c{fill:red;stroke:url(#g)}</style>'),
    );
  });

  it('DOCTYPE simple, commentaires et données du logiciel retirés sans toucher au dessin', () => {
    const src =
      '<?xml version="1.0" encoding="utf-8"?><!-- Logiciel fictif --><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">' +
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="https://logiciel.example/" x:auteur="Nom fictif"><metadata>Nom fictif</metadata><x:vue/><path d="M0 0h9"/></svg>';
    expect(sanitizeSvg(src)).toBe(svg('<path d="M0 0h9"/>'));
  });

  it('image intégrée gardée ; dessin gardé quand un lien l’entoure', () => {
    const image = svg('<image width="9" height="9" href="data:image/png;base64,iVBORw0KGgo="/>');
    expect(sanitizeSvg(image)).toBe(image);
    expect(sanitizeSvg(svg('<a href="https://acme.example"><path d="M0 0h9"/></a>'))).toBe(
      svg('<path d="M0 0h9"/>'),
    );
  });

  it('un fichier déjà nettoyé ne change plus', () => {
    const once = sanitizeSvg(
      svg(`<style>.a{fill:red}@media print{.a{fill:#000}}</style><text aria-label='A "B"'>x &lt; y</text>`),
    )!;
    expect(once).toContain('.a{fill:red}');
    expect(sanitizeSvg(once)).toBe(once);
  });
});

describe('SVG piégé : rien d’actif ni d’externe', () => {
  it('script, gestionnaire d’événement, lien javascript, foreignObject et use externe', () => {
    const out = sanitizeSvg(
      svg(
        '<script>alert(1)</script><script><![CDATA[alert(2)]]></script><rect width="9" height="9" onclick="alert(3)"/>' +
          '<a href="javascript:alert(4)"><circle r="2"/></a><foreignObject><div onclick="x()">x</div></foreignObject>' +
          '<use href="https://autre.example/s.svg#x"/><use xlink:href="https://autre.example/s.svg#x"/>',
        ' xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(0)"',
      ),
    )!;
    expect(out).not.toMatch(FORBIDDEN);
    const root = parse(out);
    expect([...root.querySelectorAll('*')].map((e) => e.nodeName)).toEqual(['rect', 'circle', 'use', 'use']);
    expect([...root.querySelectorAll('use')].every((u) => u.attributes.length === 0)).toBe(true);
  });

  it.each([
    ['animation', '<rect><animate attributeName="href" to="javascript:alert(1)"/></rect>'],
    ['set', '<set attributeName="onload" to="alert(1)"/>'],
    ['balise en majuscules', '<SCRIPT>alert(1)</SCRIPT>'],
    ['balise d’un autre espace de noms', '<h:script xmlns:h="http://www.w3.org/1999/xhtml">x</h:script>'],
    ['iframe', '<iframe src="https://autre.example"></iframe>'],
    ['image externe', '<image href="https://autre.example/p.png"/>'],
    ['SVG dans une image intégrée', '<image href="data:image/svg+xml;base64,PHN2Zz4="/>'],
    ['feuille importée', '<style>@import url(https://autre.example/x.css);</style>'],
    ['police externe', '<style>@font-face{font-family:x;src:url(https://autre.example/x)}</style>'],
    ['adresse dans une règle', '<style>.a{fill:url(https://autre.example/x)}</style>'],
    ['adresse sans parenthèse fermée', '<rect style="fill:url(https://autre.example/x"/>'],
    ['adresse sans url()', '<style>svg{background:image-set("https://autre.example/x" 1x)}</style>'],
    ['adresse masquée par un échappement', '<rect style="fill:u\\72l(https://autre.example/x)"/>'],
    ['adresse masquée par des références', '<rect style="fill:&#117;rl(https://autre.example/x)"/>'],
    ['adresse masquée dans une feuille', '<style>.a{fill:&#117;rl(https://autre.example/x)}</style>'],
    ['règle dans une règle', '<style>@media all{.a{fill:url(https://autre.example/x)}}</style>'],
    ['lien masqué par des références', '<a href="&#106;avascript:alert(1)"><path d="M0 0"/></a>'],
    ['balise dans une feuille', '<style><![CDATA[.a{fill:red}</style><script>alert(1)</script>]]></style>'],
  ])('%s', (_name, inner) => {
    const out = sanitizeSvg(svg(inner));
    if (out === null) return;
    expect(out).not.toMatch(FORBIDDEN);
    expect(out).not.toMatch(/autre\.example|svg\+xml/);
    parse(out);
  });

  it.each([
    ['entités', '<!DOCTYPE svg [<!ENTITY x "y">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>'],
    ['CDATA hors d’une feuille', svg('<![CDATA[<script>alert(1)</script>]]>')],
    ['instruction', svg('<?xml-stylesheet href="https://autre.example/x.css"?>')],
    ['page HTML', '<html><svg></svg></html>'],
    ['balise non fermée', '<svg xmlns="http://www.w3.org/2000/svg"><g></svg>'],
    ['balise dans une balise', svg('<rect width="1" <script>alert(1)</script>')],
    ['deux racines', svg('') + svg('')],
    ['vide', ''],
  ])('refusé : %s', (_name, src) => expect(sanitizeSvg(src)).toBeNull());
});

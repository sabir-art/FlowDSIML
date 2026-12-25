// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { bakeHtmlOps, bakesHtml, hasHtmlMask } from './htmlBake';
import type { HtmlOp } from './htmlOps';

const PIX = 'data:image/png;base64,ORIGINE';
const op = (o: Partial<HtmlOp> & Pick<HtmlOp, 'op' | 'sel'>): HtmlOp => ({ id: 'o', scope: 'step', ...o });
const make = async (src: string, how: string) => (src === PIX ? `data:image/webp;base64,${how}` : null);
const page = (body: string, css = '') =>
  `<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`;
const bake = (html: string, ...ops: HtmlOp[]) => bakeHtmlOps(html, ops, make, ['#lien[data-qa="x"]']);
const dom = (html: string) => new DOMParser().parseFromString(html, 'text/html');

describe('fichier publié d’une page HTML', () => {
  it('quelles opérations comptent', () => {
    expect(hasHtmlMask([{ op: 'text' }, { op: 'blur' }])).toBe(true);
    expect(hasHtmlMask([{ op: 'text' }, { op: 'link' }])).toBe(false);
    expect(hasHtmlMask(undefined)).toBe(false);
    expect(bakesHtml([{ op: 'text' }])).toBe(true);
    expect(bakesHtml([{ op: 'style' }, { op: 'link' }])).toBe(false);
  });

  it('flou : texte neutre, attributs vidés, images refaites, dessins vidés, structure gardée', async () => {
    const out = await bake(
      page(
        `<div id="f" data-nom="Durand" title="Camille Durand"><p>Camille <b>Durand</b></p><img src="${PIX}" srcset="${PIX} 2x" alt="Camille"><svg viewBox="0 0 300 200"><text>Durand</text></svg><svg viewBox="0 0 24 24"><path d="M0 0"></path></svg><a href="https://x.example/durand" data-qa="x">voir</a></div><p>Autre</p>`,
      ),
      op({ op: 'blur', sel: '#f' }),
    );
    expect(out).not.toMatch(/camille|durand|ORIGINE/i);
    const f = dom(out).querySelector('#f')!;
    expect(f.querySelector('p')!.textContent).toBe('Xxxxxxx Xxxxxx');
    expect(f.querySelector('img')!.getAttribute('src')).toBe('data:image/webp;base64,blur');
    expect(f.querySelectorAll('svg')[1]!.children).toHaveLength(1);
    // Attribut utile à un sélecteur du manifeste : gardé
    expect(f.querySelector('a')!.getAttribute('data-qa')).toBe('x');
    expect(out).toContain('<p>Autre</p>');
    expect(out.startsWith('<!doctype html>')).toBe(true);
  });

  it('masquer et supprimer : l’élément reste à sa place, vide', async () => {
    const out = await bake(
      page('<ul><li>Un</li><li aria-label="Secret" class="b">Secret</li><li>Trois</li></ul>'),
      op({ op: 'hide', sel: 'li:nth-of-type(2)' }),
      op({ op: 'text', sel: 'li:nth-of-type(3)', value: 'Quatre' }),
    );
    expect(out).not.toContain('Secret');
    expect([...dom(out).querySelectorAll('li')].map((e) => e.textContent)).toEqual(['Un', '', 'Quatre']);
  });

  it('texte et image remplacés : l’original ne reste pas ; une variable est laissée au lecteur', async () => {
    const out = await bake(
      page(`<h1>Durand SA</h1><img src="${PIX}" alt="Logo"><img class="m" src="${PIX}" alt="Durand">`),
      op({ op: 'text', sel: 'h1', value: 'Bonjour {{company}}' }),
      op({ op: 'image', sel: 'img', value: 'x/y.png' }),
      op({ op: 'mask', sel: '.m' }),
    );
    expect(out).not.toMatch(/Durand|ORIGINE|\{\{/);
    expect(dom(out).querySelector('img')!.getAttribute('src')).toBe('data:image/webp;base64,blank');
  });

  it('image de fond d’un élément masqué : retirée du style et de la feuille, les autres restent', async () => {
    const out = await bake(
      page(
        `<div class="p" style="background:url(${PIX})">x</div><div class="q">y</div>`,
        `.p::before{background:url("${PIX}A")}@media (min-width:1px){.q{background:url(${PIX}B)}}`,
      ),
      op({ op: 'blur', sel: '.p' }),
    );
    expect(out).toContain('ORIGINEB');
    expect(out).not.toMatch(/ORIGINE(?!B)/);
  });

  it('sélecteur introuvable ou illisible : la page est rendue sans erreur', async () => {
    const out = await bake(
      page('<p>Texte</p>'),
      op({ op: 'blur', sel: '#rien' }),
      op({ op: 'hide', sel: 'p[' }),
    );
    expect(out).toContain('<p>Texte</p>');
  });
});

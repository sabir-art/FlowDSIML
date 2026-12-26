// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  bakeHtmlOps,
  hasHtmlMask,
  heldPages,
  liveHolds,
  maskedValues,
  plainPage,
  stillHidden,
} from './htmlBake';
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
    for (const o of ['blur', 'mask', 'hide', 'remove', 'text', 'image', 'chart'])
      expect(hasHtmlMask([{ op: 'link' }, { op: o }]), o).toBe(true);
    expect(hasHtmlMask([{ op: 'style' }, { op: 'link' }, { op: 'extlink' }])).toBe(false);
    expect(hasHtmlMask(undefined)).toBe(false);
  });

  it('graphique redessiné : l’ancien est vidé, son cadre garde sa taille', async () => {
    const out = await bake(
      page(
        `<div id="g"><svg width="400" height="200" viewBox="0 0 400 200"><text>4 200</text></svg><img src="${PIX}"><p>Total 4 200</p></div>`,
      ),
      op({ op: 'chart', sel: '#g', value: { type: 'bar', rows: [{ label: 'A', value: 1 }] } }),
    );
    expect(out).not.toMatch(/4 200|ORIGINE/);
    const svg = dom(out).querySelector('#g svg')!;
    expect([svg.getAttribute('width'), svg.children.length]).toEqual(['400', 0]);
    expect(dom(out).querySelector('#g img')!.getAttribute('src')).toBe('data:image/webp;base64,blank');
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

describe('valeurs d’origine dans un enregistrement vivant', () => {
  const values = maskedValues(
    page('<p id="a" title="Bureau 12">Zoé\u00a0Durand <b>Lyon</b> <i>–</i> ok</p><p>Paris</p>'),
    [op({ op: 'blur', sel: '#a' }), op({ op: 'style', sel: 'p' })],
  );
  const rec = (o: object) => JSON.stringify({ url: 'x', html: '', scripts: [], responses: [], ...o });

  it('relevées morceau par morceau, sans les trop courtes', () => {
    expect([...values].sort()).toEqual(['Bureau 12', 'Lyon', 'Zoé Durand']);
  });

  it('trouvées dans le document, un script, un module, une réponse, sous toutes leurs formes', () => {
    for (const s of [
      'Zoé Durand',
      'Zo\\u00e9 Durand',
      'Zo\\xe9 Durand',
      'Zo\\u{e9}\\nDurand',
      'Zo&#233; Durand',
      'Zo&eacute; Durand',
      'Zo&#xE9;&nbsp;Durand',
      '{\\"nom\\":\\"Zo\\\\u00e9 Durand\\"}',
    ]) {
      expect(liveHolds(rec({ scripts: [{ code: `x="${s}"` }] }), values), s).toBe('Zoé Durand');
      expect(liveHolds(rec({ frames: [{ live: { html: s } }] }), values), s).toBe('Zoé Durand');
    }
    expect(liveHolds(rec({ responses: [{ body: '{"ville":"Lyon"}' }] }), values)).toBe('Lyon');
  });

  it('absentes, ou seulement au milieu d’un mot : l’enregistrement reste ; illisible : suspect', () => {
    expect(liveHolds(rec({ html: 'Lyonnais, Paris, zoé durand' }), values)).toBeNull();
    expect(liveHolds(rec({ html: 'Lyon' }), new Set())).toBeNull();
    expect(liveHolds('{cassé', values)).toBe('');
  });
});

describe('masqué ici, en clair ailleurs', () => {
  const live = (text: string) => async () => JSON.stringify({ html: '', scripts: [{ code: `t="${text}"` }] });
  const blur = op({ op: 'blur', sel: 'h1' });

  it('valeur lisible dans une copie fixe : elle ne compte plus ; ni dans un script, ni au milieu d’un mot', () => {
    const v = ['Admin', 'Durand'];
    expect([...stillHidden(v, [page('<nav>Admin</nav>'), page('<p>Administration</p>')])]).toEqual([
      'Durand',
    ]);
    expect(stillHidden(v, [page('<script>Admin</script><p>Administration</p>', '.Admin{}')]).size).toBe(2);
  });

  it('masqué sur une page, en clair sur une autre : les autres pages restent vivantes', async () => {
    const held = await heldPages([
      { id: 'a', html: page('<h1>Admin</h1>'), ops: [blur], live: live('Admin') },
      { id: 'b', html: page('<nav>Admin</nav>'), ops: [], live: live('Admin') },
      { id: 'c', html: page('<p>Rien</p>'), ops: [], live: live('Admin') },
    ]);
    expect(held.size).toBe(0);
  });

  it('masqué partout où il se lit : les pages dont le code le contient sont retenues, avec la page d’origine', async () => {
    const held = await heldPages([
      { id: 'a', html: page('<h1>Durand</h1>'), ops: [blur], live: live('Durand') },
      // Lisible à la capture, mais masqué ici aussi : jugé après tous les masquages
      { id: 'b', html: page('<h1>Durand</h1>'), ops: [blur], live: null },
      { id: 'c', html: page('<p>Rien</p>'), ops: [], live: live('Durand') },
      { id: 'd', html: page('<p>Rien</p>'), ops: [], live: live('Lyon') },
      { id: 'e', html: page('<p>Rien</p>'), ops: [], live: async () => '{cassé' },
    ]);
    expect([...held]).toEqual([
      ['c', 'a'],
      ['e', null],
    ]);
  });
});

describe('titre et descriptions de la page d’origine', () => {
  it('retirés ; rendu, encodage et place des éléments gardés', () => {
    const out = plainPage(
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="Viewport" content="width=device-width"><title>Dossier fictif</title>' +
        '<meta name="description" content="Dossier fictif"><meta property="og:title" content="Dossier fictif"><meta name="jeton" content="Dossier fictif"><style>p{color:red}</style></head>' +
        '<body><!-- Dossier fictif --><p>Un</p><meta itemprop="name" content="Dossier fictif"><p>Deux</p><svg><title>Nom de l’icône</title></svg></body></html>',
    );
    expect(out).not.toContain('Dossier fictif');
    expect(out.startsWith('<!doctype html><html lang="fr">')).toBe(true);
    const d = dom(out);
    expect(d.querySelectorAll('meta[charset], meta[name="Viewport"]').length).toBe(2);
    expect(d.querySelector('style')!.textContent).toBe('p{color:red}');
    expect(d.querySelector('body > :nth-child(3)')!.textContent).toBe('Deux');
    // Le nom d'une icône se lit : il reste
    expect(d.querySelector('svg title')!.textContent).toBe('Nom de l’icône');
  });
  it('page sans rien à retirer : le même texte', () => {
    const p = page('<p>Un</p>');
    expect(plainPage(p)).toBe(p);
  });
});

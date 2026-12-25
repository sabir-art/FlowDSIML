import { assert, assertEquals } from 'jsr:@std/assert@1';
import { LIVE_MAX, applyFlags, dataBlock, liveMeta, liveUrls, parseLive } from './live.ts';
import { dataBlock as lecteur } from '../../../packages/player-core/src/liveData.ts';

const base = () => ({
  url: 'https://app.example.com/clients',
  html:
    '<!doctype html><html><head><meta http-equiv="refresh" content="0;url=https://ailleurs.example/">' +
    '<title>T</title></head><body><h1>Clients</h1>' +
    '<script data-fd-script="s1"></script><script data-fd-script="s2"></script>' +
    '<script>alert("non déclaré")</script><script data-fd-script="s9"></script></body></html>',
  scripts: [
    { id: 's1', code: 'rendre()', keep: true, category: 'page', source: 'page' },
    { id: 's2', code: 'chat()', keep: false, category: 'third', source: 'https://chat.example/w.js' },
    { id: 's3', code: 'jamaisPlace()', keep: true, category: 'page' },
  ],
  responses: [
    { url: 'https://app.example.com/api/clients', status: 200, type: 'application/json', body: '[]' },
    {
      method: 'POST',
      url: 'https://app.example.com/api/note',
      status: 200,
      type: 'application/json',
      body: '{}',
    },
  ],
});

Deno.test('live : document nettoyé, seules les marques des scripts déclarés restent', () => {
  const r = parseLive(base());
  assert('record' in r);
  const h = r.record.html;
  assert(!/http-equiv/.test(h), 'meta http-equiv retirée');
  assert(!/non déclaré/.test(h), 'script non déclaré retiré');
  assert(!/data-fd-script="s9"/.test(h), 'marque sans script retirée');
  assert(/data-fd-script="s1"/.test(h) && /data-fd-script="s2"/.test(h));
  assertEquals(
    r.record.scripts.map((s) => s.id),
    ['s1', 's2'],
    'script déclaré sans marque : non gardé',
  );
});

Deno.test('live : une marque qui contient du code est retirée', () => {
  const v = base();
  v.html = v.html.replace(
    '<script data-fd-script="s1"></script>',
    '<script data-fd-script="s1">fuite()</script>',
  );
  const r = parseLive(v);
  assert('record' in r);
  assert(!/fuite/.test(r.record.html));
  assertEquals(
    r.record.scripts.map((s) => s.id),
    ['s2'],
  );
});

Deno.test('live : seules les lectures (GET) sont gardées', () => {
  const r = parseLive(base());
  assert('record' in r);
  assertEquals(r.record.responses.length, 1);
  assertEquals(r.record.responses[0]!.method, 'GET');
});

Deno.test('live : formes refusées', () => {
  assertEquals(parseLive({ ...base(), url: 'javascript:alert(1)' }), { error: 'BAD_REQUEST' });
  assertEquals(parseLive({ ...base(), scripts: [{ id: 'x1', code: '', keep: true, category: 'page' }] }), {
    error: 'BAD_REQUEST',
  });
  const dup = base();
  dup.scripts[1]!.id = 's1';
  assertEquals(parseLive(dup), { error: 'BAD_REQUEST' });
  const cat = base();
  (cat.scripts[0] as { category: string }).category = 'autre';
  assertEquals(parseLive(cat), { error: 'BAD_REQUEST' });
  const st = base();
  st.responses[0]!.status = 42;
  assertEquals(parseLive(st), { error: 'BAD_REQUEST' });
});

Deno.test('live : tailles bornées', () => {
  const big = base();
  big.responses[0]!.body = 'x'.repeat(LIVE_MAX.response + 1);
  assertEquals(parseLive(big), { error: 'TOO_BIG' });
  const many = base();
  many.responses = Array.from({ length: 301 }, (_, i) => ({
    url: `https://app.example.com/${i}`,
    status: 200,
    type: 'text/plain',
    body: '',
  }));
  assertEquals(parseLive(many), { error: 'TOO_BIG' });
  const code = base();
  code.scripts[0]!.code = 'x'.repeat(LIVE_MAX.script + 1);
  assertEquals(parseLive(code), { error: 'TOO_BIG' });
});

Deno.test('live : Safe Browsing bloque le script et retire la réponse signalés ; fiches sans code', () => {
  const r = parseLive(base());
  assert('record' in r);
  const urls = liveUrls(r.record);
  assertEquals(urls.sort(), ['https://app.example.com/api/clients', 'https://chat.example/w.js'].sort());
  const v = applyFlags(
    { ...r.record, scripts: r.record.scripts.map((s) => ({ ...s, keep: true })) },
    new Set(['https://chat.example/w.js', 'https://app.example.com/api/clients']),
  );
  assertEquals(
    v.scripts.map((s) => s.keep),
    [true, false],
  );
  assertEquals(v.responses.length, 0);
  const m = liveMeta(r.record);
  assertEquals(m.responses, 1);
  assertEquals(m.scripts[0], { id: 's1', source: 'page', category: 'page', keep: true, bytes: 8 });
  assert(!JSON.stringify(m).includes('rendre()'), 'aucun code dans les fiches');
});

Deno.test(
  'live (D16) : script différé et modules importés gardés ; formes et tailles des modules contrôlées',
  () => {
    const v = {
      ...base(),
      modules: [{ url: 'https://app.example.com/assets/a.js', code: 'export const a = 1;' }],
    };
    (v.scripts[0] as Record<string, unknown>).defer = true;
    const r = parseLive(v);
    assert('record' in r);
    assertEquals(r.record.scripts[0]!.defer, true);
    assertEquals(r.record.scripts[1]!.defer, undefined);
    assertEquals(r.record.modules, [
      { url: 'https://app.example.com/assets/a.js', code: 'export const a = 1;' },
    ]);
    assertEquals(parseLive({ ...base(), modules: 'x' }), { error: 'BAD_REQUEST' });
    assertEquals(parseLive({ ...base(), modules: [{ url: 'javascript:x', code: '' }] }), {
      error: 'BAD_REQUEST',
    });
    assertEquals(parseLive({ ...base(), modules: [{ url: 'https://app.example.com/b.js', code: 1 }] }), {
      error: 'BAD_REQUEST',
    });
    assertEquals(
      parseLive({
        ...base(),
        modules: [{ url: 'https://app.example.com/b.js', code: 'x'.repeat(LIVE_MAX.script + 1) }],
      }),
      { error: 'TOO_BIG' },
    );
    const many = Array.from({ length: LIVE_MAX.scripts }, (_, i) => ({
      url: `https://app.example.com/${i}.js`,
      code: '',
    }));
    assertEquals(parseLive({ ...base(), modules: many }), { error: 'TOO_BIG' });
  },
);

Deno.test('live : scripts à la demande (L23), gardés une fois, bornés, dossiers vérifiés', () => {
  const at = (n: number) => ({ url: `https://app.example.com/js/m${n}.js`, code: `define([],${n})` });
  const r = parseLive({ ...base(), chunks: [at(1), at(2), at(1)] });
  assert('record' in r);
  assertEquals(r.record.chunks, [at(1), at(2)]);
  assert(liveUrls(r.record).includes('https://app.example.com/js/'), 'un dossier, pas chaque fichier');
  assertEquals(applyFlags(r.record, new Set(['https://app.example.com/js/'])).chunks, []);

  // Ancienne extension : sans la liste, l'enregistrement est accepté
  const ancien = parseLive(base());
  assert('record' in ancien);
  assertEquals(ancien.record.chunks, []);

  const trop = Array.from({ length: LIVE_MAX.chunks + 1 }, (_, i) => at(i));
  assertEquals(parseLive({ ...base(), chunks: trop }), { error: 'TOO_BIG' });
  assert('record' in parseLive({ ...base(), chunks: trop.slice(1) }), '2 000 : accepté');
  assertEquals(parseLive({ ...base(), chunks: 'x' }), { error: 'BAD_REQUEST' });
  assertEquals(parseLive({ ...base(), chunks: [{ url: 'javascript:1', code: '' }] }), {
    error: 'BAD_REQUEST',
  });
  // Total commun avec les scripts de la page : 15 Mo
  const gros = 'x'.repeat(LIVE_MAX.script);
  const lourds = Array.from({ length: 5 }, (_, i) => ({
    url: `https://app.example.com/g${i}.js`,
    code: gros,
  }));
  assertEquals(parseLive({ ...base(), chunks: lourds }), { error: 'TOO_BIG' });
});

// ───────────────────────── Cadres du même site (L20) ─────────────────────────

const propre = (h: string) => h.replace(/<script[\s\S]*?<\/script>/gi, '');
const cadre = () => ({
  id: 'f1',
  url: 'https://app.example.com/cadre',
  live: {
    html: '<html><body><p>Cadre</p><script data-fd-script="s1"></script><script>non()</script></body></html>',
    scripts: [{ id: 's1', code: 'oui()', keep: true, category: 'page' }],
    responses: [],
  },
  fixed: '<p>Copie</p><script>non()</script>',
});

Deno.test('live : cadre du même site, mêmes contrôles que la page, copie fixe nettoyée', () => {
  const v = base();
  v.html = v.html.replace(
    '<h1>',
    '<iframe data-fd-frame="f1" src="https://ailleurs.example/" srcdoc="<b>x</b>" sandbox="" allow="camera" ' +
      'onload="fuite()" title="A > B" width="300" style="border:0"></iframe>' +
      '<iframe data-fd-frame="f9" title="non déclaré"></iframe><iframe src="/libre">x</iframe><iframe src="/ouvert"><h1>',
  );
  const r = parseLive({ ...v, frames: [cadre()] }, propre);
  assert('record' in r);
  assertEquals(
    r.record.html.match(/<iframe[^]*?<\/iframe>/g),
    ['<iframe data-fd-frame="f1" title="A > B" width="300" style="border:0"></iframe>'],
    'seul le cadre déclaré reste, sans adresse, contenu ni droit',
  );
  assert(!/<iframe(?! data-fd-frame="f1")/.test(r.record.html), 'aucune autre balise, même non fermée');
  const f = r.record.frames![0]!;
  assert(!/non\(\)/.test(f.live!.html) && f.live!.url === 'https://app.example.com/cadre');
  assertEquals(f.fixed, '<p>Copie</p>');
  assert(liveUrls(r.record).includes('https://app.example.com/cadre'));
  assertEquals(applyFlags(r.record, new Set(['https://app.example.com/cadre'])).frames, []);
});

Deno.test(
  'live : vidéo et carte admises gardées, adresse canonique, sans autre droit ; formes piégées retirées',
  () => {
    const rendu = (html: string) => {
      const v = base();
      v.html = v.html.replace('<h1>', `${html}<h1>`);
      const r = parseLive(v);
      assert('record' in r);
      return r.record.html.match(/<iframe[^]*?(?=<h1>)/)?.[0] ?? '';
    };
    const ID = 'aB3_-xYz012';
    const YT = 'https://www.youtube-nocookie.com/embed/';
    assertEquals(
      rendu(
        `<iframe width="560" src="https://www.youtube.com/embed/${ID}?start=3&amp;autoplay=1" srcdoc="<b>x</b>" ` +
          `sandbox="" allow="camera" name="top" onload="fuite()" allowfullscreen title="A > B" data-x="1">repli</iframe>`,
      ),
      `<iframe src="${YT}${ID}" width="560" title="A > B"></iframe>`,
    );
    assertEquals(
      rendu(
        '<iframe src="https://www.google.fr/maps/embed?pb=!1m2&amp;key=secret" id="m" class="c" style="border:0" height="9"></iframe>',
      ),
      '<iframe src="https://www.google.com/maps/embed?pb=!1m2" id="m" class="c" style="border:0" height="9"></iframe>',
    );
    assertEquals(
      rendu('<iframe src="https://www.youtube.com/embed/videoseries?list=PL1"></iframe>'),
      `<iframe src="${YT}"></iframe>`,
      'vidéo illisible : rien de son adresse',
    );
    for (const x of [
      `src="http://www.youtube.com/embed/${ID}"`,
      `src="https://moi@www.youtube.com/embed/${ID}"`,
      `src="https://www.youtube.com:8443/embed/${ID}"`,
      `src="https://sous.youtube.com/embed/${ID}"`,
      `src="https://ailleurs.example/" src="https://www.youtube.com/embed/${ID}"`,
      `src="https://ailleurs.example/" title="x src=https://www.youtube.com/embed/${ID}"`,
      `src='https://www.youtube.com/embed/${ID}'`,
      `/src="https://www.youtube.com/embed/${ID}"`,
      `data-src="https://www.youtube.com/embed/${ID}"`,
      `srcdoc="<iframe src=https://www.youtube.com/embed/${ID}>"`,
      'src="javascript:fuite()"',
      'src="https://app.example.com/interne"',
    ])
      assertEquals(rendu(`<iframe ${x}></iframe>`), '', x);
    assertEquals(
      rendu(
        '<iframe src="https://maps.google.com/maps?q=Lyon&amp;hl=fr&amp;z=9&amp;output=embed" width="9" name="n"></iframe>',
      ),
      '<iframe src="https://www.google.com/maps?q=Lyon&amp;z=9&amp;output=embed" width="9"></iframe>',
      'ancienne forme de Google Maps',
    );
    assertEquals(rendu('<iframe src="https://maps.google.com/maps?q=Lyon"></iframe>'), '');
    assertEquals(
      rendu(
        `<iframe src="https://www.youtube.com/embed/${ID}" aria-hidden="true" tabindex="-1" width="9"></iframe>`,
      ),
      `<iframe src="${YT}${ID}?autoplay=1&amp;controls=0&amp;mute=1" width="9"></iframe>`,
      'vidéo de fond : dite par son adresse canonique',
    );
    // Balise non fermée : retirée, même vers une adresse admise
    assert(!/<iframe/.test(rendu(`<iframe src="https://www.youtube.com/embed/${ID}">`)));
  },
);

Deno.test('live : cadres refusés (autre site, forme, nombre, total) ; sans cadre, la clé est absente', () => {
  const avec = (...frames: unknown[]) => parseLive({ ...base(), frames }, propre);
  assertEquals(avec({ ...cadre(), url: 'https://ailleurs.example/x' }), { error: 'BAD_REQUEST' });
  assertEquals(avec({ ...cadre(), id: 'x' }), { error: 'BAD_REQUEST' });
  assertEquals(avec(cadre(), cadre()), { error: 'BAD_REQUEST' });
  assertEquals(avec({ id: 'f1', live: cadre().live }), { error: 'BAD_REQUEST' });
  assertEquals(avec(...Array.from({ length: 11 }, (_, i) => ({ ...cadre(), id: `f${i}` }))), {
    error: 'TOO_BIG',
  });
  // Total commun : 6 cadres de 3 Mo de scripts dépassent 15 Mo
  const lourd = (i: number) => ({
    ...cadre(),
    id: `f${i}`,
    live: { ...cadre().live, scripts: [{ ...cadre().live.scripts[0], code: 'x'.repeat(LIVE_MAX.script) }] },
  });
  assertEquals(avec(...[1, 2, 3, 4, 5, 6].map(lourd)), { error: 'TOO_BIG' });
  const sans = parseLive(base());
  assert('record' in sans && !('frames' in sans.record));
  // Cadre rempli par un script : sa copie fixe seule ; une copie qui n'est pas inerte est écartée
  const el = parseLive({ ...base(), frames: [{ id: 'f1', el: 'texte_ifr', fixed: '<p>a</p>' }] }, propre);
  assert('record' in el && el.record.frames![0]!.el === 'texte_ifr');
  const rejet = parseLive({ ...base(), frames: [{ id: 'f1', el: 'x', fixed: '<p>a</p>' }] }, () => null);
  assert('record' in rejet && !rejet.record.frames);
});

// ───────────────────────── Blocs de données ─────────────────────────

Deno.test('live : bloc de données JSON gardé à sa place, tout script déguisé retiré', () => {
  const v = base();
  v.html = v.html.replace(
    '<h1>',
    '<script type="application/json" data-name="loader-params">{"aliasMap":{"intl-tel-input":"lib!intl-tel-input"}}</script>' +
      '<script type="Application/JSON">{}</script><script type="application/json" src="/x.js">{}</script>' +
      '<script type="application/json">fuite()</script><h1>',
  );
  const r = parseLive(v);
  assert('record' in r);
  assertEquals(
    r.record.html.match(/<script(?! data-fd-script)[^]*?<\/script>/g),
    [
      '<script type="application/json" data-name="loader-params">{"aliasMap":{"intl-tel-input":"lib!intl-tel-input"}}</script>',
    ],
    'configuration intacte, rien d’autre',
  );
  assert(!/fuite/.test(r.record.html));
  assert(/data-fd-script="s1"/.test(r.record.html), 'les marques des scripts restent');
});

Deno.test('live : même règle des blocs de données que le lecteur', () => {
  const attrs = [
    '',
    ' type="application/json"',
    ' type="application/ld+json" id="a" onload="x()"',
    ' type="Application/JSON"',
    ' type="application/json;charset=utf-8"',
    ' type="module" type="application/json"',
    ' type="application/json" src="a.js"',
    ' type=application/json',
  ];
  for (const a of attrs)
    for (const t of ['{"a":"</b>"}', 'x()', '', '12345678901234567890'])
      assertEquals(dataBlock(a, t), lecteur(a, t), `${a} ${t}`);
});

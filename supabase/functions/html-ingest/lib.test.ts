import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { inert, sanitizeCss, sanitizePage } from './lib.ts';
import marques from '../../../packages/core/src/testing/marques-video.json' with { type: 'json' };

Deno.test('retire scripts, cadres, gestionnaires, URL dangereuses et saisies', () => {
  const out = sanitizePage(`<!doctype html><html><head><base href="https://evil.example/">
    <meta http-equiv="refresh" content="0;url=https://evil.example"><link rel="stylesheet" href="x.css">
    <script>alert(1)</script><style>@import url(x.css); .a{color:red;width:expression(alert(1))}</style></head>
    <body onload="x()"><img src="a.png" onerror="x()"><a href="javascript:alert(1)">a</a><a href="https://acme.example/ok" target="_blank">b</a>
    <iframe src="https://tiers.example"></iframe><object data="x"></object><embed src="x">
    <form action="/send" method="post"><input name="n" value="Camille"><input type="password" value="secret">
    <input type="submit" value="Envoyer"><textarea>notes</textarea><select><option selected>Paris</option></select></form>
    <div style="background:url(javascript:alert(1))">x</div><img src="data:text/html,<script>alert(1)</script>">
    <img src="data:image/webp;base64,AAAA"><svg><a href="javascript:x()"><set attributeName="href" to="javascript:x()"/></a></svg>
    <noscript><img src=x></noscript><SCRIPT SRC=//evil.example></SCRIPT></body></html>`);
  assert(inert(out), out);
  for (const bad of [
    /<script/i,
    /<iframe/i,
    /<object/i,
    /<embed/i,
    /<base/i,
    /<link/i,
    /<noscript/i,
    /http-equiv/i,
    /onload|onerror/i,
    /expression\(/i,
    /@import/i,
    /Camille|secret|notes/,
    /data:text\/html/,
    /target=/,
  ])
    assert(!bad.test(out), `${bad} : ${out}`);
  assertMatch(out, /^<!doctype html>/);
  assertMatch(out, /href="https:\/\/acme\.example\/ok"/);
  assertMatch(out, /value="Envoyer"/);
  // 20/12 : l'état affiché de la liste est gardé
  assertMatch(out, /<option selected[^>]*>Paris/);
  assertMatch(out, /data:image\/webp;base64,AAAA/);
  assertMatch(out, /\.a\{color:red;/);
});

Deno.test('20/12 : état affiché gardé (checked, selected), données tapées retirées (value, textarea)', () => {
  const out = sanitizePage(
    `<form><input type="checkbox" name="a" value="oui" checked onclick="x()"><input type="radio" name="t" value="clair" checked>
    <input type="radio" name="t" value="sombre"><input type="text" value="Camille"><input type="password" value="secret">
    <textarea onfocus="x()">notes</textarea><select onchange="x()"><option>Standard</option><option selected>Clair</option></select></form>
    <script>alert(1)</script>`,
  );
  assertMatch(out, /<input type="checkbox" name="a" checked/);
  assertMatch(out, /<input type="radio" name="t" checked/);
  assertEquals(out.match(/ checked/g)?.length, 2);
  assertMatch(out, /<option>Standard<\/option><option selected[^>]*>Clair/);
  for (const bad of [/Camille|secret|notes/, /value="oui"|value="clair"/, /\son\w+=/i, /<script/i])
    assert(!bad.test(out), `${bad} : ${out}`);
});

Deno.test('L21 : data-fd-scroll gardé avec deux entiers positifs, retiré sinon (et sur html ou body)', () => {
  const zone = (v: string) => sanitizePage(`<div data-fd-scroll="${v}">x</div>`);
  for (const v of ['480,0', '0,1200']) assert(zone(v).includes(`<div data-fd-scroll="${v}">`), v);
  for (const v of ['480', '-1,0', '1.5,0', '480, 0', '480,0,0', '12345678,0', 'javascript:x'])
    assert(!zone(v).includes('data-fd-scroll'), v);
  const page = sanitizePage('<html data-fd-scroll="5,0"><body data-fd-scroll="5,0"><p>x</p></body></html>');
  assert(!page.includes('data-fd-scroll'), page);
});

Deno.test('garde le texte, les styles et la structure', () => {
  const out = sanitizePage(
    '<main class="kpi"><b class="value" style="color:#a3195b">312</b> dossiers</main>',
  );
  assertMatch(out, /<main class="kpi"><b class="value" style="color:#a3195b">312<\/b> dossiers<\/main>/);
});

Deno.test('CSS sans @import ni exécution', () => {
  assertEquals(
    sanitizeCss('@import url(x.css); a{behavior:url(x.htc);color:red} b{background:url("javascript:x")}'),
    ' a{;color:red} b{background:url()}',
  );
});

// ===== L49 P1 : réglage « Captures HTML » =====
import { captureVerdict, pageHost } from './lib.ts';

// Même règle que public.html_capture_allows (mode domaines : app.example.com et *.outils.example)
const rule = (mode: 'allowed' | 'domains' | 'disabled') => (host: string) =>
  Promise.resolve(
    mode === 'disabled'
      ? 'HTML_CAPTURE_DISABLED'
      : mode === 'domains' &&
          !(host === 'app.example.com' || (host.endsWith('.outils.example') && host !== 'outils.example'))
        ? 'HTML_CAPTURE_DOMAIN'
        : 'ok',
  );

Deno.test('L49 : désactivées, toute page est refusée', async () => {
  assertEquals(await captureVerdict('https://app.example.com/a', rule('disabled')), 'HTML_CAPTURE_DISABLED');
});

Deno.test('L49 : domaines, hors liste refusé, dans la liste accepté', async () => {
  assertEquals(
    await captureVerdict('https://crm.partenaire.example/x', rule('domains')),
    'HTML_CAPTURE_DOMAIN',
  );
  assertEquals(await captureVerdict('https://app.example.com/x?y=1', rule('domains')), 'ok');
  assertEquals(await captureVerdict('https://a.outils.example/', rule('domains')), 'ok');
});

Deno.test('L49 : seule l’adresse de la page compte, jamais un en-tête trafiqué', async () => {
  // La requête porte des en-têtes qui prétendent venir d'un domaine autorisé : ils ne sont jamais lus
  const req = new Request('https://fonction.example/html-ingest', {
    method: 'POST',
    headers: {
      origin: 'https://app.example.com',
      referer: 'https://app.example.com/page',
      'x-forwarded-host': 'app.example.com',
      host: 'app.example.com',
    },
  });
  assertEquals(req.headers.get('origin'), 'https://app.example.com');
  assertEquals(
    await captureVerdict('https://crm.partenaire.example/x', rule('domains')),
    'HTML_CAPTURE_DOMAIN',
  );
  // Hôte trompeur dans l'adresse : l'hôte réel est lu par l'analyseur d'URL
  assertEquals(pageHost('https://app.example.com@crm.partenaire.example/'), 'crm.partenaire.example');
  assertEquals(pageHost('https://APP.Example.com/'), 'app.example.com');
});

Deno.test('L49 : adresse absente ou non http(s) refusée', async () => {
  for (const u of [
    undefined,
    '',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'pas une url',
    'x'.repeat(2001),
  ])
    assertEquals(await captureVerdict(u, rule('allowed')), 'BAD_URL');
});

// ===== L49 P2 : compteurs du rapport (même page et mêmes chiffres que packages/core/src/htmlSanitize.test.ts) =====
import { countSecurity, mergeSecurity } from './security.ts';

const SECURITY_PAGE = `<html><head><base href="https://evil.example/"><meta http-equiv="refresh" content="0"><link rel="stylesheet" href="x.css">
<script>alert(1)</script><style>@import url(x.css); .a{width:expression(alert(1))}</style></head>
<body onload="x()"><img src="a.png" onerror="x()" onclick="y()"><a href="javascript:alert(1)">a</a>
<a href="https://app.example.com/ok">interne</a><a href="https://aide.app.example.com/doc">sous-domaine</a>
<a href="https://docs.tiers.example/guide">externe 1</a><a href="http://autre.example/">externe 2</a><a href="mailto:x@example.com">m</a>
<iframe src="https://tiers.example" onload="z()"></iframe><object data="x"><param name="a"></object><embed src="x">
<form action="/send" method="post"><input name="n" value="Camille"><button formaction="/x">b</button></form><form><input></form>
<div style="background:url(javascript:alert(1))">x</div><img src="data:text/html,x"><iframe srcdoc="<p>x</p>"></iframe>
<svg><a href="javascript:x()"><set attributeName="href" to="javascript:x()"/></a></svg><noscript><script>x()</script></noscript></body></html>`;

Deno.test('compteurs identiques à ceux de l’extension sur la page de test', () => {
  assertEquals(countSecurity(SECURITY_PAGE, 'https://app.example.com/dossiers'), {
    scripts: 4,
    handlers: 3,
    frames: 4,
    forms: 1,
    externalLinks: 2,
    piiReplaced: 0,
    other: 9,
  });
});

Deno.test('page déjà nettoyée : plus rien à compter, sauf les liens externes', () => {
  const page = sanitizePage(SECURITY_PAGE);
  const c = countSecurity(page, 'https://app.example.com/dossiers');
  assertEquals(
    { ...c, externalLinks: 0 },
    {
      scripts: 0,
      handlers: 0,
      frames: 0,
      forms: 0,
      externalLinks: 0,
      piiReplaced: 0,
      other: 0,
    },
  );
  assertEquals(c.externalLinks, 2);
});

Deno.test('compteurs déclarés : le plus grand des deux, valeurs illisibles ignorées', () => {
  const server = { scripts: 1, handlers: 0, frames: 0, forms: 0, externalLinks: 2, piiReplaced: 0, other: 0 };
  assertEquals(
    mergeSecurity(server, {
      scripts: 0,
      handlers: 5,
      frames: -1,
      forms: 1.5,
      piiReplaced: 3,
      other: '9',
      x: 7,
    }),
    { scripts: 1, handlers: 5, frames: 0, forms: 0, externalLinks: 2, piiReplaced: 3, other: 0 },
  );
  assertEquals(mergeSecurity(server, null), server);
});

// ===== L49 P3 : liens externes désactivés par défaut =====
Deno.test(
  'liens vers un autre domaine : désactivés, adresse gardée ; internes et sous-domaines intacts',
  () => {
    const out = sanitizePage(
      `<a href="https://app.example.com/a">i</a><a href="https://aide.app.example.com/b">s</a>
     <a href="https://docs.tiers.example/guide">e</a><a href="/relatif">r</a>
     <span data-tc-ext="on" data-tc-href="https://evil.example/">x</span>`,
      'https://app.example.com/dossiers',
    );
    assertMatch(out, /href="https:\/\/app\.example\.com\/a"/);
    assertMatch(out, /href="https:\/\/aide\.app\.example\.com\/b"/);
    assertMatch(out, /href="\/relatif"/);
    assertMatch(out, /<a data-tc-href="https:\/\/docs\.tiers\.example\/guide" data-tc-ext="off">e<\/a>/);
    assert(!/href="https:\/\/docs\.tiers/.test(out.replace(/data-tc-href/g, '')), out);
    assert(!/evil\.example|data-tc-ext="on"/.test(out), 'marques de la page reçue retirées');
  },
);

// ===== L49 P4 : lien signalé par Safe Browsing =====
import { pageUrls } from './security.ts';

Deno.test('lien signalé : bloqué (jamais autorisable), interne ou externe ; image signalée sans src', () => {
  const bad = 'https://testsafebrowsing.appspot.com/s/malware.html';
  const html = `<a href="${bad}">piège</a><a href="https://app.example.com/x">ok</a><img src="${bad}">`;
  assertEquals(pageUrls(html, 'https://app.example.com/'), [bad, 'https://app.example.com/x']);
  const out = sanitizePage(html, 'https://app.example.com/', new Set([bad]));
  assertMatch(out, /<a data-tc-href="https:\/\/testsafebrowsing[^"]*" data-tc-ext="blocked">piège<\/a>/);
  assertMatch(out, /href="https:\/\/app\.example\.com\/x"/);
  assert(!/<img[^>]*src=/.test(out), out);
});

// L49 : suffixes publics (tldts), même règle que le cœur
import { isExternal } from './security.ts';
Deno.test('gouv.fr : deux ministères sont deux sites', () => {
  assert(isExternal('https://www.service-public.gouv.fr/', 'https://travail-emploi.gouv.fr/a'));
  assert(!isExternal('https://aide.travail-emploi.gouv.fr/x', 'https://travail-emploi.gouv.fr/a'));
  assert(isExternal('https://autre.co.uk/', 'https://acme.co.uk/'));
});

Deno.test('marque d’une vidéo : mêmes cas que le nettoyage de l’extension, et résultat inerte', () => {
  for (const { nom, html, attendu } of marques) {
    const passe = (h: string) => sanitizePage(`<html><body>${h}</body></html>`, 'https://site.example/page');
    const out = passe(html);
    const corps = (h: string) =>
      /<body>([\s\S]*)<\/body>/
        .exec(h)![1]!
        .replace('<iframe data-tc-video ', '<iframe data-tc-video="" ')
        .replace('<iframe data-tc-video>', '<iframe data-tc-video="">');
    assertEquals(corps(out), attendu, nom);
    assertEquals(corps(passe(corps(out))), attendu, `${nom} : second passage`);
    assert(inert(out), `${nom} : inerte`);
  }
});

Deno.test('garde-fou : seul un cadre vide et marqué passe', () => {
  const page = (h: string) => `<!doctype html>\n<html><body>${h}</body></html>`;
  assert(inert(page('<iframe data-tc-video="" class="a" style="border:0" width="5"></iframe>')));
  for (const x of [
    '<iframe></iframe>',
    '<iframe data-tc-video="" src="https://tiers.example/"></iframe>',
    '<iframe data-tc-video="" srcdoc="x"></iframe>',
    '<iframe data-tc-video="">x</iframe>',
    '<iframe data-tc-video="" class="a">',
    '<IFRAME data-tc-video="" name="n"></IFRAME>',
  ])
    assert(!inert(page(x)), x);
});

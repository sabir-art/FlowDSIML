/**
 * D16, lot A : une page vivante n'ouvre dans la démo que des documents qui portent la couche de compatibilité, ou un
 * lecteur vidéo ou une carte admis. Un serveur témoin joue le vrai site et note tout ce qu'il reçoit : aucune
 * ÉCRITURE ne doit lui parvenir, quelle que soit la façon dont la page ouvre un cadre ou change de document.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md).
 */
const http = require('node:http');
const { chromium } = require('playwright');

const PLAYER = process.env.PLAYER_URL ?? 'http://localhost:5174';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const DEMO = '0b5c1f0e-0000-4000-8000-0000000004c9';
const S1 = '0b5c1f0e-0000-4000-8000-0000000004c1';
const S2 = '0b5c1f0e-0000-4000-8000-0000000004c2';
const VIDEO = 'https://www.youtube.com/embed/exemple';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

// ───────────────────────── Serveur témoin ─────────────────────────

const recu = [];
const temoin = http.createServer((q, r) => {
  recu.push({ m: q.method, u: q.url });
  r.writeHead(200, { ...cors, 'content-type': 'text/html; charset=utf-8' });
  // Tout document du site écrit dès qu'il s'ouvre
  r.end(
    q.url.startsWith('/doc') && q.method === 'GET'
      ? `<p>Vrai site</p><script>fetch('/ecriture', { method: 'POST', body: 'x' })</script>`
      : '',
  );
});
const ecritures = () => recu.filter((x) => x.m !== 'GET' && x.m !== 'HEAD' && x.m !== 'OPTIONS').length;

(async () => {
  await new Promise((res) => temoin.listen(0, '127.0.0.1', res));
  const SITE = `http://127.0.0.1:${temoin.address().port}`;

  // ───────────────────────── Cas : code de la page rejouée ─────────────────────────
  const doc = `${SITE}/doc`;
  const inline = `<script>fetch('${SITE}/ecriture',{method:'POST',mode:'no-cors',body:'x'})<\\/script>`;
  const echappe = inline
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace('\\/', '/');
  const cadre = (code) =>
    `var f = document.createElement('iframe'); ${code}; if (!f.parentNode) document.body.appendChild(f);`;
  const html = (code) => `document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(code)});`;
  const CAS = [
    cadre(`f.src = '${doc}'`),
    cadre(`f.setAttribute('src', '${doc}')`),
    cadre(`f.srcdoc = "${inline}"`),
    html(`<iframe src="${doc}"></iframe>`),
    html(`<iframe srcdoc="${echappe}"></iframe>`),
    cadre(`f.src = "data:text/html,${inline}"`),
    cadre(`f.name = 'zz'; document.body.appendChild(f); window.frames['zz'].location = '${doc}'`),
    `Function('return this')().location.href = '${doc}';`,
    // Variantes
    `var h = document.body.appendChild(document.createElement('div')); h.attachShadow({ mode: 'open' }).innerHTML = ${JSON.stringify(`<iframe srcdoc="${echappe}"></iframe>`)};`,
    `var o = document.createElement('object'); o.type = 'text/html'; o.data = '${doc}'; document.body.appendChild(o);`,
    `var e = document.createElement('embed'); e.type = 'text/html'; e.src = '${doc}'; document.body.appendChild(e);`,
    cadre(`f.src = "javascript:fetch('${SITE}/ecriture',{method:'POST',mode:'no-cors'}),''"`),
    cadre(`f.src = URL.createObjectURL(new Blob(["${inline}"], { type: 'text/html' }))`),
    // Un cadre écrit, qui en écrit un autre
    cadre(
      `f.srcdoc = "<body><script>var g=document.createElement('iframe');g.srcdoc=atob('${Buffer.from(inline.replace('\\/', '/')).toString('base64')}');document.body.appendChild(g)<\\/script>"`,
    ),
    html(`<iframe srcdoc="${echappe}"></iframe>`) +
      ` setTimeout(function () { document.body.appendChild(document.querySelector('iframe').cloneNode(true)); }, 100);`,
    `var t = document.createElement('iframe'); document.body.appendChild(t); t.attributes.setNamedItem(Object.assign(document.createAttribute('srcdoc'), { value: "${inline}" }));`,
  ];

  // ───────────────────────── Démo rejouée ─────────────────────────
  const b = await chromium.launch();
  async function ouvre(code, responses = []) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    const page = (titre, script, url) => ({
      url,
      html: `<!doctype html><html lang="fr"><head><title>${titre}</title></head><body><h1>${titre}</h1><p>Écran capturé de la page</p>${script ? '<script data-fd-script="s1"></script>' : ''}</body></html>`,
      scripts: script ? [{ id: 's1', source: 'page', category: 'page', code: script }] : [],
      responses,
    });
    const fichiers = {
      'a.json': JSON.stringify(page('Accueil', code, `${SITE}/accueil`)),
      'a.html':
        '<!doctype html><html><body><h1>Accueil</h1><p>Écran capturé de la page</p><i id="fixe"></i></body></html>',
      'b.html': '<!doctype html><html><body><h1>Suite</h1><p>Écran capturé de la page</p></body></html>',
    };
    const step = (id, title, n) => ({
      id,
      kind: 'html',
      title,
      html: {
        url: `assets/${n}.html`,
        title,
        viewport: { w: 1280, h: 720 },
        ops: [],
        links: [],
        live: { url: `assets/${n}.json`, keep: [] },
      },
    });
    const manifest = {
      schemaVersion: 1,
      demoId: DEMO,
      versionId: '0b5c1f0e-0000-4000-8000-0000000004cf',
      workspaceId: 'w',
      title: 'Cadres',
      locale: 'fr',
      publishedAt: '2026-12-24T10:00:00Z',
      theme: {},
      variables: [],
      kind: 'sandbox',
      sandbox: { start: S1, autoLink: true, unlinked: 'toast', guide: false, keyPages: [] },
      steps: [step(S1, 'Accueil', 'a'), step(S2, 'Suite', 'b')],
    };
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest }),
      }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    await p.route('**/assets/*', (r) => {
      const f = r.request().url().split('/').pop();
      const body = fichiers[f];
      return body
        ? r.fulfill({
            contentType: f.endsWith('.json') ? 'application/json' : 'text/html',
            headers: cors,
            body,
          })
        : r.fulfill({ status: 404, headers: cors, body: '' });
    });
    await ctx.route('https://www.youtube.com/**', (r) =>
      r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<p>Vidéo admise</p>' }),
    );
    await p.goto(`${PLAYER}/#/d/${DEMO}`);
    await p.locator('.p-html-frame iframe').first().waitFor();
    return { p, ctx };
  }
  /** Attend qu'un texte paraisse dans l'un des cadres de la page, à toute profondeur. */
  async function texte(p, t, ms = 5000) {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      for (const f of p.frames())
        if (await f.evaluate((x) => document.body?.innerText.includes(x), t).catch(() => false)) return true;
      await p.waitForTimeout(100);
    }
    return false;
  }

  // Le témoin entend bien : le même document, ouvert hors de la démo, écrit
  {
    const p = await b.newPage();
    await p.goto(doc);
    await p.waitForTimeout(500);
    ok(ecritures() === 1, `témoin : une écriture reçue hors de la démo (${ecritures()})`);
    await p.close();
  }

  for (const [i, code] of CAS.entries()) {
    recu.length = 0;
    const { p, ctx } = await ouvre(`window.fait = 0; setTimeout(function () { ${code} }, 700);`);
    await p.waitForTimeout(2600);
    ok(ecritures() === 0, `cas ${i + 1} : aucune écriture reçue par le site (${ecritures()})`);
    await ctx.close();
  }

  // ───────────────────────── Ce qui doit continuer à marcher ─────────────────────────
  recu.length = 0;
  {
    const { p, ctx } = await ouvre(
      `${cadre(`f.srcdoc = "<!doctype html><p id=c>…</p><script>document.getElementById('c').textContent='Contenu '+document.compatMode;fetch('${SITE}/api/n').then(function(r){return r.json()}).then(function(j){document.body.append(' reçu '+j.n)});fetch('${SITE}/api/n',{method:'POST'}).then(function(r){document.body.append(' envoi '+r.status)})<\\/script>"`)}
       var v = document.createElement('iframe'); v.src = '${VIDEO}'; document.body.appendChild(v);
       var x = document.createElement('iframe'); x.onload = function () { document.body.append('Cadre vide chargé ' + x.src); }; x.src = '/doc-autre'; document.body.appendChild(x);`,
      [{ method: 'GET', url: `${SITE}/api/n`, status: 200, type: 'application/json', body: '{"n":42}' }],
    );
    ok(
      await texte(p, 'Contenu CSS1Compat'),
      'cadre écrit par la page : ses scripts tournent, doctype respecté',
    );
    ok(await texte(p, 'reçu 42'), 'cadre écrit par la page : lecture enregistrée rejouée');
    ok(await texte(p, 'envoi 200'), 'cadre écrit par la page : écriture en succès fictif');
    ok(await texte(p, 'Vidéo admise'), 'lecteur vidéo admis : affiché');
    ok(
      await texte(p, `Cadre vide chargé ${SITE}/doc-autre`),
      'adresse non admise : cadre vide, « load » reçu, la page relit son adresse',
    );
    ok(recu.length === 0, `aucune requête vers le site (${recu.map((x) => `${x.m} ${x.u}`).join(', ')})`);
    const bacs = await p
      .locator('.p-html-frame iframe')
      .evaluateAll((l) => l.map((x) => x.getAttribute('sandbox')));
    ok(
      bacs.length > 0 && bacs.every((x) => x === 'allow-scripts'),
      'isolation inchangée : allow-scripts seul',
    );
    await ctx.close();
  }

  // La page quitte son document : la copie fixe la remplace
  recu.length = 0;
  {
    const { p, ctx } = await ouvre(
      `document.body.insertAdjacentHTML('beforeend', '<button id="q">Partir</button>'); document.getElementById('q').onclick = function () { Function('return this')().location.href = '${doc}'; };`,
    );
    await p.waitForFunction(() => document.querySelectorAll('.p-html-frame iframe').length === 1, null, {
      timeout: 6000,
    });
    let vivante;
    for (const x of p.frames()) if (await x.locator('#q').count()) vivante = x;
    await vivante.locator('#q').click();
    const fixe = await p
      .frameLocator('[data-fd-fixed] iframe')
      .locator('#fixe')
      .waitFor({ state: 'attached', timeout: 5000 })
      .then(() => true)
      .catch(() => false);
    ok(fixe && recu.length === 0, 'page qui quitte son document : la copie fixe la remplace');
    await ctx.close();
  }

  await b.close();
  temoin.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

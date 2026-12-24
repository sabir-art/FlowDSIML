/**
 * D16, lot A : une page vivante n'ouvre dans la démo que des documents qui portent la couche de compatibilité, ou un
 * lecteur vidéo ou une carte admis. Un serveur témoin joue le vrai site et note tout ce qu'il reçoit : aucune
 * ÉCRITURE ne doit lui parvenir, quelle que soit la façon dont la page ouvre un cadre ou change de document.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Relance locale : WIDTH=390, THEME=dark, SHOTS_DIR=dossier.
 */
const http = require('node:http');
const { moteur, ouvre, texte, cors } = require('./vivant-demo.cjs');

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
    `var d = document.createElement('object'); d.type = 'text/html'; d.data = "data:text/html,${inline}"; document.body.appendChild(d);`,
    html(`<object type="text/html" data="${doc}"></object><embed type="text/html" src="${doc}">`),
  ];

  // ───────────────────────── Démo rejouée ─────────────────────────
  const b = await moteur.launch();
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
    const { p, ctx } = await ouvre(b, SITE, `window.fait = 0; setTimeout(function () { ${code} }, 700);`);
    await p.waitForTimeout(2600);
    ok(ecritures() === 0, `cas ${i + 1} : aucune écriture reçue par le site (${ecritures()})`);
    await ctx.close();
  }

  // ───────────────────────── Ce qui doit continuer à marcher ─────────────────────────
  recu.length = 0;
  {
    const { p, ctx } = await ouvre(
      b,
      SITE,
      `${cadre(`f.srcdoc = "<!doctype html><p id=c>…</p><script>document.getElementById('c').textContent='Contenu '+document.compatMode;fetch('${SITE}/api/n').then(function(r){return r.json()}).then(function(j){document.body.append(' reçu '+j.n)});fetch('${SITE}/api/n',{method:'POST'}).then(function(r){document.body.append(' envoi '+r.status)})<\\/script>"`)}
       var v = document.createElement('iframe'); v.src = '${VIDEO}'; document.body.appendChild(v);
       var x = document.createElement('iframe'); x.onload = function () { document.body.append('Cadre vide chargé ' + x.src); }; x.src = '/doc-autre'; document.body.appendChild(x);`,
      {
        responses: [
          { method: 'GET', url: `${SITE}/api/n`, status: 200, type: 'application/json', body: '{"n":42}' },
        ],
      },
    );
    // Détails écrits seulement si la vidéo manque (un navigateur peut refuser autrement)
    const demandes = [];
    const dits = [];
    p.on('request', (r) => r.url().includes('youtube') && demandes.push(`${r.method()} ${r.url()}`));
    p.on(
      'requestfailed',
      (r) => r.url().includes('youtube') && demandes.push(`échec ${r.failure()?.errorText}`),
    );
    p.on('console', (m) => dits.push(m.text().slice(0, 300)));
    ok(
      await texte(p, 'Contenu CSS1Compat'),
      'cadre écrit par la page : ses scripts tournent, doctype respecté',
    );
    ok(await texte(p, 'reçu 42'), 'cadre écrit par la page : lecture enregistrée rejouée');
    ok(await texte(p, 'envoi 200'), 'cadre écrit par la page : écriture en succès fictif');
    const video = await texte(p, 'Vidéo admise');
    ok(video, 'lecteur vidéo admis : affiché');
    if (!video)
      console.log(
        `  demandes : ${demandes.join(' ')}\n  cadres : ${p
          .frames()
          .map((f) => f.url().slice(0, 80))
          .join(' ')}\n  console : ${dits.join(' | ')}`,
      );
    ok(
      await texte(p, `Cadre vide chargé ${SITE}/doc-autre`),
      'adresse non admise : « load » reçu, la page relit son adresse',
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

  // ───────────────────────── Ce que voit le visiteur (spec vivant-cadres) ─────────────────────────
  {
    const { p, ctx } = await ouvre(
      b,
      SITE,
      `[[400, 200], [200, 120], [1, 1]].forEach(function (d, i) { var f = document.createElement('iframe'); f.id = 'e' + i; f.width = d[0]; f.height = d[1]; f.src = '${doc}'; document.body.appendChild(f); });`,
    );
    await p.waitForFunction(() => document.querySelectorAll('.p-html-frame iframe').length === 1, null, {
      timeout: 6000,
    });
    const vu = [];
    for (const f of p.frames()) {
      if (!(await f.locator('#e0').count())) continue;
      for (const n of [0, 1, 2]) {
        const c = await (await f.$(`#e${n}`)).contentFrame();
        vu.push(
          await c.evaluate(() => {
            const t = document.querySelector('span').getBoundingClientRect();
            return {
              corps: getComputedStyle(document.body).display !== 'none',
              texte: t.width > 40,
              titre: document.title,
              langue: document.documentElement.lang,
              liens: document.querySelectorAll('a, button, script').length,
            };
          }),
        );
      }
    }
    const TITRE = 'Contenu externe non affiché dans la démo';
    ok(vu[0]?.corps && vu[0].texte, 'cadre non admis de 400 × 200 : encart avec son texte');
    ok(vu[1]?.corps && !vu[1].texte, 'cadre de 200 × 120 : icône seule');
    ok(vu[2] && !vu[2].corps, 'cadre de 1 × 1 : rien');
    ok(
      vu.length === 3 && vu.every((x) => x.titre === TITRE && x.langue === 'fr' && x.liens === 0),
      'encart : titre et langue pour les lecteurs d’écran, ni lien ni script',
    );
    if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/vivant-encart.png` });
    await ctx.close();
  }

  // La page quitte son document : la copie fixe la remplace
  recu.length = 0;
  {
    const { p, ctx } = await ouvre(
      b,
      SITE,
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
    const avis = p.locator('.p-html-toast');
    const texteAvis = (await avis.innerText()).replace(/[\u00a0\u202f]/g, ' ');
    ok(
      texteAvis === 'Ce lien mène hors de la démo. La page reste affichée telle qu’à la capture.' &&
        (await avis.getAttribute('role')) === 'status',
      `le visiteur est prévenu (« ${texteAvis} »)`,
    );
    if (process.env.SHOTS_DIR) await p.screenshot({ path: `${process.env.SHOTS_DIR}/vivant-sortie.png` });
    await p.waitForTimeout(6500);
    ok((await avis.innerText()) === '', 'l’avis disparaît après 6 s');
    // VC-01 : le compteur tient sur une ligne, à côté de « Zones cliquables » ou au-dessus
    const lignes = await p.locator('.p-html-key').evaluate((e) => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size;
    });
    ok(lignes === 1, `« Pages clés vues » sur une seule ligne (${lignes})`);
    ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      'aucun débordement en largeur',
    );
    await ctx.close();
  }

  await b.close();
  temoin.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

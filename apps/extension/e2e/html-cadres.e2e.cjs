/**
 * L20 (docs/tech/vivant-scripts-et-cadres.md §3.2) : les cadres (iframes) du MÊME site sont gardés dans
 * l'enregistrement vivant (`frames: [{ id, url?, el?, live?, fixed? }]`). Site fictif servi par le test, avec
 * quatre cadres : un écrit dans la page, un créé par un script avec une adresse, un créé vide puis rempli par un
 * script (comme un éditeur de texte), et un d'un autre site. Attendu, dans ce qui est ENVOYÉ :
 *  1. le cadre écrit garde sa place sous la marque `data-fd-frame`, sans `src` ni autre attribut à risque ;
 *  2. il part avec son enregistrement vivant (document, scripts, réponses) et sa copie fixe en repli ;
 *  3. le cadre créé par un script part avec son adresse, sans marque ;
 *  4. le cadre rempli par un script part en copie fixe seule, retrouvé par l'attribut `id` de l'élément ;
 *  5. le cadre d'un autre site ne part pas ;
 *  6. les données personnelles sont remplacées dans les cadres comme dans la page (vivant et fixe) ;
 *  7. réglage éteint (le paquet tant que le lecteur n'est pas en ligne) : aucun champ `frames`, aucun cadre.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1). Le réglage est allumé par l'essai (`fd.e2e.liveFrames`).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
const MAIL = 'camille.durand@acme.example';
// Ports libres choisis au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
let AUTRE = '';
const page = (body) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Essai</title></head><body style="font-family:sans-serif;padding:16px">${body}</body></html>`;
const autre = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(page('<p>Publicité d’ailleurs</p>'));
});
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/cadre.js') {
    res.writeHead(200, { 'content-type': 'application/javascript' });
    return res.end('document.getElementById("b").onclick = function () { this.textContent = "Compté"; };');
  }
  if (u.pathname === '/donnees.json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ total: 12, email: MAIL }));
  }
  res.writeHead(200, { 'content-type': 'text/html' });
  if (u.pathname === '/cadre')
    return res.end(
      page(
        `<p id="c">Cadre écrit</p><p>Contact : ${MAIL}</p><button id="b">Compter</button><script src="/cadre.js"></script>` +
          `<script>fetch('/donnees.json').then(function (r) { return r.json(); }).then(function (d) { document.getElementById('c').textContent = 'Cadre écrit : ' + d.total; });</script>`,
      ),
    );
  if (u.pathname === '/graph') return res.end(page('<p>Graphique 42</p><script>window.g = 1;</script>'));
  if (u.pathname === '/app')
    return res.end(
      page(
        `<h1>Tableau de bord</h1>` +
          `<iframe id="g" class="bloc" title="Graphique" src="/cadre" width="400" height="200" sandbox="allow-scripts allow-same-origin"></iframe>` +
          `<iframe src="${AUTRE}/pub" width="200" height="100"></iframe><div id="zone"></div>` +
          `<script>
             var f = document.createElement('iframe'); f.src = '/graph?v=2'; f.width = 300; f.height = 150;
             document.getElementById('zone').appendChild(f);
             var t = document.createElement('iframe'); t.id = 'texte_ifr'; t.width = 300; t.height = 120;
             document.body.appendChild(t);
             t.contentDocument.open();
             t.contentDocument.write('<body><p>Écrivez ici. Relecture : ${MAIL}</p></body>');
             t.contentDocument.close();
           </script>`,
      ),
    );
  res.end(
    page('<h1>Accueil</h1><p><a id="ouvrir" href="/app" style="font-size:20px">Ouvrir l’application</a></p>'),
  );
});
const journal = async () => (await fetch('http://localhost:54400/__log')).json();

/** Une capture HTML : accueil, clic vers l'application, envoi. Rend l'enregistrement vivant de l'application. */
async function capturer(cadres) {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`);
  const debut = (await journal()).length;
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      if (a.cadres) await chrome.storage.session.set({ 'fd.e2e.liveFrames': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Application',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId, cadres },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n) => {
    const fin = Date.now() + 30000;
    while (Date.now() < fin && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  await attendre(1);
  await page.click('#ouvrir');
  await page.getByText('Tableau de bord').waitFor({ timeout: 30000 });
  const pages = await attendre(2);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.click('#send');
  const limite = Date.now() + 40000;
  let vivant = null;
  while (Date.now() < limite && !vivant) {
    vivant =
      (await journal())
        .slice(debut)
        .filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.live)
        .map((l) => l.live)
        .find((l) => String(l.url).endsWith('/app')) ?? null;
    if (!vivant) await new Promise((r) => setTimeout(r, 300));
  }
  await ctx.close();
  return { pages, vivant };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  await new Promise((r) => autre.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  AUTRE = `http://127.0.0.1:${autre.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });

  // ===== Réglage allumé =====
  const a = await capturer(true);
  const live = a.vivant ?? {};
  const frames = Array.isArray(live.frames) ? live.frames : [];
  ok(!!a.vivant, `la page part avec son enregistrement vivant (${a.pages} pages copiées)`);
  const doc = String(live.html ?? '');
  const cadres = doc.match(/<iframe[^>]*>/g) ?? [];
  ok(
    cadres.length === 1 &&
      /data-fd-frame="f1"/.test(cadres[0]) &&
      /id="g"/.test(cadres[0]) &&
      /title="Graphique"/.test(cadres[0]) &&
      !/\b(src|srcdoc|sandbox|allow)=/.test(cadres[0]),
    `le cadre écrit garde sa place sous sa marque, sans src ni sandbox ; les autres cadres sont retirés (${cadres.join(' ')})`,
  );
  const f1 = frames.find((f) => f.id === 'f1') ?? {};
  ok(
    f1.url === `${SITE}/cadre` &&
      /Cadre écrit/.test(f1.live?.html ?? '') &&
      (f1.live?.scripts ?? []).some((s) => s.source === `${SITE}/cadre.js`) &&
      (f1.live?.responses ?? []).some((r) => r.url === `${SITE}/donnees.json`),
    `cadre écrit : son adresse, son document, son script et sa réponse (${f1.url}, ${(f1.live?.scripts ?? []).length} scripts, ${(f1.live?.responses ?? []).length} réponse)`,
  );
  ok(
    /^<!doctype html>/.test(f1.fixed ?? '') &&
      /Cadre écrit : 12/.test(f1.fixed) &&
      !/<script/i.test(f1.fixed),
    'cadre écrit : sa copie fixe en repli, document complet sans script, dans l’état affiché',
  );
  const fg = frames.find((f) => f.url === `${SITE}/graph?v=2`) ?? {};
  ok(
    /Graphique 42/.test(fg.live?.html ?? '') &&
      /Graphique 42/.test(fg.fixed ?? '') &&
      !doc.includes(`"${fg.id}"`),
    `cadre créé par un script : gardé par son adresse, sans marque dans la page (${fg.id})`,
  );
  const ft = frames.find((f) => f.el === 'texte_ifr') ?? {};
  ok(
    !ft.live && !ft.url && /Écrivez ici/.test(ft.fixed ?? '') && !/<script/i.test(ft.fixed ?? ''),
    `cadre rempli par un script : copie fixe seule, retrouvé par l’attribut id (${ft.id}, ${Object.keys(ft).sort().join(', ')})`,
  );
  const tout = JSON.stringify(live);
  ok(
    frames.length === 3 &&
      frames.every((f) => /^f\d{1,2}$/.test(f.id)) &&
      !tout.includes('Publicité') &&
      !tout.includes(AUTRE),
    `le cadre d’un autre site ne part pas : ${frames.length} cadres, rien de l’autre site`,
  );
  ok(
    !tout.includes(MAIL) && frames.every((f) => !f.live || !('frames' in f.live)),
    'données personnelles remplacées dans les cadres, vivant et fixe ; un seul niveau de cadres',
  );

  // ===== Réglage éteint : comme avant =====
  const b = await capturer(false);
  ok(
    !!b.vivant && !('frames' in b.vivant) && !/<iframe/i.test(b.vivant.html ?? ''),
    `réglage éteint : aucun champ « frames », aucun cadre dans le document (${b.vivant ? Object.keys(b.vivant).sort().join(', ') : 'rien'})`,
  );
  site.close();
  autre.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

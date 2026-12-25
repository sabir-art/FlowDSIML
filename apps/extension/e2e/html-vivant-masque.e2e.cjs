/**
 * Sécurité (décision du chef, 25 décembre) : une valeur masquée dans la copie fixe ne doit pas redevenir lisible
 * dans la page vivante. L'enregistrement vivant ne réécrit pas les fichiers de code du site ; si une valeur
 * masquée s'y trouve, il ne part pas pour cette page, et l'étape le dit (`html_meta.liveSkip: 'masked'`). Site
 * fictif servi par le test. Trois pages :
 *  - A : un tableau « Nom », rempli par un fichier de code du site qui contient le nom ;
 *  - B : n'affiche pas ce nom, mais un de ses fichiers de code le contient sous forme échappée ;
 *  - C : rien de masqué nulle part.
 * Attendu, dans ce qui est ENVOYÉ :
 *  1. le nom est masqué dans la copie fixe de A ;
 *  2. A et B partent sans enregistrement vivant, avec la marque sur leur étape ; C part avec le sien ;
 *  3. le nom ne figure dans aucune demande envoyée, et la marque ne dit ni la valeur ni le fichier ;
 *  4. si l'auteur garde le nom (« Garder »), les trois enregistrements partent ;
 *  5. si la base ne connaît pas encore la marque et refuse l'étape, l'étape repart sans elle : rien n'est perdu.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
const NOM = 'Camille Durand';
const page = (titre, corps) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title></head><body style="font-family:sans-serif;padding:16px"><h1>${titre}</h1>${corps}</body></html>`;
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const js = (code) => {
    res.writeHead(200, { 'content-type': 'application/javascript' });
    res.end(code);
  };
  // Fichiers de code du site : l'enregistrement vivant les garde tels quels
  if (u.pathname === '/a.js') return js(`document.getElementById('n').textContent = ${JSON.stringify(NOM)};`);
  if (u.pathname === '/b.js') return js('window.dernierClient = "Camille\\u0020Dur\\x61nd";');
  if (u.pathname === '/c.js') return js('window.pret = true;');
  res.writeHead(200, { 'content-type': 'text/html' });
  if (u.pathname === '/b')
    return res.end(
      page(
        'Factures',
        '<p>Aucune facture.</p><a id="vers-c" href="/c">Réglages</a><script src="/b.js"></script>',
      ),
    );
  if (u.pathname === '/c')
    return res.end(
      page(
        'Réglages',
        '<p>Langue : français.</p>' +
          // Comme sur une vraie page de connexion : un bouton, puis une phrase d'interface. Le bouton n'est pas un
          // libellé, la phrase n'est pas une donnée personnelle
          '<div><button type="button">Login</button></div><div><p>Forgot your password?</p></div>' +
          '<script src="/c.js"></script>',
      ),
    );
  res.end(
    page(
      'Clients',
      '<table><thead><tr><th>Nom</th><th>Ville</th></tr></thead><tbody><tr><td id="n"></td><td>Lyon</td></tr></tbody></table>' +
        '<a id="vers-b" href="/b">Factures</a><script src="/a.js"></script>',
    ),
  );
});
const journal = async () => (await fetch('http://localhost:54400/__log')).json();

/** Une capture HTML des trois pages, puis l'envoi. `garder` : l'auteur garde la donnée repérée. */
async function capturer(garder, baseAncienne = false) {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  // Base pas encore à jour : elle refuse une étape qui porte la marque, comme le ferait sa contrainte
  let refus = 0;
  if (baseAncienne)
    await ctx.route('**/rest/v1/steps**', (route) => {
      const q = route.request();
      if (q.method() !== 'POST' || !/"liveSkip"/.test(q.postData() ?? '')) return route.fallback();
      refus += 1;
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          code: '23514',
          message: 'new row for relation "steps" violates check constraint "steps_html_ok"',
        }),
      });
    });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`);
  const debut = (await journal()).length;
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Clients',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n, ms = 30000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  await attendre(1);
  await page.click('#vers-b');
  await page.getByText('Aucune facture').waitFor({ timeout: 30000 });
  await attendre(2);
  await page.click('#vers-c');
  await page.getByText('Langue').waitFor({ timeout: 30000 });
  const pages = await attendre(3);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  if (garder) {
    // « Garder » la donnée repérée : l'auteur choisit de la montrer
    await review.getByRole('button', { name: 'Voir : Données personnelles remplacées' }).click();
    await review
      .getByRole('button', { name: /^Garder : Nom/ })
      .first()
      .click({ timeout: 10000 });
    await review.waitForTimeout(400);
  }
  await review.click('#send');
  const limite = Date.now() + 40000;
  let envois = [];
  const etapes = () => envois.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps') && l.body);
  while (Date.now() < limite && etapes().length < 3) {
    envois = (await journal()).slice(debut);
    if (etapes().length < 3) await new Promise((r) => setTimeout(r, 300));
  }
  await new Promise((r) => setTimeout(r, 1500));
  envois = (await journal()).slice(debut);
  await ctx.close();
  const lignes = etapes().flatMap((l) => {
    const b = JSON.parse(l.body);
    return Array.isArray(b) ? b : [b];
  });
  const de = (fin) => lignes.find((x) => String(x.page_url ?? x.html_meta?.url ?? '').endsWith(fin));
  return {
    pages,
    copies: envois
      .filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.html)
      .map((l) => String(l.html)),
    vivants: envois
      .filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.live)
      .map((l) => String(l.live.url)),
    a: de('/'),
    b: de('/b'),
    c: de('/c'),
    tout: JSON.stringify(envois),
    refus,
  };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });

  // ===== Le nom est masqué =====
  const r = await capturer(false);
  const copieA = r.copies.find((h) => h.includes('Clients')) ?? '';
  ok(
    r.pages === 3 && r.copies.length === 3 && !!copieA && !copieA.includes(NOM),
    `trois pages envoyées, le nom est masqué dans la copie fixe (${r.pages} étapes, ${r.copies.length} copies)`,
  );
  ok(
    r.a?.html_meta?.liveSkip === 'masked' && r.a?.html_live_path == null,
    `page A (le nom est dans un fichier de code du site) : pas d’enregistrement vivant, étape marquée (${JSON.stringify({ liveSkip: r.a?.html_meta?.liveSkip, chemin: r.a?.html_live_path ?? null })})`,
  );
  ok(
    r.b?.html_meta?.liveSkip === 'masked' && r.b?.html_live_path == null,
    `page B (nom d’une autre page, sous forme échappée dans son code) : pas d’enregistrement vivant, étape marquée (${JSON.stringify({ liveSkip: r.b?.html_meta?.liveSkip, chemin: r.b?.html_live_path ?? null })})`,
  );
  ok(
    r.c?.html_meta?.liveSkip === undefined &&
      !!r.c?.html_live_path &&
      r.vivants.length === 1 &&
      r.vivants[0].endsWith('/c'),
    `page C (rien de masqué) : son enregistrement vivant part, lui seul (${JSON.stringify({ vivants: r.vivants.map((u) => new URL(u).pathname), chemin: !!r.c?.html_live_path })})`,
  );
  ok(
    !r.tout.includes(NOM) &&
      !/Dur\\+x61nd/.test(r.tout) &&
      !/a\.js|b\.js/.test(JSON.stringify([r.a?.html_meta, r.b?.html_meta])),
    'rien ne sort : ni le nom (brut ou échappé) dans aucune demande, ni le fichier dans la marque',
  );

  const copieC = r.copies.find((h) => h.includes('<h1>Réglages')) ?? '';
  ok(
    copieC.includes('Forgot your password?'),
    `phrase d’interface après un bouton : elle n’est pas prise pour une donnée personnelle (${(/<p[^>]*>[^<]*\?<\/p>/.exec(copieC) ?? ['absente'])[0]})`,
  );

  // ===== L'auteur garde le nom : les enregistrements partent =====
  const g = await capturer(true);
  ok(
    (g.copies.find((h) => h.includes('Clients')) ?? '').includes(NOM),
    'nom gardé par l’auteur : il est dans la copie fixe',
  );
  ok(
    g.vivants.length === 3 &&
      [g.a, g.b, g.c].every((x) => x?.html_meta?.liveSkip === undefined && !!x?.html_live_path),
    `nom gardé par l’auteur : les trois enregistrements vivants partent, sans marque (${g.vivants.length} envoyés)`,
  );
  // ===== Base pas encore à jour : la capture n'est pas perdue =====
  const v = await capturer(false, true);
  ok(
    v.refus === 2 &&
      [v.a, v.b].every((x) => !!x && x.html_meta?.liveSkip === undefined && x.html_live_path == null) &&
      !!v.c?.html_live_path &&
      v.vivants.length === 1,
    `base qui refuse la marque : les pages A et B repartent sans elle, en copie fixe, rien n’est perdu (${v.refus} refus, ${[v.a, v.b, v.c].filter(Boolean).length} étapes créées, ${v.vivants.length} enregistrement vivant)`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

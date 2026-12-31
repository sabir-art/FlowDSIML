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
 *  5. masqué ici, lisible en clair ailleurs (pages D et E) : la page où le nom est masqué reste en copie fixe ; une
 *     autre page, où il est en clair, garde son enregistrement vivant, sans réécriture ;
 *  6. si la base ne connaît pas encore la marque et refuse l'étape, l'étape repart sans elle : rien n'est perdu.
 *  7. (0.4.31) la vérification dit pourquoi ces pages resteront fixes, et la ligne disparaît quand l'auteur garde
 *     le nom ; le fichier de code de B est chargé comme module ; page F : si la cause est une image floutée, la
 *     ligne le dit, sans invitation à « Garder ».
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
const AUTRE = 'Inès Müller';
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
  // Parcours « masqué ici, en clair ailleurs » : le même nom est dans le code des deux pages
  if (u.pathname === '/d.js')
    return js(`document.getElementById('n').textContent = ${JSON.stringify(AUTRE)};`);
  if (u.pathname === '/e.js') return js(`window.responsable = ${JSON.stringify(AUTRE)};`);
  res.writeHead(200, { 'content-type': 'text/html' });
  // D : le nom est masqué dans le tableau (colonne « Nom ») et lisible en clair dans le titre de la même page
  if (u.pathname === '/d')
    return res.end(
      page(
        'Équipe',
        `<h2>Bienvenue dans l’équipe de ${AUTRE}</h2><table><thead><tr><th>Nom</th><th>Ville</th></tr></thead><tbody><tr><td id="n"></td><td>Nantes</td></tr></tbody></table>` +
          '<a id="vers-e" href="/e">Contact</a><script src="/d.js"></script>',
      ),
    );
  // E : le nom n'y est pas masqué, il est lisible en clair
  if (u.pathname === '/e')
    return res.end(
      page('Contact', `<p>Responsable du site, ${AUTRE} vous répond.</p><script src="/e.js"></script>`),
    );
  if (u.pathname === '/b')
    return res.end(
      page(
        'Factures',
        // 0.4.31 : fichier de code chargé comme module, cas d'une application à page unique (essai du 27/12)
        '<p>Aucune facture.</p><a id="vers-c" href="/c">Réglages</a><script type="module" src="/b.js"></script>',
      ),
    );
  // F (0.4.31) : le nom est écrit dans la page, à côté d'une image ; masqué, il floute aussi l'image de sa case
  if (u.pathname === '/f')
    return res.end(
      page(
        'Annuaire',
        `<table><thead><tr><th>Nom</th><th>Ville</th></tr></thead><tbody><tr><td><svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#369"/></svg> ${NOM}</td><td>Lille</td></tr></tbody></table><script src="/c.js"></script>`,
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
async function capturer(garder, baseAncienne = false, parcours = 'abc') {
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
  await page.goto(`${SITE}/${parcours === 'abc' ? '' : parcours === 'img' ? 'f' : 'd'}`);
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
  let pages;
  if (parcours === 'seul' || parcours === 'img') pages = await attendre(1);
  else if (parcours === 'de') {
    await page.click('#vers-e');
    await page.getByText('vous répond').waitFor({ timeout: 30000 });
    pages = await attendre(2);
  } else {
    await page.click('#vers-b');
    await page.getByText('Aucune facture').waitFor({ timeout: 30000 });
    await attendre(2);
    await page.click('#vers-c');
    await page.getByText('Langue').waitFor({ timeout: 30000 });
    pages = await attendre(3);
  }
  const attendues = parcours === 'seul' || parcours === 'img' ? 1 : parcours === 'de' ? 2 : 3;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  // Tout ce que la case des scripts a montré, du premier affichage à l'envoi (pas de texte provisoire faux)
  await review
    .evaluate(() => {
      const lire = () => {
        const x = document.querySelectorAll('#sumbar .xs')[1];
        const t = x && !x.classList.contains('xs--wait') ? x.innerText.replace(/\s+/g, ' ').trim() : '';
        window.__cases = window.__cases ?? [];
        // Revue du 31/12 (X2-04) : pendant le calcul, la case montre un squelette de chargement, pas une case blanche
        const sk = document.querySelector('#sumbar .xs--wait .xs-skel');
        if (x && x.classList.contains('xs--wait'))
          window.__squelette =
            (window.__squelette ?? true) &&
            !!sk &&
            sk.getClientRects().length > 0 &&
            getComputedStyle(sk).visibility === 'visible';
        if (window.__cases.at(-1) !== t) window.__cases.push(t);
      };
      lire();
      new MutationObserver(lire).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    })
    .catch(() => {});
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
  // Bilan : la case des scripts dit pour combien de pages ils seront rejoués (texte UX du 25/12)
  const scripts = await review
    .waitForFunction(
      (attendu) => {
        const t =
          [...document.querySelectorAll('#sumbar .xs')].map((x) =>
            x.innerText.replace(/\s+/g, ' ').trim(),
          )[1] ?? '';
        return attendu.test(t) ? t : null;
      },
      // 0.4.29 : « gardés : la démo essaiera de rejouer la page… » (spec extension-spa-0428-retours, P1-1)
      garder ? /gardés : la démo essaiera de rejouer/ : /sur \d|telles qu/,
      { timeout: 15000 },
    )
    .then((h) => h.jsonValue())
    .catch(async () =>
      review.evaluate(
        () =>
          [...document.querySelectorAll('#sumbar .xs')].map((x) =>
            x.innerText.replace(/\s+/g, ' ').trim(),
          )[1] ?? '',
      ),
    );
  const cases = await review.evaluate(() => window.__cases ?? []);
  const squelette = await review.evaluate(() => ({
    pendant: window.__squelette ?? null,
    apres: document.querySelectorAll('#sumbar .xs-skel').length,
  }));
  // 0.4.31 : la ligne qui dit pourquoi des pages ne seront pas rejouées (vide si elle est cachée)
  const lire = (id) =>
    review.evaluate((i) => {
      const l = document.getElementById(i);
      return !l || l.hidden ? '' : l.textContent.replace(/\s+/g, ' ').trim();
    }, id);
  const ligne = await lire('live-masked');
  const ligneImage = await lire('live-blurred');
  await review.click('#send');
  const limite = Date.now() + 40000;
  let envois = [];
  const etapes = () => envois.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps') && l.body);
  while (Date.now() < limite && etapes().length < attendues) {
    envois = (await journal()).slice(debut);
    if (etapes().length < attendues) await new Promise((r) => setTimeout(r, 300));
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
    d: de('/d'),
    e: de('/e'),
    vivantsEntiers: envois
      .filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.live)
      .map((l) => l.live),
    tout: JSON.stringify(envois),
    refus,
    scripts,
    cases,
    squelette,
    ligne,
    ligneImage,
    f: de('/f'),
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

  ok(
    /^(1 script gardé|\d+ scripts gardés) pour 1 page sur 3 : les autres s’afficheront telles qu’à la capture$/.test(
      r.scripts,
    ),
    `bilan : les scripts ne sont annoncés que pour la page qui garde sa version vivante (${r.scripts})`,
  );

  ok(
    r.ligne ===
      '2 pages ne seront pas rejouées : des données masquées resteraient lisibles dans le code du site. Elles s’afficheront telles qu’à la capture. Si ces données sont fictives, « Garder » permet de les rejouer.',
    `vérification : une ligne dit pourquoi deux pages resteront fixes, et que « Garder » les rend rejouables (${r.ligne})`,
  );

  // ===== L'auteur garde le nom : les enregistrements partent =====
  const g = await capturer(true);
  ok(g.ligne === '', `nom gardé par l’auteur : la ligne n’est plus affichée (${g.ligne || 'cachée'})`);
  ok(
    (g.copies.find((h) => h.includes('Clients')) ?? '').includes(NOM),
    'nom gardé par l’auteur : il est dans la copie fixe',
  );
  ok(
    g.vivants.length === 3 &&
      [g.a, g.b, g.c].every((x) => x?.html_meta?.liveSkip === undefined && !!x?.html_live_path),
    `nom gardé par l’auteur : les trois enregistrements vivants partent, sans marque (${g.vivants.length} envoyés)`,
  );
  // ===== Masqué ici, lisible en clair ailleurs (décision du chef du 25 décembre) =====
  const m = await capturer(false, false, 'de');
  const copieD = m.copies.find((h) => h.includes('<h1>Équipe')) ?? '';
  const vivantE = m.vivantsEntiers.find((l) => String(l.url).endsWith('/e'));
  ok(
    m.pages === 2 && /<td[^>]*>(?!Inès)[^<]*<\/td>/.test(copieD) && copieD.includes(`équipe de ${AUTRE}`),
    'page D : le nom est masqué dans le tableau et lisible en clair dans le titre de la même page',
  );
  ok(
    m.d?.html_meta?.liveSkip === 'masked' && m.d?.html_live_path == null,
    `page D (où le nom est masqué) : toujours en copie fixe, même si le nom est lisible ailleurs (${JSON.stringify({ liveSkip: m.d?.html_meta?.liveSkip, chemin: m.d?.html_live_path ?? null })})`,
  );
  ok(
    m.e?.html_meta?.liveSkip === undefined && !!m.e?.html_live_path && m.vivants.length === 1,
    `page E (le nom y est en clair, et dans son code) : elle garde son enregistrement vivant (${JSON.stringify({ liveSkip: m.e?.html_meta?.liveSkip, vivants: m.vivants.map((u) => new URL(u).pathname) })})`,
  );
  ok(
    !!vivantE && String(vivantE.html).includes(`${AUTRE} vous répond`),
    'page E : son enregistrement n’est pas réécrit, le nom déjà visible reste écrit tel quel',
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
  ok(
    /gardés : la démo essaiera de rejouer la page\. Si elle ne redémarre pas, elle s’affichera telle qu’à la capture\.$/.test(
      g.scripts,
    ),
    `bilan, toutes les pages vivantes : le texte habituel (${g.scripts})`,
  );
  ok(
    /^(1 script gardé|\d+ scripts gardés) pour 1 page sur 2 : les autres s’afficheront telles qu’à la capture$/.test(
      m.scripts,
    ),
    `bilan, masqué ici et en clair ailleurs : une page sur deux (${m.scripts})`,
  );
  // ===== Aucune page ne garde sa version vivante =====
  const u = await capturer(false, false, 'seul');
  ok(
    u.pages === 1 && u.d?.html_meta?.liveSkip === 'masked' && u.vivants.length === 0,
    `une seule page, où le nom est masqué : aucun enregistrement vivant ne part (${u.vivants.length})`,
  );
  ok(
    /^0 script les pages s’afficheront telles qu’à la capture$/.test(u.scripts),
    `bilan, aucune page vivante : « les pages s’afficheront telles qu’à la capture » (${u.scripts})`,
  );
  const vus = [u, r, m].filter((x) => x.squelette.pendant !== null);
  ok(
    vus.length >= 1 &&
      vus.every((x) => x.squelette.pendant === true) &&
      [u, r, m].every((x) => x.squelette.apres === 0),
    `bilan : pendant le calcul, la case montre un squelette de chargement ; après, il n’y en a plus (${JSON.stringify([u, r, m].map((x) => x.squelette))})`,
  );
  ok(
    [u, r, m].every((x) => x.cases.every((t) => !/rejou/.test(t))),
    `bilan : avant la fin du calcul, la case ne dit rien ; jamais « rejouer » si ce n’est pas vrai (${JSON.stringify(u.cases)})`,
  );
  // ===== Image floutée (0.4.31) : autre cause, autre phrase, sans invitation à « Garder » =====
  const i = await capturer(false, false, 'img');
  ok(
    i.pages === 1 && i.f?.html_meta?.liveSkip === 'masked' && i.vivants.length === 0,
    `page F (image floutée avec le nom) : pas d’enregistrement vivant, étape marquée (${JSON.stringify({ liveSkip: i.f?.html_meta?.liveSkip, vivants: i.vivants.length })})`,
  );
  ok(
    i.ligneImage ===
      '1 page ne sera pas rejouée : une image floutée y resterait nette. Elle s’affichera telle qu’à la capture.' &&
      i.ligne === '',
    `vérification : la ligne parle de l’image floutée, pas de « Garder » (${i.ligneImage || 'cachée'} / ${i.ligne || 'cachée'})`,
  );
  ok(
    r.ligneImage === '' && !('liveSkipImage' in (i.f?.html_meta ?? {})) && !i.tout.includes('liveSkipImage'),
    'la cause n’est pas envoyée : la marque de l’étape reste « masked », rien de plus',
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

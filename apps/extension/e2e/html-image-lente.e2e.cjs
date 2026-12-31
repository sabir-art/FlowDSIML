/**
 * 0.4.34 (P1-2) : une image lente ne retient plus la copie d'une « Page interactive ». Essai du 27/12 : une image
 * que le serveur met longtemps à servir retenait la copie 27 s (15 s d'attente dans la page, puis autant par le
 * service). L'attente d'une image ou d'une police est maintenant plafonnée à 6 s ; la copie continue sans elle.
 *  1. image retenue 40 s par le serveur : la page est copiée en moins de 9 s ;
 *  2. la copie est entière (titre, texte, image rapide intégrée) ; seule l'image lente n'y est pas intégrée ;
 *  3. la feuille de style de la page est dans la copie (seules les images et les polices sont plafonnées).
 *  4. l'image non copiée garde sa place et devient une zone neutre (pixel transparent, `data-fd-missing`, texte de
 *     remplacement et taille gardés, règle de style ajoutée), dans la copie fixe comme dans la page rejouée ;
 *  5. la vérification le dit à l'auteur, sans bloquer : « 1 image n'a pas pu être copiée… ».
 * Le test sert lui-même son site. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
// L'image attend que l'affichage soit posé : prise juste après un changement de taille de la fenêtre, elle montrait
// l'en-tête une seconde fois à la place de la barre du bas (défaut de prise de vue, pas de l'écran)
const SHOT = async (p, nom) => {
  if (!process.env.SHOTS_DIR) return;
  await p.waitForTimeout(600);
  await p.screenshot({
    path: `${process.env.SHOTS_DIR}/${nom}-${process.env.THEME === 'dark' ? 'sombre' : 'clair'}.png`,
  });
};
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const attentes = [];
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/image.png') {
    // « lente » : servie tout de suite à la page (elle s'affiche), puis retenue 40 s à chaque nouvelle demande
    const lente = u.searchParams.get('k') === 'lente';
    const n = lente ? attentes.push(Date.now()) : 0;
    const t = setTimeout(
      () => {
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
        res.end(PNG);
      },
      lente && n > 1 ? 40000 : 0,
    );
    res.on('close', () => clearTimeout(t));
    return;
  }
  if (u.pathname === '/lent.css') {
    res.writeHead(200, { 'content-type': 'text/css', 'cache-control': 'no-store' });
    return res.end('.marque-de-style{margin-left:37px}');
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title>
<link rel="stylesheet" href="/lent.css"></head>
<body><h1>Catalogue</h1><p class="marque-de-style">ExempleCRM, logiciel fictif.</p>
<img id="rapide" alt="" width="40" height="40" src="/image.png?k=rapide">
<img id="lente" alt="Logo ExempleCRM" width="40" height="40" src="/image.png?k=lente"></body></html>`);
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    // Images pour la revue d'interface : SHOTS_DIR pour le dossier, THEME=dark pour le sombre
    colorScheme: process.env.THEME === 'dark' ? 'dark' : 'light',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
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
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const tabId = await popup.evaluate(
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Image lente',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  const etapes = async () =>
    (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))?.steps ?? 0;
  const attendre = async (n, ms = 15000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if ((await etapes()) >= n) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };
  const debut = Date.now();
  const copiee = await attendre(1, 30000);
  const duree = (Date.now() - debut) / 1000;
  ok(copiee && duree < 9, `image retenue 40 s : la page est copiée sans l’attendre (${duree.toFixed(1)} s)`);
  const gardee = await popup.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () =>
            res({ html: g.result[0]?.html ?? '', manquantes: g.result[0]?.missingImages ?? 0 });
        };
      }),
  );
  const copie = gardee.html;
  const src = (id) => (new RegExp(`<img[^>]*id="${id}"[^>]*>`).exec(copie) ?? [''])[0];
  ok(
    /<h1[^>]*>Catalogue<\/h1>/.test(copie) &&
      copie.includes('ExempleCRM, logiciel fictif.') &&
      /src="data:image\//.test(src('rapide')),
    `la copie est entière : titre, texte, image rapide intégrée (${src('rapide').slice(0, 60)}…)`,
  );
  const lente = src('lente');
  ok(
    /src="data:image\/gif;base64,/.test(lente) &&
      /data-fd-missing="image"/.test(lente) &&
      /alt="Logo ExempleCRM"/.test(lente) &&
      /width="40"/.test(lente) &&
      /height="40"/.test(lente),
    `l’image lente n’est pas copiée : elle garde sa place, son texte et sa taille, sans image cassée (${lente.slice(0, 130)}…)`,
  );
  ok(
    copie.includes('img[data-fd-missing]{background:rgba(127,127,127,.12)') && gardee.manquantes === 1,
    `la copie porte la règle de la zone neutre, et l’image manquante est comptée (${gardee.manquantes})`,
  );
  ok(
    copie.includes('.marque-de-style') && copie.includes('37px'),
    'la feuille de style de la page est dans la copie',
  );
  // Vérification : la ligne d'information, puis l'envoi (copie fixe et page rejouée)
  const debutEnvoi = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.waitForTimeout(800);
  await SHOT(review, 'verif-html-image-non-copiee');
  const vu = await review.evaluate(() => {
    const l = document.getElementById('images-missing');
    return {
      ligne: !l || l.hidden ? '' : l.textContent.replace(/\s+/g, ' ').trim(),
      icone: !!l?.querySelector('svg'),
      alerte: l?.getAttribute('role') === 'alert',
      envoi: !document.querySelector('#send').disabled,
      // Revue du 31/12 (X2-02) : zéro prend le singulier
      cases: [...document.querySelectorAll('#sumbar .xs dt')].map((d) =>
        d.textContent.replace(/\s+/g, ' ').trim(),
      ),
    };
  });
  ok(
    vu.cases.includes('0 script') && vu.cases.includes('0 donnée personnelle') && vu.cases.includes('1 page'),
    `bilan : zéro au singulier, « 0 script » et « 0 donnée personnelle » (${vu.cases.join(' | ')})`,
  );
  ok(
    vu.ligne ===
      '1 image n’a pas pu être copiée : elle apparaîtra comme une zone grise. Recapturez la page si elle compte pour la démo.' &&
      vu.icone &&
      !vu.alerte &&
      vu.envoi,
    `vérification : la ligne le dit à l’auteur, sans alerte, l’envoi n’est pas bloqué (${vu.ligne})`,
  );
  await review.click('#send');
  let recus = [];
  for (let i = 0; i < 100; i++) {
    recus = (await (await fetch('http://localhost:54400/__log')).json())
      .slice(debutEnvoi)
      .filter((l) => l.u.startsWith('/functions/v1/html-ingest'));
    if (recus.some((l) => l.html) && recus.some((l) => l.live)) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const fixe = String(recus.find((l) => l.html)?.html ?? '');
  const vivant = String(recus.find((l) => l.live)?.live?.html ?? '');
  const zone = (h) => /<img[^>]*data-fd-missing="image"[^>]*>/.test(h) && h.includes('img[data-fd-missing]{');
  ok(
    zone(fixe) && zone(vivant),
    `envoi : la zone neutre et sa règle sont dans la copie fixe et dans la page rejouée (fixe : ${zone(fixe)}, rejouée : ${zone(vivant)})`,
  );
  await ctx.close();
  site.closeAllConnections?.();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

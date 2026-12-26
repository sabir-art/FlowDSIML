/**
 * Poids du lecteur : le rendu des pages HTML (LazyHtmlStep) n'est demandé que par une démo qui a une page HTML.
 *  - démo d'images : jamais demandé ;
 *  - démo HTML : demandé une fois, la page s'affiche ; une coupure au premier essai est rattrapée, à une autre adresse
 *    (un navigateur peut garder en échec un module dont le chargement a échoué) ;
 *  - toujours en échec : le message d'erreur du lecteur, jamais un cadre vide.
 *  - Centre de formation et page publique : fichiers à part, demandés par leur seule adresse ; une coupure se dit et se rattrape.
 * Serveur attendu : lecteur sur 5174 (e2e/README.md). Données fictives.
 */
const { chromium } = require('playwright');
const { themedContext } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const PLAYER = process.env.PLAYER_URL ?? 'http://localhost:5174';
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const ID = '0b5c1f0e-0000-4000-8000-0000000000a1';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const step = (n, kind) => ({
  id: `0b5c1f0e-0000-4000-8000-0000000000b${n}`,
  kind,
  title: `Étape ${n}`,
  ...(kind === 'image'
    ? { image: { url: 'assets/a.png', width: 1, height: 1 } }
    : { html: { url: 'assets/a.html', title: 'Page', viewport: { w: 1280, h: 800 }, ops: [], links: [] } }),
});

(async () => {
  const b = await chromium.launch();
  /** echecs : nombre de demandes du rendu HTML coupées. */
  const ouvre = async (kinds, echecs = 0) => {
    const ctx = await themedContext(b, { viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    const demandes = [];
    await p.route(/\/HtmlStep[^/]*\.(tsx|js)/, (r) => {
      demandes.push(r.request().url());
      return demandes.length <= echecs ? r.abort() : r.continue();
    });
    const manifest = {
      schemaVersion: 1,
      demoId: ID,
      versionId: ID,
      workspaceId: 'w',
      title: 'Démo',
      locale: 'fr',
      publishedAt: '2026-12-24T10:00:00Z',
      theme: {},
      variables: [],
      kind: 'guided',
      steps: kinds.map((k, i) => step(i + 1, k)),
    };
    await p.route('**/functions/v1/open-demo', (r) =>
      r.fulfill({
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ status: 'ok', manifest }),
      }),
    );
    await p.route('**/functions/v1/track', (r) => r.fulfill({ status: 200, headers: cors, body: '{}' }));
    await p.route('**/assets/a.*', (r) =>
      r.request().url().endsWith('.html')
        ? r.fulfill({
            contentType: 'text/html',
            headers: cors,
            body: '<!doctype html><p id="t">Page affichée</p>',
          })
        : r.fulfill({
            contentType: 'image/png',
            headers: cors,
            body: Buffer.from(
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
              'base64',
            ),
          }),
    );
    await p.goto(`${PLAYER}/#/d/${ID}`);
    return { p, ctx, demandes };
  };
  const page = (p) => p.frameLocator('.p-html-frame iframe').locator('#t');

  {
    const { p, ctx, demandes } = await ouvre(['image', 'image']);
    await p.locator('.p-stage img').first().waitFor();
    await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(800);
    ok(
      demandes.length === 0,
      `démo d’images : le rendu des pages HTML n’est pas demandé (${demandes.length})`,
    );
    await ctx.close();
  }
  {
    const { p, ctx, demandes } = await ouvre(['image', 'html']);
    await p.locator('.p-stage img').first().waitFor();
    ok(await jusqua(() => demandes.length === 1), 'page HTML plus loin : son rendu est lu d’avance');
    await p.waitForTimeout(300);
    await p.keyboard.press('ArrowRight');
    await page(p).waitFor();
    ok(demandes.length === 1, 'la page s’affiche, sans nouvelle demande');
    await ctx.close();
  }
  {
    const { p, ctx, demandes } = await ouvre(['html'], 1);
    await page(p).waitFor();
    ok(demandes.length === 2, 'coupure au premier essai : la page s’affiche au second');
    ok(
      new Set(demandes).size === 2,
      `le second essai a sa propre adresse (${demandes.at(-1).split('/').pop()})`,
    );
    await ctx.close();
  }
  {
    const { p, ctx } = await ouvre(['html'], 99);
    await p.locator('.p-html-state[role="alert"]').waitFor();
    ok(
      (await p.locator('.p-html-state').innerText()).trim().length > 10,
      'toujours en échec : le message d’erreur du lecteur',
    );
    await ctx.close();
  }
  // Centre de formation et page publique : fichiers à part, jamais demandés par une démo
  const apart = async (route, coupe) => {
    const ctx = await themedContext(b, { viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    const vus = [];
    let coupes = coupe;
    await p.route(/\/(Center|PublicPage)[-.][^/]*(tsx|js)/, (r) => {
      vus.push(/(Center|PublicPage)[-.]/.exec(r.request().url())[1]);
      return coupes ? r.abort() : r.continue();
    });
    await p.route('**/functions/v1/**', (r) =>
      r.fulfill({ contentType: 'application/json', headers: cors, body: '{"status":"password_required"}' }),
    );
    await p.route('**/rest/v1/rpc/**', (r) =>
      r.fulfill({ contentType: 'application/json', headers: cors, body: 'null' }),
    );
    await p.goto(`${PLAYER}/#${route}`);
    return { p, ctx, vus, retablir: () => (coupes = false) };
  };
  for (const [nom, route, fichier] of [
    ['Centre', '/c/centre-acme', 'Center'],
    ['page publique', `/p/${ID}`, 'PublicPage'],
  ]) {
    const { p, ctx, vus } = await apart(route, false);
    await p.locator('.sk').waitFor({ state: 'detached' });
    await p.locator('h1').first().waitFor();
    ok(
      vus.length === 1 && vus[0] === fichier,
      `${nom} : son fichier seul est demandé, l’écran s’affiche (${vus})`,
    );
    await ctx.close();
  }
  {
    const { p, ctx, vus } = await apart(`/d/${ID}`, false);
    await p.locator('.sk').waitFor({ state: 'detached' });
    ok(vus.length === 0, `une démo ne demande ni le Centre ni la page publique (${vus})`);
    await ctx.close();
  }
  {
    const { p, ctx, retablir } = await apart('/c/centre-acme', true);
    await p.getByRole('heading', { name: 'Connexion impossible' }).waitFor();
    ok(true, 'Centre, fichier coupé : « Connexion impossible », jamais un écran vide');
    retablir();
    await p.getByRole('button', { name: 'Réessayer' }).click();
    await p.getByLabel('Mot de passe', { exact: true }).waitFor();
    ok(true, 'Centre, réseau revenu : « Réessayer » l’ouvre');
    await ctx.close();
  }

  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

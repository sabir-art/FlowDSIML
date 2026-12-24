/**
 * Menu ⋯ du popup, nombre de membres d'un espace juste après la connexion. À la connexion par le formulaire,
 * le popup se redessine deux fois presque en même temps (le formulaire a répondu, et la session vient d'être
 * rangée). Les deux chargements des espaces se chevauchaient et comptaient les membres dans la même liste :
 * « 2 membres » pour un espace d'un seul membre, « 6 membres » pour trois, jusqu'à la réouverture du popup.
 * Attendu : le bon nombre dès la connexion, même si la réponse du serveur tarde. Contre le faux Supabase.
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
const MOCK = 'http://localhost:54400';
const membres = (list) => fetch(`${MOCK}/__members`, { method: 'POST', body: JSON.stringify(list) });

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  for (const cas of [
    { n: 1, attendu: '1 membre · Propriétaire' },
    { n: 3, attendu: '3 membres · Propriétaire' },
  ]) {
    await membres([
      { id: '11111111-1111-1111-1111-111111111111', name: 'Acme', role: 'owner', count: cas.n },
    ]);
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html?connect=0`);
    // Le serveur met 0,6 s à compter les membres : les deux chargements se chevauchent à coup sûr
    let comptages = 0;
    await popup.route('**/rest/v1/members?select=workspace_id**', async (r) => {
      comptages += 1;
      await new Promise((f) => setTimeout(f, 600));
      await r.continue();
    });
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForTimeout(2500);
    await popup.click('#more');
    const lu = (await popup.locator('#ws-items [data-ws] small').first().innerText()).trim();
    ok(
      lu === cas.attendu,
      `juste après la connexion, espace de ${cas.n} membre(s) : « ${cas.attendu} » (lu « ${lu} », ${comptages} comptage(s) demandé(s))`,
    );
    // Popup rouvert : toujours le bon nombre
    await popup.unroute('**/rest/v1/members?select=workspace_id**');
    await popup.reload();
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForTimeout(1200);
    await popup.click('#more');
    const relu = (await popup.locator('#ws-items [data-ws] small').first().innerText()).trim();
    ok(relu === cas.attendu, `popup rouvert : « ${cas.attendu} » (lu « ${relu} »)`);
    await ctx.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  // Le faux serveur est partagé : il retrouve ses espaces par défaut
  .finally(() =>
    membres(null)
      .catch(() => undefined)
      .then(() => process.exit(process.exitCode ?? 0)),
  );

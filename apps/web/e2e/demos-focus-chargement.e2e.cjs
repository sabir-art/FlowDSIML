/**
 * Page Démos (dettes.md, 08/12) : « Nouvelle démo » ouverte pendant le chargement de la page. L'en-tête reste monté
 * du chargement jusqu'au contenu : à la fermeture (croix ou Échap), la fenêtre rend le focus à son bouton, même si le
 * contenu est arrivé entre-temps. Chargement ralenti par le test (requêtes de la page retardées de 1,5 s).
 * Faux Supabase. Usage : node e2e/demos-focus-chargement.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const how of ['croix', 'Échap']) {
    const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.route(/rest\/v1\/rpc\/(dashboard_home|workspace_onboarding)/, async (r) => {
      await new Promise((x) => setTimeout(x, 1500));
      await r.fallback();
    });
    await page.goto(`${APP}/#/demos`);
    const btn = page.getByRole('button', { name: /Nouvelle démo/ }).first();
    await btn.attendreBrut();
    // Le bouton est marqué pour vérifier que c'est le même élément après le chargement
    await btn.evaluate((e) => (e.dataset.e2eMark = '1'));
    const loading = (await page.getByText('Démo CRM', { exact: true }).count()) === 0;
    await btn.click();
    const dialog = page.locator('dialog.fd-modal[open]');
    await dialog.attendreBrut();
    // Le contenu arrive pendant que la fenêtre est ouverte
    await page.getByText('Démo CRM', { exact: true }).first().waitFor({ state: 'attached' });
    const same = (await page.locator('[data-e2e-mark="1"]').count()) === 1;
    if (how === 'croix') await dialog.locator('.fd-modal__close').click();
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog.fd-modal[open]'));
    const focus = await page.evaluate(() => ({
      mark: document.activeElement?.getAttribute('data-e2e-mark'),
      name: document.activeElement?.getAttribute('aria-label'),
    }));
    ok(
      loading && same && focus.mark === '1' && focus.name === 'Nouvelle démo',
      `${how} : fenêtre ouverte pendant le chargement, le bouton reste le même, le focus lui revient (${JSON.stringify({ loading, same, ...focus })})`,
    );
    await page.close();
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

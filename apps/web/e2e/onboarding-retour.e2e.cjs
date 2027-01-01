/**
 * Premier lancement : « Étape précédente », au style du BackButton (revue de l'interface du 31/12, L1-04).
 * Clair et sombre, 1440 et 390 px. Données fictives. Usage : [SHOTS_DIR=…] node e2e/onboarding-retour.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  for (const scheme of ['light', 'dark'])
    for (const width of [1440, 390]) {
      const ou = `${width} px, ${scheme === 'dark' ? 'sombre' : 'clair'}`;
      const page = await (
        await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' }, scheme)
      ).newPage();
      page.on('pageerror', (e) => errors.push(e.message));
      await install(page, seed());
      await page.goto(`${APP}/#/onboarding`);
      ok(
        (await page.evaluate(() => document.documentElement.dataset.theme)) === scheme,
        `${ou} : le bon thème est affiché`,
      );
      const bar = page.getByRole('progressbar', { name: 'Progression' });
      await bar.waitFor();
      const retour = page.getByRole('button', { name: 'Étape précédente', exact: true });
      ok((await retour.count()) === 0, `${ou} : pas de retour à l’étape 1`);
      await page.getByRole('button', { name: 'Continuer', exact: true }).click();
      await page.getByRole('heading', { name: 'Nommez votre espace' }).waitFor();
      await retour.waitFor();
      const m = await retour.evaluate((el) => {
        const cs = getComputedStyle(el);
        const suite = document.querySelector('.obx-actions [type="submit"]').getBoundingClientRect();
        const r = el.getBoundingClientRect();
        return {
          icone: el.querySelector('svg').getBoundingClientRect().left,
          titre: document.querySelector('h1').getBoundingClientRect().left,
          style: `${cs.fontSize}/${cs.fontWeight} ${cs.borderTopWidth} ${cs.backgroundColor}`,
          hauteur: Math.round(r.height),
          libre: suite.left - r.right,
        };
      });
      ok(
        Math.abs(m.icone - m.titre) <= 2,
        `${ou} : icône alignée sur le titre, à 2 px près (${m.icone}, ${m.titre})`,
      );
      ok(
        m.style === '14px/500 0px rgba(0, 0, 0, 0)' && m.hauteur === 32,
        `${ou} : style du BackButton (${m.style}, ${m.hauteur} px)`,
      );
      ok(m.libre >= 8, `${ou} : sur une ligne, à côté de « Continuer » (${Math.round(m.libre)} px)`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/onboarding-retour-${width}-${scheme}.png` });
      await retour.click();
      await page.getByLabel('Prénom').waitFor();
      ok(
        (await bar.getAttribute('aria-valuenow')) === '1' && (await retour.count()) === 0,
        `${ou} : ramène à l’étape 1`,
      );
      await page.context().close();
    }
  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

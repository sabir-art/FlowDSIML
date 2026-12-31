/**
 * Aperçu de l'éditeur quand le lecteur ne répond pas (spec UX du 29/12).
 *  - message sans terme technique ; « Vos modifications sont enregistrées. » seulement si rien n'est en cours d'écriture ;
 *  - « Réessayer », seul bouton, recharge l'aperçu, et lui seul ; seul le triangle a la couleur d'alerte.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/apercu-indisponible.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const MESSAGE = 'L’aperçu ne s’affiche pas. Vérifiez votre connexion, puis réessayez.';
const ENREGISTRE = 'Vos modifications sont enregistrées.';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const plain = (x) => x.replace(/\s+/g, ' ').trim();
  for (const width of [1440, 390]) {
    const s = seed();
    const page = await (
      await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' })
    ).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    // Lecteur en panne : une page vide, qui ne dit jamais « prêt »
    let panne = true;
    let charges = 0;
    await page.route('https://demos.tutoclick.example/**', (r) => {
      if (r.request().resourceType() === 'document') charges++;
      return panne ? r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }) : r.fallback();
    });
    let laisse = null;
    await page.route('**/rest/v1/steps**', async (r) => {
      if (r.request().method() === 'PATCH' && laisse) await laisse.porte;
      return r.fallback();
    });
    await page.goto(`${APP}/#/demos/${s.tables.demos[0].id}/edit`);
    const apercu =
      width > 1023
        ? page.getByRole('radio', { name: 'Aperçu', exact: true })
        : page.getByRole('button', { name: 'Voir la démo' });
    await apercu.waitFor();
    if (width > 1023) {
      // Une écriture retenue pendant que l'aperçu échoue
      const titre = (await openTool(page, 'step')).locator('#st-title');
      laisse = {};
      laisse.porte = new Promise((r) => (laisse.ouvre = r));
      await titre.fill('Titre en route');
    }
    await page.evaluate(() => (window.memePage = true));
    await apercu.click();
    const d = page.locator('dialog.preview-dialog[open]');
    const alerte = d.getByRole('alert');
    await alerte.attendreBrut({ timeout: 15000 });
    const texte = async () => plain(await alerte.locator('p').innerText());
    if (width > 1023) {
      ok(
        (await texte()) === MESSAGE,
        `écriture en cours : le texte s’arrête à « réessayez » (${await texte()})`,
      );
      laisse.ouvre();
      laisse = null;
    }
    ok(
      await jusqua(async () => (await texte()) === `${MESSAGE} ${ENREGISTRE}`),
      `${width} px, rien en cours : « Vos modifications sont enregistrées. » (${await texte()})`,
    );
    ok(!/VITE_|player/i.test(await d.innerText()), `${width} px : aucun terme technique`);
    ok(
      (await alerte.locator('button, a').allInnerTexts()).map((x) => x.trim()).join(' | ') === 'Réessayer',
      `${width} px : « Réessayer » est le seul bouton`,
    );
    const couleurs = await alerte.evaluate((el) => {
      const c = (x) => getComputedStyle(x).color;
      const b = el.querySelector('button');
      return { triangle: c(el.querySelector(':scope > svg')), icone: c(b.querySelector('svg')), texte: c(b) };
    });
    ok(
      couleurs.icone === couleurs.texte && couleurs.triangle !== couleurs.icone,
      `${width} px : seul le triangle a la couleur d’alerte (${JSON.stringify(couleurs)})`,
    );
    const boite = await alerte.evaluate(
      (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    );
    ok(boite, `${width} px : message entier dans l’aperçu`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/apercu-indisponible-${width}${sfx}.png` });
    const axe = await new AxeBuilder({ page })
      .include('.preview-error')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    ok(
      !axe.violations.length,
      `${width} px, axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`,
    );

    // « Réessayer » : le lecteur répond cette fois
    panne = false;
    const avant = charges;
    await alerte.getByRole('button', { name: 'Réessayer', exact: true }).click();
    await page.frameLocator('iframe.preview-frame').locator('.p-preview').waitFor({ timeout: 20000 });
    ok(
      (await alerte.count()) === 0 && charges === avant + 1,
      `${width} px, « Réessayer » : l’aperçu s’affiche`,
    );
    ok(
      (await page.evaluate(() => window.memePage === true)) && (await d.count()) === 1,
      `${width} px, « Réessayer » : l’éditeur n’est pas rechargé, la fenêtre reste ouverte`,
    );
    ok(
      await page.evaluate(() => document.activeElement?.classList.contains('preview-frame') ?? false),
      `${width} px, « Réessayer » : le focus passe dans l’aperçu`,
    );
    await page.context().close();
  }
  ok(!errors.length, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * ED-04 (docs/ux/audit/passage-auteur-regulier-2026-12-25) : l'Aperçu montre les mêmes valeurs que l'éditeur.
 *  - il reprend le choix du canevas (Exemples ou Valeurs par défaut), avec le même sélecteur dans son en-tête ;
 *  - en changer ne quitte pas l'étape, et l'éditeur suit ; le bandeau dit de quelles valeurs il s'agit ;
 *  - sans variable dans la démo : ni sélecteur ni mention.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/apercu-valeurs.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const open = async (texte, width = 1440) => {
    const s = seed();
    for (const h of s.tables.hotspots) h.body = texte(h.step_id);
    const page = await (
      await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' })
    ).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    await page.goto(`${APP}/#/demos/${s.tables.demos[0].id}/edit`);
    if (width > 1023) await page.locator('.canvas-frame img').waitFor();
    return page;
  };
  const page = await open((id) => `${id === 's1' ? 'Bienvenue' : 'Merci'} {{first_name|à vous}}.`);
  const canevas = page.locator('.canvas-frame');
  await jusqua(async () => /Camille/.test(await canevas.innerText()));
  await page.getByRole('radio', { name: 'Aperçu', exact: true }).click();
  const d = page.locator('dialog.preview-dialog[open]');
  const lecteur = page.frameLocator('iframe.preview-frame');
  const bandeau = lecteur.locator('.p-preview');
  await bandeau.waitFor();
  const bulle = lecteur.locator('body');
  await jusqua(async () => /Bienvenue Camille/.test(await bulle.innerText()));
  ok(/Bienvenue Camille/.test(await bulle.innerText()), 'Aperçu : « Camille », comme le canevas');
  ok(
    (await bandeau.innerText()) ===
      'Aperçu avec les valeurs d’exemple — les statistiques ne sont pas enregistrées',
    `bandeau : ${await bandeau.innerText()}`,
  );
  const choix = d.getByRole('radiogroup', { name: 'Aperçu avec' });
  ok(
    await choix.getByRole('radio', { name: 'Exemples' }).isChecked(),
    'en-tête : même sélecteur, « Exemples » choisi',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/apercu-exemples${sfx}.png` });
  const axe = await new AxeBuilder({ page })
    .include('.preview-bar')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  ok(!axe.violations.length, `axe, en-tête : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);

  // Étape suivante, puis autre choix : on y reste
  await lecteur
    .getByRole('button', { name: /Suivant/ })
    .first()
    .click();
  const avant = await bulle.innerText();
  await choix.getByRole('radio', { name: 'Valeurs par défaut' }).click();
  await jusqua(async () => /par défaut/.test(await bandeau.innerText()));
  const apres = await bulle.innerText();
  ok(!/Bienvenue/.test(apres) && !/Bienvenue/.test(avant), 'autre choix : l’Aperçu reste sur son étape');
  ok(
    (await bandeau.innerText()) ===
      'Aperçu avec les valeurs par défaut — les statistiques ne sont pas enregistrées',
    `bandeau : ${await bandeau.innerText()}`,
  );
  await d.getByRole('button', { name: 'Fermer' }).click();
  await jusqua(async () => /à vous/.test(await canevas.innerText()));
  ok(
    /à vous/.test(await canevas.innerText()),
    'retour à l’éditeur : le canevas suit le choix fait dans l’Aperçu',
  );
  await page.context().close();

  const sans = await open(() => 'Cliquez ici.');
  await sans.getByRole('radio', { name: 'Aperçu', exact: true }).click();
  const b2 = sans.frameLocator('iframe.preview-frame').locator('.p-preview');
  await b2.waitFor();
  ok(
    (await b2.innerText()) === 'Aperçu — les statistiques ne sont pas enregistrées' &&
      (await sans.locator('dialog.preview-dialog').getByRole('radiogroup').count()) === 0,
    'démo sans variable : ni sélecteur ni mention',
  );
  await sans.context().close();

  // 390 px (vue étroite) : le sélecteur, en liste déroulante, passe sur sa ligne, rien ne sort de l'en-tête
  const p = await open(() => 'Bienvenue {{first_name|à vous}}.', 390);
  await p.getByRole('button', { name: 'Voir la démo' }).click();
  await p.locator('.preview-bar').getByRole('combobox', { name: 'Aperçu avec' }).waitFor();
  const out = await p.locator('.preview-bar').evaluate((el) => {
    const r = el.getBoundingClientRect();
    return [...el.querySelectorAll('button')].filter((x) => x.getBoundingClientRect().right > r.right).length;
  });
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/apercu-390${sfx}.png` });
  ok(out === 0, `390 px : en-tête de l’Aperçu entier (${out} bouton coupé)`);
  ok(!errors.length, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

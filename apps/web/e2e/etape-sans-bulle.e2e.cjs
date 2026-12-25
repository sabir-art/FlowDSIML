/**
 * ED-03 (docs/ux/audit/passage-auteur-regulier-2026-12-25) : étape sans bulle. Données fictives.
 *  - en tête du panneau : section « Bulle », phrase et bouton « Ajouter une bulle » ;
 *  - la bulle est posée sur le clic de la capture, et son titre prend le focus ; Ctrl Z la retire ;
 *  - « Voir » de la fenêtre Publier mène à ce bouton.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/etape-sans-bulle.e2e.cjs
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
  const s = seed();
  s.tables.steps[1].element_meta = { click: { x: 300, y: 150 }, viewport: { w: 1200, h: 750 } };
  const page = await (
    await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
  ).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await install(page, s);
  await page.goto(`${APP}/#/demos/${s.tables.demos[0].id}/edit`);
  await page.getByRole('button', { name: 'Actions de l’étape 1' }).waitFor();
  const ajouter = page.getByRole('button', { name: 'Ajouter une bulle' });
  ok((await ajouter.count()) === 0, 'étape avec une bulle : pas de bouton');

  // « Voir » de la fenêtre Publier
  await page.locator('.publish-wrap button').first().click();
  const d = page.locator('dialog.gdpr-dialog[open]');
  await d.getByRole('button', { name: 'Voir l’étape 2' }).first().click();
  await page.locator('dialog.gdpr-dialog').waitFor({ state: 'hidden' });
  await ajouter.waitFor();
  await jusqua(() => page.evaluate(() => document.activeElement?.id === 'st-add-bubble'));
  ok(
    await page.evaluate(() => document.activeElement?.id === 'st-add-bubble'),
    'Publier, « Voir » : l’étape 2 s’ouvre, le focus est sur « Ajouter une bulle »',
  );
  const sections = await page.locator('.ed-tool .sec-title > span[id]').allInnerTexts();
  ok(sections[0] === 'Bulle', `la section « Bulle » est en tête (${sections.slice(0, 3).join(', ')})`);
  ok(await page.getByText('Cette étape n’a pas de bulle.').isVisible(), 'la phrase le dit');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sans-bulle${sfx}.png` });
  const axe = await new AxeBuilder({ page })
    .include('.ed-tool')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);

  const bulle = () => s.tables.hotspots.find((h) => h.step_id === 's2');
  await ajouter.click();
  await jusqua(() => !!bulle());
  const h = bulle();
  ok(
    Math.abs(h.x + h.w / 2 - 0.25) < 0.01 && Math.abs(h.y + h.h / 2 - 0.2) < 0.01,
    `bulle posée sur le clic de la capture (${h.x}, ${h.y})`,
  );
  await jusqua(() => page.evaluate(() => !!document.activeElement?.closest('.st-bubble-sec')));
  ok(
    await page.evaluate(() => !!document.activeElement?.closest('.st-bubble-sec')),
    'le focus va au titre de la bulle',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sans-bulle-ajoutee${sfx}.png` });
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('Control+z');
  await jusqua(() => !bulle());
  await ajouter.waitFor();
  ok(!bulle(), 'Ctrl Z : la bulle part, le bouton revient');

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

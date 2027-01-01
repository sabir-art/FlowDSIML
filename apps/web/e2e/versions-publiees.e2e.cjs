/**
 * VE-01 (docs/ux/audit/passage-auteur-regulier-2026-12-25) : « Versions publiées » dans le menu « … » de l'éditeur.
 *  - jamais publiée : état vide ; puis une ligne par version, la plus récente d'abord, « en ligne » sur une seule ;
 *  - brouillon modifié : ligne « Brouillon · modifications non publiées » et résumé des différences ;
 *  - « Voir » ouvre l'ancienne version dans l'Aperçu, avec son contenu d'alors et le bandeau « lecture seule » ;
 *  - l'entrée « Historique » reste à côté.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/versions-publiees.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jour } = require('./_dates.cjs');
const { jusqua } = require('./_calme.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
/** Publication de la version 1. */
const V1 = '2026-01-20T09:00:00Z';
const SHOTS = process.env.SHOTS_DIR;
const N = '[\\s\\u00a0\\u202f]';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const s = seed();
  const page = await (
    await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' })
  ).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await install(page, s);
  const demo = s.tables.demos[0];
  let chargements = 0;
  /** Relit la démo dans la base : `?n=` change, la page est rechargée. */
  const charger = async () => {
    // Une demande coupée par le changement de page resterait « en cours » pour les attentes suivantes
    await page.calme();
    await page.goto(`${APP}/?n=${++chargements}#/demos/${demo.id}/edit`);
    await page.locator('.canvas-frame img').waitFor();
  };
  const ouvrir = async () => {
    await charger();
    await page.getByRole('button', { name: 'Plus d’options' }).click();
    await page.getByRole('menuitem', { name: 'Versions publiées' }).click();
    await panneau.waitFor();
  };
  const panneau = page.locator('[data-tool-panel="versions"]');
  const publier = async () => {
    await page.getByRole('button', { name: 'Publier', exact: true }).first().click();
    const d = page.getByRole('dialog', { name: /^Publier «/ });
    await d.waitFor();
    for (const c of await d.getByRole('checkbox').all()) await c.check();
    await d.getByRole('button', { name: 'Publier', exact: true }).click();
    await page.waitForFunction(() => /published=1/.test(location.hash), null, { timeout: 20000 });
  };

  await ouvrir();
  ok(await panneau.getByText('Aucune version publiée').isVisible(), 'jamais publiée : état vide');
  await page.getByRole('button', { name: 'Plus d’options' }).click();
  ok(
    (await page.getByRole('menuitem', { name: 'Historique', exact: true }).count()) === 1 &&
      (await page.getByRole('menuitem', { name: 'Versions publiées' }).count()) === 1,
    'menu : « Historique » à côté de « Versions publiées »',
  );
  await page.keyboard.press('Escape');
  await publier();

  // Deuxième version : une bulle différente, une étape de moins, mot de passe
  const h = s.tables.hotspots.find((x) => x.step_id === 's1');
  const avant = h.title;
  h.title = 'Titre de la version 2';
  s.tables.steps = s.tables.steps.filter((x) => x.id !== 's3');
  s.tables.demo_versions[0].published_at = V1;
  s.tables.demo_versions[0].published_by = 'parti';
  await charger();
  await publier();
  await ouvrir();
  const lignes = panneau.locator('.vs-row');
  await lignes.nth(1).waitFor();
  const textes = (await lignes.allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  ok(
    textes.length === 2 &&
      /^Version 2 en ligne .* · Alice.* 2 étapes · .+ Voir Revenir à cette version$/.test(textes[0]),
    `version en ligne en tête (${textes[0]})`,
  );
  ok(
    /^Version 1 20 janv\..* · Ancien membre 3 étapes · .+ Voir Revenir à cette version$/.test(textes[1]),
    `version précédente (${textes[1]})`,
  );
  ok(
    (await panneau.locator('.vs-draft').count()) === 0,
    'brouillon identique à la version en ligne : pas de ligne « Brouillon »',
  );

  // Brouillon modifié
  h.title = 'Titre du brouillon';
  demo.updated_at = new Date(Date.now() + 60000).toISOString();
  await ouvrir();
  await panneau.locator('.vs-draft').waitFor();
  ok(
    await panneau.getByRole('heading', { name: 'Brouillon · modifications non publiées' }).isVisible(),
    'brouillon modifié : sa ligne en tête du panneau',
  );
  await panneau.getByRole('button', { name: 'Voir les différences' }).click();
  ok(
    new RegExp(`1${N}modification`).test(await panneau.locator('.publish-diff').innerText()),
    '« Voir les différences » : le résumé de la fenêtre Publier',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/versions${sfx}.png` });
  const axe = await new AxeBuilder({ page })
    .include('[data-tool-panel="versions"]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  ok(!axe.violations.length, `axe : ${axe.violations.map((v) => v.id).join(', ') || '0 violation'}`);

  // Ancienne version, en lecture seule
  const ecritures = () => s.calls.filter((c) => /PATCH|DELETE/.test(c.method)).length;
  const n0 = ecritures();
  await panneau.getByRole('button', { name: 'Voir la version 1' }).click();
  const lecteur = page.frameLocator('iframe.preview-frame');
  await lecteur.locator('.p-preview').waitFor();
  ok(
    (await lecteur.locator('.p-preview').innerText()) === `Version 1 du ${jour(V1)} · lecture seule`,
    `bandeau : ${await lecteur.locator('.p-preview').innerText()}`,
  );
  await jusqua(async () => (await lecteur.locator('body').innerText()).includes(avant));
  const vu = await lecteur.locator('body').innerText();
  ok(vu.includes(avant) && !vu.includes('Titre du brouillon'), 'le contenu est celui de la version 1');
  ok(
    await lecteur
      .locator('img')
      .first()
      .evaluate((i) => i.src.includes('/sign/published/')),
    'images de la version, par adresse signée',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/versions-apercu${sfx}.png` });
  await page.locator('dialog.preview-dialog').getByRole('button', { name: 'Fermer' }).click();
  ok(ecritures() === n0 && h.title === 'Titre du brouillon', 'le brouillon n’a pas bougé');

  // Fichier de la version introuvable
  s.storage[`published/${demo.id}/v2.json`].data = Buffer.from('{');
  await panneau.getByRole('button', { name: 'Voir la version 2' }).click();
  // Notification passagère : vue dès qu'elle paraît
  await page.getByText('Cette version n’a pas pu être ouverte.').attendreBrut();
  ok(true, 'version illisible : le message le dit');
  await page
    .locator('.ed-tool__head')
    .getByRole('button', { name: /Fermer/ })
    .click();
  await jusqua(() =>
    page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Plus d’options'),
  );
  ok(
    await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Plus d’options'),
    'panneau fermé : le focus revient au menu « … »',
  );
  ok(!errors.length, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

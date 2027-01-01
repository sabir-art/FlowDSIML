/**
 * r109 A6 (spec recette-r109/ameliorations.md) : créer une démo en un clic de moins. Fenêtre « Nouvelle démo »,
 * étape 1 sur 2 :
 *  - double clic sur une carte de type, ou Entrée sur la carte qui a le focus : étape 2, sans « Continuer » ;
 *  - « Continuer » reste là ;
 *  - le dernier type utilisé est présélectionné à l'ouverture suivante (repli : « Démo par captures ») ;
 *  - flèches haut et bas d'une carte à l'autre (radiogroup).
 * Faux Supabase. THEME=dark.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { demosPretes } = require('./_demos.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'fr-FR',
    colorScheme: THEME,
  });
  await ctx.addInitScript((th) => {
    localStorage.setItem('fd.theme', th);
    localStorage.setItem('fd.onb.open.ws-1', '0');
  }, THEME);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await install(page, seed());
  await page.goto(`${APP}/#/`);
  await demosPretes(page);

  const dlg = page.locator('dialog[open]');
  const openNew = async () => {
    await page.locator('.fd-page-header').getByRole('button', { name: 'Nouvelle démo' }).click();
    await dlg.waitFor();
  };
  const checked = () => dlg.locator('input[name="nd-type"]:checked').getAttribute('value');
  // Étape 2 : les cartes de type ont laissé place aux sources
  const step2 = () =>
    dlg
      .locator('.nd-types')
      .waitFor({ state: 'detached', timeout: 3000 })
      .then(
        () => true,
        () => false,
      );
  const close = async () => {
    await page.keyboard.press('Escape');
    await dlg.waitFor({ state: 'detached' }).catch(() => dlg.waitFor({ state: 'hidden' }));
  };

  // Sans type gardé : « Démo par captures »
  await openNew();
  ok((await checked()) === 'captures', `repli : « Démo par captures » présélectionnée (${await checked()})`);
  ok((await dlg.getByRole('button', { name: 'Continuer' }).count()) === 1, '« Continuer » reste là');

  // Flèche bas puis Entrée : étape 2 sur le type suivant
  await dlg.locator('input[name="nd-type"]:checked').focus();
  await page.keyboard.press('ArrowDown');
  const afterArrow = await checked();
  ok(afterArrow !== 'captures', `flèche bas : carte suivante (${afterArrow})`);
  await page.keyboard.press('Enter');
  ok(await step2(), `Entrée sur la carte : étape 2 (${afterArrow})`);
  await close();

  // Double clic sur « Page interactive » : étape 2
  await openNew();
  await dlg.locator('label.nd-type', { has: page.locator('input[value="html"]') }).dblclick();
  ok(await step2(), 'double clic sur « Page interactive » : étape 2');
  ok((await dlg.getByRole('heading').first().textContent()).length > 0, 'étape 2 de la démo HTML affichée');
  await close();

  // Démo vidéo deux fois de suite : présélectionnée à la seconde ouverture
  await openNew();
  await dlg.locator('label.nd-type', { has: page.locator('input[value="video"]') }).dblclick();
  ok(await step2(), 'double clic sur « Démo vidéo » : étape 2');
  await close();
  await openNew();
  ok((await checked()) === 'video', `seconde ouverture : « Démo vidéo » déjà choisie (${await checked()})`);
  await close();

  // Revue du 31/12, L2-01 : Assistance IA coupée, « Ouvrir le réglage » n'est plus coupé par le bas de la liste
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${APP}/#/`);
    await demosPretes(page);
    await page.getByRole('button', { name: 'Nouvelle démo' }).first().click();
    await dlg.waitFor();
    await dlg.locator('label.nd-type', { has: page.locator('input[value="captures"]') }).click();
    await dlg.getByRole('button', { name: 'Continuer', exact: true }).click();
    const reglage = dlg.getByRole('link', { name: 'Ouvrir le réglage' });
    await reglage.waitFor();
    await reglage.scrollIntoViewIfNeeded();
    const m = await reglage.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const l = el.closest('.nd-sources').getBoundingClientRect();
      const vu = document.elementFromPoint(r.left + r.width / 2, r.bottom - 2);
      return { lien: r.bottom, liste: l.bottom, visible: el === vu || el.contains(vu) };
    });
    ok(
      m.lien <= m.liste && m.visible,
      `${width} px : « Ouvrir le réglage » entier dans la liste (${Math.round(m.lien)} ≤ ${Math.round(m.liste)})`,
    );
    await reglage.click();
    await page.waitForURL((u) => u.hash.includes('/settings'));
    await dlg.waitFor({ state: 'detached' });
    ok(true, `${width} px : « Ouvrir le réglage » se clique`);
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();

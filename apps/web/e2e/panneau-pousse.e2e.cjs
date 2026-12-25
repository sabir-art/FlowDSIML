/**
 * ED-02 (docs/ux/audit/passage-auteur-regulier-2026-12-25) : de 1024 à 1279 px, le panneau pousse le canevas.
 *  - canevas, bulle, zoom et sélecteur d'aperçu entiers à côté du panneau ;
 *  - faute de place, la colonne des étapes se replie d'office à 48 px ; panneau fermé, elle revient ;
 *  - rouverte à la main, elle le reste ; le choix gardé dans le navigateur ne change pas tout seul.
 * Données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/panneau-pousse.e2e.cjs
 */
const { chromium } = require('playwright');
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
  for (const [vw, folded] of [
    [1024, true],
    [1180, true],
    [1200, false],
    [1279, false],
  ]) {
    const s = seed();
    const ctx = await themedContext(b, { viewport: { width: vw, height: 800 }, locale: 'fr-FR' });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, s);
    await page.goto(`${APP}/#/demos/${s.tables.demos[0].id}/edit`);
    await page.locator('.canvas-frame img').waitFor();
    await page.locator('.ed-tool').waitFor();
    const etapes = async () => Math.round((await page.locator('#etapes').boundingBox()).width);
    await jusqua(async () => ((await etapes()) === 48) === folded);
    await page.waitForTimeout(400);
    const vue = await page.evaluate(() => {
      const panel = document.querySelector('.ed-tool').getBoundingClientRect();
      const stage = document.querySelector('.ed-body > .stage').getBoundingClientRect();
      // Un point de chaque élément visible du canevas est bien au-dessus, pas sous le panneau
      const hidden = [
        ...document.querySelectorAll('.stage-head button, .var-prev-switch button, .canvas-frame'),
      ].filter((el) => el.getBoundingClientRect().right > panel.left + 1).length;
      return {
        steps: Math.round(document.querySelector('#etapes').getBoundingClientRect().width),
        canvas: Math.round(stage.width),
        over: Math.round(stage.right - panel.left),
        hidden,
        scroll: document.documentElement.scrollWidth - innerWidth,
      };
    });
    ok(
      (vue.steps === 48) === folded && vue.canvas >= 560 && vue.over <= 0 && !vue.hidden && vue.scroll <= 0,
      `${vw} px : rien sous le panneau, étapes ${folded ? 'repliées' : 'ouvertes'} (${JSON.stringify(vue)})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/pousse-${vw}${sfx}.png` });
    if (vw === 1024) {
      ok(
        !(await page.evaluate(() => JSON.parse(localStorage.getItem('fd.editor.stepscol') || '{}').closed)),
        '1024 px : le repli d’office n’est pas gardé comme un choix',
      );
      await page.getByRole('button', { name: 'Déplier les étapes' }).click();
      await jusqua(async () => (await etapes()) > 200);
      ok((await etapes()) > 200, '1024 px : colonne rouverte à la main, elle le reste');
      await page
        .locator('.ed-tool__head')
        .getByRole('button', { name: /Fermer/ })
        .click();
      await page.locator('.ed-tool').waitFor({ state: 'detached' });
      ok((await etapes()) > 200, '1024 px : panneau fermé, étapes ouvertes');
      await page.locator('.ed-rail').getByRole('button', { name: 'Étape', exact: true }).click();
      await jusqua(async () => (await etapes()) === 48);
      ok((await etapes()) === 48, '1024 px : panneau rouvert, étapes repliées de nouveau');
    }
    await ctx.close();
  }
  ok(!errors.length, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

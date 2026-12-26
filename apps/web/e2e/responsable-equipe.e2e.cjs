/**
 * Passage « responsable d'équipe » (docs/ux/audit/passage-responsable-equipe-2026-12-26). Données fictives.
 *  RE-01 : Apprenants à 390 px, une carte par apprenant : statut visible, rien ne défile de côté, tri par menu.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/responsable-equipe.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { learnersFixture } = require('./learners-data.cjs');
const { themedContext, sfx } = require('./_theme.cjs');
const { jusqua } = require('./_calme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ouvre = async (width) => {
    const s = seed();
    const ctx = await themedContext(b, { viewport: { width, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    return { p, s };
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/equipe-${nom}${sfx}.png` });
  };
  const axe = async (p, quoi) => {
    const r = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    ok(
      !r.violations.length,
      `${quoi} : axe à 0 (${r.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)})`,
    );
  };

  // ───────────────────────── RE-01 ─────────────────────────
  {
    const { p, s } = await ouvre(390);
    const f = learnersFixture();
    s.learners = f.progress;
    s.learnerDetail = f.detail;
    await p.goto(`${APP}/#/learners`);
    const cartes = p.locator('.l13-table tbody tr');
    await cartes.first().waitFor();
    const mesure = await p.evaluate(() => {
      const zone = document.querySelector('.l13-table').closest('[data-scroll-x]');
      const cache = [
        ...document.querySelectorAll('.l13-table tbody :is(.st-badge, .l13-name, .menu button, input)'),
      ]
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width === 0 || r.left < 0 || r.right > innerWidth).length;
      return {
        page: document.documentElement.scrollWidth,
        defile: zone.scrollWidth - zone.clientWidth,
        cache,
      };
    });
    ok(
      mesure.page === 390 && mesure.defile === 0,
      `RE-01 : rien ne défile de côté (${JSON.stringify(mesure)})`,
    );
    ok(mesure.cache === 0, 'RE-01 : nom, statut, menu et case visibles sur chaque carte');
    await p.locator('.l13-sort').scrollIntoViewIfNeeded();
    await axe(p, 'RE-01, cartes');
    await p.locator('.l13-sort').getByRole('button').click();
    await p.getByRole('menuitem', { name: 'Apprenant' }).click();
    let noms = [];
    const triees = await jusqua(async () => {
      noms = await p.locator('.l13-name').allTextContents();
      return noms.join() === [...noms].sort((x, y) => x.localeCompare(y, 'fr')).join();
    });
    ok(triees, `RE-01 : « Trier par » remplace les en-têtes du tableau (${noms.slice(0, 3)})`);
    await cartes.first().getByRole('checkbox').check();
    ok(await p.locator('.l13-sel').isVisible(), 'RE-01 : la case garde les actions groupées');
    await p.locator('.l13-sort').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await photo(p, 'apprenants-390');
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(', ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

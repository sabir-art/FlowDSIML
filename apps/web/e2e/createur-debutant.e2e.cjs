/**
 * Passage « créateur débutant » (docs/ux/audit/passage-createur-debutant-2026-12-26). Données fictives, 1440 px.
 *  CR-01 : après la pose d'un hotspot à la souris, ce que l'on tape est le titre de sa bulle, même si le serveur est lent.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/createur-debutant.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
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
  const ouvre = async () => {
    const s = seed();
    const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await install(p, s);
    return { p, s, demo: s.tables.demos[0] };
  };
  const photo = async (p, nom) => {
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/debutant-${nom}${sfx}.png` });
  };

  // ───────────────────────── CR-01 ─────────────────────────
  for (const lent of [0, 900]) {
    const { p, s, demo } = await ouvre();
    await p.goto(`${APP}/#/demos/${demo.id}/edit`);
    const cadre = p.locator('.canvas-frame');
    await cadre.locator('img').first().waitFor();
    await p.route('**/rest/v1/hotspots*', async (r) => {
      if (r.request().method() === 'POST') await new Promise((f) => setTimeout(f, lent));
      await r.fallback();
    });
    const nom = lent ? 'serveur lent' : 'serveur rapide';
    await p.locator('[data-tool="hotspots"]').click();
    await p.getByRole('button', { name: 'Ajouter un hotspot' }).last().click();
    const avant = s.tables.hotspots.length;
    const outil = () => p.locator('[data-tool][aria-pressed="true"], [data-tool][aria-selected="true"]').count();
    const outils = await outil();
    const c = await cadre.boundingBox();
    await p.mouse.click(c.x + c.width * 0.7, c.y + c.height * 0.7);
    const PHRASE = 'Cliquez sur Nouvel usager';
    await p.keyboard.type(PHRASE, { delay: 40 });
    const pose = () => s.tables.hotspots[avant];
    await jusqua(() => pose()?.title === PHRASE);
    ok(pose()?.title === PHRASE, `CR-01, ${nom} : la phrase tapée est le titre de la bulle (${pose()?.title})`);
    ok((await outil()) === outils, `CR-01, ${nom} : aucun outil ouvert par la frappe`);
    await photo(p, `hotspot-${lent}`);
    await p.keyboard.press('Escape');
    ok(
      await p.evaluate((id) => document.activeElement?.dataset.hotspot === id, pose()?.id),
      `CR-01, ${nom} : « Échap » rend le focus au hotspot`,
    );
    await p.context().close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(', ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

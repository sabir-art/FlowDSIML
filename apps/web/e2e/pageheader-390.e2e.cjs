/**
 * Dette du 02/12 (en-tête de page à 390 px) : sous 600 px, le titre de la page garde sa ligne entière ; le statut
 * ou le compte et les actions passent dessous, sans couper le titre ni sortir de l'écran. À 1 440 px : rien ne
 * change (une ligne de 56 px). Pages : Apprenants, Centre de formation, Démos ; Paramètres sans action.
 * Données fictives. Usage : [SHOTS_DIR=…] [THEME=dark] node e2e/pageheader-390.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const PAGES = {
  Apprenants: '/#/learners',
  'Centre de formation': '/#/center',
  Démos: '/#/',
  Équipe: '/#/settings/members',
};

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const w of [390, 1440]) {
    for (const [title, route] of Object.entries(PAGES)) {
      const ctx = await themedContext(b, { viewport: { width: w, height: 800 }, locale: 'fr-FR' });
      const p = await ctx.newPage();
      p.on('pageerror', (e) => errors.push(e.message));
      const s = seed();
      seedCenterTables(s);
      await install(p, s);
      await p.goto(`${APP}${route}`);
      await p.locator('.fd-page-header').first().waitFor();
      await p.waitForTimeout(800);
      const m = await p.evaluate(() => {
        const h = document.querySelector('.fd-page-header');
        const t = h.querySelector('.fd-page-header__title, .fd-crumb__current');
        const tr = t.getBoundingClientRect();
        const acts = h.querySelector('.fd-page-header__actions');
        const shown = [...(acts?.children ?? [])].filter(
          (c) =>
            !c.matches('.fd-page-header__sep, .fd-page-header__tools') && c.getBoundingClientRect().width > 0,
        );
        const after = h.querySelector('.fd-page-header__after');
        const right = Math.max(
          ...[...h.querySelectorAll('*')]
            .filter((e) => e.getClientRects().length)
            .map((e) => e.getBoundingClientRect().right),
        );
        return {
          text: t.textContent,
          cut: t.scrollWidth > t.clientWidth + 1,
          tw: Math.round(tr.width),
          h: Math.round(h.getBoundingClientRect().height),
          below: shown.every((c) => c.getBoundingClientRect().top >= tr.bottom - 1),
          afterBelow: after ? after.getBoundingClientRect().top >= tr.bottom - 1 : null,
          actions: shown.length,
          overflow: Math.round(right - innerWidth),
          scroll: document.documentElement.scrollWidth > innerWidth,
        };
      });
      if (w === 390) {
        ok(
          m.text === title && !m.cut && m.tw > 0 && m.overflow <= 0 && !m.scroll,
          `390 px · ${title} : titre entier, rien ne sort de l’écran (${JSON.stringify(m)})`,
        );
        if (m.actions || m.afterBelow !== null)
          ok(
            m.below && m.afterBelow !== false,
            `390 px · ${title} : statut et actions sous le titre (${JSON.stringify(m)})`,
          );
        else ok(m.h === 56, `390 px · ${title} : sans action, en-tête inchangé de 56 px (${m.h})`);
      } else {
        ok(
          m.h === 56 && m.text === title && m.overflow <= 0,
          `1440 px · ${title} : une ligne de 56 px, comme avant (${JSON.stringify(m)})`,
        );
      }
      if (SHOTS && w === 390)
        await p.screenshot({ path: `${SHOTS}/entete-${route.replace(/\W+/g, '-')}390${sfx}.png` });
      await ctx.close();
    }
  }
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

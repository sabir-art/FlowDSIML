/**
 * Test e2e r109 B3 (Z4-06) : sommaire collant des réglages du centre de formation.
 *  - à 1440 px : « Sur cette page » sous l'aperçu, 7 entrées, collant à 72 px du haut ;
 *  - un clic sur « Accès à la page » l'amène en vue et pose le focus sur son titre ;
 *  - la section visible est marquée (aria-current="true") et la marque suit le défilement ;
 *  - sous 1280 px : pas de sommaire.
 * Données fictives (faux Supabase). Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/centre-sommaire.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { seedCenterTables } = require('./center-data.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const SHOTS = process.env.SHOTS_DIR;
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const norm = (s) =>
  (s || '')
    .replace(/[\u202f\u00a0]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const open = async (width) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR' });
    await ctx.addInitScript((t) => localStorage.setItem('fd.theme', t), THEME);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    const s = seed();
    seedCenterTables(s);
    await install(p, s);
    await p.goto(`${APP}/#/center`);
    await p.waitForSelector('.cfg14');
    await p.waitForSelector('#c-acc');
    return { p, ctx };
  };

  // ===== 1440 px =====
  {
    const { p, ctx } = await open(1440);
    const toc = p.getByRole('navigation', { name: 'Sur cette page' });
    await toc.waitFor();
    const labels = (await toc.getByRole('button').allInnerTexts()).map(norm);
    ok(
      labels.join('|') ===
        'Type de centre|Adresse|Identité|Style prédéfini|Sections|Pied de page|Accès à la page',
      `7 entrées dans l’ordre des cartes (${labels.join(' | ')})`,
    );
    const place = await p.evaluate(() => {
      const nav = document.querySelector('.pvw-toc');
      const pvw = document.querySelector('.pvw');
      const s = getComputedStyle(nav);
      return {
        under: nav.getBoundingClientRect().top >= pvw.getBoundingClientRect().bottom - 1,
        sticky: s.position === 'sticky' && s.top === '72px',
        hiddenTree: !!nav.closest('[aria-hidden="true"]'),
      };
    });
    ok(place.under && place.sticky, `sous l’aperçu, collant à 72 px (${JSON.stringify(place)})`);
    ok(!place.hiddenTree, 'sommaire hors de l’aperçu masqué aux lecteurs d’écran');
    ok(
      (await toc.getByRole('button', { name: 'Type de centre' }).getAttribute('aria-current')) === 'true',
      'en haut de page : « Type de centre » marqué',
    );
    const mark = await toc.locator('[aria-current="true"]').evaluate((e) => {
      const s = getComputedStyle(e);
      return { weight: s.fontWeight, shadow: s.boxShadow, bg: s.backgroundColor };
    });
    ok(
      // Sans barre de couleur à gauche (règle du client, check-left-bars) : fond doux et texte en 600
      mark.weight === '600' && !/inset/.test(mark.shadow) && mark.bg !== 'rgba(0, 0, 0, 0)',
      `section visible : fond doux, texte en 600, sans barre à gauche (${JSON.stringify(mark)})`,
    );
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/centre-sommaire-${THEME}.png` });

    // Clic sur « Accès à la page » : carte en vue, focus sur son titre, entrée marquée
    await toc.getByRole('button', { name: 'Accès à la page' }).click();
    await p.waitForFunction(
      () => {
        const r = document.getElementById('c-acc').getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight;
      },
      null,
      { timeout: 5000 },
    );
    ok(
      (await p.evaluate(() => document.activeElement?.id)) === 'c-acc',
      '« Accès à la page » : focus sur le titre de la carte',
    );
    const inView = await p.evaluate(() => {
      const r = document.getElementById('c-acc').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight;
    });
    ok(inView, '« Accès à la page » : carte amenée en vue');
    // Défilement doux : la marque se pose à la fin du mouvement
    await p
      .waitForFunction(
        () => document.querySelector('.pvw-toc [aria-current="true"]')?.textContent === 'Accès à la page',
        null,
        { timeout: 3000 },
      )
      .catch(() => {});
    ok(
      (await toc.getByRole('button', { name: 'Accès à la page' }).getAttribute('aria-current')) === 'true',
      '« Accès à la page » marqué',
    );
    ok(
      await p.evaluate(() => {
        const r = document.querySelector('.pvw-toc').getBoundingClientRect();
        return Math.abs(r.top - 72) <= 1;
      }),
      'en bas de page : le sommaire reste à 72 px du haut',
    );

    // La marque suit le défilement : retour sur la carte Identité
    await p.evaluate(() =>
      document.getElementById('c-id').closest('section').scrollIntoView({ block: 'start' }),
    );
    await p.waitForTimeout(300);
    ok(
      (await toc.getByRole('button', { name: 'Identité' }).getAttribute('aria-current')) === 'true' &&
        (await toc.locator('[aria-current="true"]').count()) === 1,
      'défilement manuel : « Identité » marquée, une seule entrée marquée',
    );
    await ctx.close();
  }

  // ===== Sous 1280 px : pas de sommaire =====
  {
    const { p, ctx } = await open(1200);
    await p.waitForTimeout(300);
    ok((await p.locator('.pvw-toc').count()) === 0, '1200 px : pas de sommaire');
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

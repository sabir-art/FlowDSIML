/**
 * r109 A2 (spec recette-r109/ameliorations.md, planche r109-lot-a) : Mes démos sur téléphone. Sous 768 px, les
 * 4 tuiles deviennent une bande de 64 px (4 colonnes égales, valeur 18 px / 700, libellé 12 px, sans variations) ;
 * au-dessus des cartes ; la première carte commence avant 360 px du haut et son titre se lit sans défiler (critère
 * corrigé par l'UX le 24/12, edf196ca : 300 px supposait un en-tête d'une ligne) ; un toucher ouvre Analytics ; nom
 * accessible avec les 4 valeurs. Au-dessus de 768 px, rien ne change (les 4 tuiles). Faux Supabase. THEME=dark, SHOTS_DIR.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const norm = (x) => (x || '').replace(/[\u202f\u00a0]/g, ' ').trim();

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const open = async (width) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR', colorScheme: THEME });
    await ctx.addInitScript((th) => {
      localStorage.setItem('fd.theme', th);
      localStorage.setItem('fd.onb.open.ws-1', '0');
    }, THEME);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, seed());
    await page.goto(`${APP}/#/`);
    await page.locator('.demo-card').first().waitFor();
    return page;
  };

  // ===== 390 px : la bande =====
  const page = await open(390);
  const band = page.locator('a.kpi-band');
  await band.waitFor();
  const m = await band.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const cells = [...e.querySelectorAll('.kpi-band__cell')].map((c) => ({
      w: Math.round(c.getBoundingClientRect().width),
      v: getComputedStyle(c.querySelector('.kpi-band__v')),
      l: getComputedStyle(c.querySelector('.kpi-band__l')),
      text: c.textContent,
    }));
    return {
      h: Math.round(r.height),
      widths: cells.map((c) => c.w),
      v: cells.map((c) => `${c.v.fontSize}/${c.v.fontWeight}`),
      l: cells.map((c) => c.l.fontSize),
      text: cells.map((c) => c.text),
      trends: e.querySelectorAll('.kpi-trend').length,
      sep: cells.slice(1).every((_, i) => getComputedStyle(e.children[i + 1]).borderLeftWidth === '1px'),
    };
  });
  ok(m.h === 64, `bande de 64 px (${m.h})`);
  ok(
    Math.max(...m.widths) - Math.min(...m.widths) <= 1 && m.widths.length === 4,
    `4 colonnes égales (${m.widths})`,
  );
  ok(
    m.v.every((x) => x === '18px/700') && m.l.every((x) => x === '12px'),
    `valeur 18 px / 700, libellé 12 px (${m.v} ; ${m.l})`,
  );
  ok(m.trends === 0 && m.sep, 'sans variations, filet de 1 px entre les valeurs');
  ok(
    JSON.stringify(m.text.map((x) => norm(x).replace(/^[\d\s%]+/, ''))) ===
      JSON.stringify(['Vues', 'Visiteurs', 'Complétion', 'Leads']),
    `libellés courts (${m.text.map(norm)})`,
  );
  const label = norm(await band.getAttribute('aria-label'));
  ok(
    /^Statistiques des 30 derniers jours : \d[\d ]* vues?, \d[\d ]* visiteurs?, \d+ % de complétion, \d[\d ]* leads?\. Ouvrir Analytics$/.test(
      label,
    ),
    `nom accessible avec les 4 valeurs (${label})`,
  );
  ok((await page.locator('.kpi-short').count()) === 0, 'pas de tuiles à 390 px');
  const first = await page
    .locator('.demo-card')
    .first()
    .evaluate((e) => ({
      top: Math.round(e.getBoundingClientRect().top),
      title: Math.round(e.querySelector('.demo-link').getBoundingClientRect().bottom),
    }));
  const bandBottom = await band.evaluate((e) => Math.round(e.getBoundingClientRect().bottom));
  ok(
    bandBottom <= first.top && first.top < 360 && first.title <= 900,
    `bande au-dessus des cartes ; première carte avant 360 px, titre visible sans défiler (${JSON.stringify(first)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/kpi-bande-${THEME}-390.png` });
  await band.click();
  await page.waitForURL(/#\/analytics/);
  ok(true, 'un toucher ouvre Analytics');

  // ===== 1440 px : inchangé =====
  const wide = await open(1440);
  await wide.locator('.kpi-short').waitFor();
  ok(
    (await wide.locator('.kpi-band').count()) === 0 &&
      (await wide.locator('.kpi-short .kpi-sc').count()) === 4,
    '1440 px : les 4 tuiles, pas de bande',
  );

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})();

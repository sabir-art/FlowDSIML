/**
 * Test e2e r089 (retours éditeur du 16/12, planche r089-reglages) : Réglages de la démo, une rubrique par bloc.
 * 10 rubriques séparées par un filet pleine largeur (aucun sur la première), même titre partout (13 px, 600, icône
 * tags / proportions sur les deux rubriques ouvertes, tags depuis r105), rubriques repliées sur 48 px, 10 px sous le titre.
 * Données fictives (faux Supabase). Usage : [THEME=dark] node e2e/reglages-rubriques.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  await install(p, state);
  const demo = state.tables.steps.find((s) => s.kind === 'image').demo_id;
  await p.goto(`${APP}/#/demos/${demo}/edit`);
  await p.getByRole('button', { name: 'Réglages de la démo', exact: true }).first().click();
  const panel = p.locator('[data-tool-panel="settings"]');
  await panel.locator('.st-panel').waitFor();
  await p.waitForTimeout(700);
  const m = await panel.evaluate((P) => {
    const cs = (e) => getComputedStyle(e);
    const tool = P.getBoundingClientRect();
    const secs = [...P.querySelectorAll('.st-panel > .sec')].map((e) => {
      const r = e.getBoundingClientRect();
      const c = cs(e);
      return {
        fold: e.classList.contains('insp-fold-sec'),
        top: c.borderTopWidth,
        style: c.borderTopStyle,
        left: Math.round(r.left - tool.left),
        right: Math.round(tool.right - r.right),
        padTop: c.paddingTop,
        padBottom: c.paddingBottom,
      };
    });
    const titles = [...P.querySelectorAll('.st-panel > .sec:not(.insp-fold-sec) > .sec-title')].map((t) => ({
      font: `${cs(t).fontWeight} ${cs(t).fontSize}`,
      icon: (() => {
        const s = t.querySelector(':scope > svg');
        return s ? `${s.getAttribute('class')} ${Math.round(s.getBoundingClientRect().width)}` : '';
      })(),
    }));
    // Espace réel entre le bas du titre et le haut du premier champ (10 px, planche)
    const firstGap = [...P.querySelectorAll('.st-panel > .sec:not(.insp-fold-sec)')].map((sec) => {
      const t = sec.querySelector(':scope > .sec-title');
      const f = t.nextElementSibling;
      return Math.round(f.getBoundingClientRect().top - t.getBoundingClientRect().bottom);
    });
    const folds = [...P.querySelectorAll('.st-panel .insp-fold')].map((f) => ({
      h: Math.round(f.getBoundingClientRect().height),
      b: `${cs(f.querySelector('b')).fontWeight} ${cs(f.querySelector('b')).fontSize}`,
    }));
    return { secs, titles, folds, firstGap };
  });
  ok(m.secs.length === 10, `10 rubriques (${m.secs.length})`);
  ok(
    m.secs[0].top === '0px' && m.secs.slice(1).every((s) => s.top === '1px' && s.style === 'solid'),
    'un filet au-dessus de chaque rubrique sauf la première',
  );
  // Le panneau a une bordure gauche de 1 px : la rubrique va jusqu'à elle
  ok(
    m.secs.every((s) => s.left <= 1 && s.right <= 1),
    `filets pleine largeur (${JSON.stringify(m.secs.map((s) => [s.left, s.right]))})`,
  );
  ok(
    m.secs.filter((s) => !s.fold).every((s) => s.padTop === '14px' && s.padBottom === '16px'),
    'rubriques ouvertes : 14 px au-dessus, 16 px en dessous',
  );
  ok(
    m.titles.length === 2 && m.titles.every((t) => t.font === '600 13px'),
    `titres des rubriques ouvertes en 13 px 600 (${JSON.stringify(m.titles)})`,
  );
  ok(
    m.firstGap.length === 2 && m.firstGap.every((g) => g === 10),
    `10 px entre le titre et le premier champ (${JSON.stringify(m.firstGap)})`,
  );
  ok(
    /tags/.test(m.titles[0]?.icon) &&
      /proportions/.test(m.titles[1]?.icon) &&
      m.titles.every((t) => / 16$/.test(t.icon)),
    'icônes tags et proportions, 16 px',
  );
  ok(
    m.folds.length === 8 && m.folds.every((f) => f.h === 48 && f.b === '600 13px'),
    `8 rubriques repliées sur 48 px, titre 13 px 600 (${JSON.stringify(m.folds[0])})`,
  );
  // Une rubrique ouverte garde son filet et son espace du bas, sans filet en double
  await panel.getByRole('button', { name: /Variables/ }).click();
  await p.waitForTimeout(300);
  const open = await panel.evaluate((P) => {
    const s = [...P.querySelectorAll('.st-panel > .insp-fold-sec')][1];
    const n = s.nextElementSibling;
    return {
      pb: getComputedStyle(s).paddingBottom,
      bb: getComputedStyle(s).borderBottomWidth,
      next: getComputedStyle(n).borderTopWidth,
    };
  });
  ok(
    open.pb === '16px' && open.bb === '0px' && open.next === '1px',
    `rubrique dépliée : 16 px en dessous, un seul filet (${JSON.stringify(open)})`,
  );
  ok(errors.length === 0, `aucune erreur de page${errors.length ? ` : ${errors.join(' | ')}` : ''}`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

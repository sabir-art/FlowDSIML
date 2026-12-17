/**
 * F3 §2 : onglet « Pilotage par structure » de la page Apprenants (maquette refonte/f3-suivi.html, vue « structures »).
 *  - 4 KPI, carte de chaleur structure × module (vrai tableau, valeur écrite, 5 paliers), courbe et son tableau ;
 *  - anonymat : une structure de 4 personnes est masquée (« — », jamais de chiffre) ;
 *  - un clic sur une case ouvre l'onglet Apprenants filtré sur la structure et le module ;
 *  - exports CSV (structure × module) et PNG ; 1440 et 390 px ; axe sans violation.
 * Faux Supabase, données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const fs = require('fs');
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install } = require('./fake-supabase.cjs');
const { learnersFixture } = require('./learners-data.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const plain = (x) => String(x ?? '').replace(/[\u00a0\u202f]/g, ' ');

/** Données du suivi, plus une structure « Antenne Est » de 4 personnes sur le parcours « Logiciel métier ». */
function data() {
  const f = learnersFixture();
  const p = f.progress;
  p.structures.push({ id: 'st-est', name: 'Antenne Est' });
  const tmpl = p.learners.find((l) =>
    l.modules.some((m) => m.demoId === 'm-prise' && m.status === 'validated'),
  );
  for (let i = 0; i < 4; i++)
    p.learners.push({
      ...tmpl,
      id: `est-${i}`,
      email: `est${i}@mission-locale.example`,
      name: `Est ${i}`,
      structureId: 'st-est',
    });
  return f;
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const state = await install(page);
  const f = data();
  state.learners = f.progress;
  state.learnerDetail = f.detail;

  await page.goto(`${APP}/#/learners?tab=structures`);
  const pane = page.locator('#l13-panel-structures');
  await pane.waitFor();
  ok(
    (await page.getByRole('tab', { name: 'Pilotage par structure' }).getAttribute('aria-selected')) ===
      'true',
    'onglet « Pilotage par structure » sélectionné par ?tab=structures',
  );

  // ===== KPI =====
  const labels = (await pane.locator('.fd-kpi__label').allTextContents()).map(plain);
  ok(
    labels.join('|') ===
      'Personnes formées|Structures au-dessus de l’objectif|Progression · 7 jours|Module le moins validé',
    `4 KPI de la maquette (${labels.join(' | ')})`,
  );
  const foot = plain(await pane.locator('.fd-kpi__foot').first().innerText());
  ok(/^4 modules validés · objectif 80 %$/.test(foot), `KPI formées : objectif écrit (« ${foot} »)`);

  // ===== Carte de chaleur =====
  const heat = pane.locator('table.heat');
  ok(
    (await heat.locator('caption').innerText()).includes('Part des apprenants ayant validé chaque module') &&
      (await heat.locator('thead th[scope="col"]').count()) === 5 &&
      (await heat.locator('tbody th[scope="row"]').count()) >= 3,
    'carte de chaleur : vrai tableau, légende masquée, en-têtes de ligne et de colonne',
  );
  const est = heat.locator('tbody tr', { has: page.locator('th', { hasText: 'Antenne Est' }) });
  const estText = plain(await est.innerText());
  ok(
    (await est.locator('td').count()) === 4 &&
      (await est.locator('td button').count()) === 0 &&
      !/\d+ %/.test(estText) &&
      (await est.locator('td').first().getAttribute('title'))?.startsWith('Moins de 5 personnes'),
    `structure de 4 personnes : cases masquées, sans chiffre ni lien (« ${estText} »)`,
  );
  // Anonymat a) : une case masquée n'ouvre aucune liste filtrée
  const before = page.url();
  await est.locator('td').first().click();
  await page.waitForTimeout(300);
  ok(
    page.url() === before && (await pane.isVisible()),
    'anonymat a) : un clic sur une case masquée n’ouvre aucune liste',
  );
  // Anonymat c) : pour les lecteurs d'écran, la case dit seulement « valeur masquée », sans chiffre
  const estSr = plain(await est.evaluate((tr) => tr.textContent));
  ok(
    !/%/.test(estSr) && (estSr.match(/Moins de 5 personnes/g) || []).length === 4,
    `anonymat c) : lecteurs d’écran, « valeur masquée » sans chiffre (« ${estSr.slice(0, 80)}… »)`,
  );
  const cells = heat.locator('tbody td button');
  const values = (await cells.allTextContents()).map(plain);
  ok(
    values.length > 0 && values.every((v) => /^\d+ %$/.test(v)),
    `valeur toujours écrite dans chaque case visible (${values.join(', ')})`,
  );
  const levels = await heat.locator('tbody td').evaluateAll((tds) => tds.map((td) => td.className));
  ok(
    levels.every((c) => /^h[0-4]$/.test(c)),
    `paliers h0 à h4 de la maquette (${[...new Set(levels)].join(', ')})`,
  );
  ok((await pane.locator('.heat-legend i').count()) === 5, 'légende : 5 paliers');

  // ===== Courbe =====
  const svg = pane.locator('svg.l13-trend__svg');
  const aria = plain(await svg.getAttribute('aria-label'));
  ok(
    (await svg.getAttribute('role')) === 'img' &&
      /de S\d+ à S\d+ : de \d+ % à \d+ %\. Objectif : 80 %\./.test(aria),
    `courbe : role img et phrase de synthèse (« ${aria} »)`,
  );
  ok(
    (await pane.locator('table.sr-only tbody tr').count()) === 8 &&
      (await svg.locator('text', { hasText: 'Objectif 80' }).count()) === 1,
    'courbe : 8 semaines par défaut, tableau de valeurs masqué, ligne d’objectif',
  );
  // Recette UX 872a8fef (P1) : la courbe est dessinée en pixels réels, texte ≥ 12 px, hauteur ≥ 200 px
  const geo = await svg.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const vb = el.getAttribute('viewBox');
    const sizes = [...el.querySelectorAll('text')].map((t) => parseFloat(getComputedStyle(t).fontSize));
    const scale = vb ? r.width / Number(vb.split(' ')[2]) : 1;
    return { h: r.height, w: r.width, min: Math.min(...sizes) * scale };
  });
  ok(
    geo.h >= 200 && geo.min >= 12,
    `courbe : ${Math.round(geo.w)}×${Math.round(geo.h)} px, texte ${geo.min} px`,
  );
  // P3 : colonnes de modules de même largeur
  const widths = await heat
    .locator('thead th[scope="col"]')
    .evaluateAll((ths) => ths.slice(1).map((th) => Math.round(th.getBoundingClientRect().width)));
  ok(
    Math.max(...widths) - Math.min(...widths) <= 1,
    `carte de chaleur : colonnes égales (${widths.join(', ')})`,
  );
  await pane.getByRole('button', { name: '4 sem.' }).click();
  ok((await pane.locator('table.sr-only tbody tr').count()) === 4, 'période « 4 sem. » : 4 semaines');

  // ===== Exports =====
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    pane.getByRole('button', { name: 'Exporter le tableau en CSV' }).click(),
  ]);
  const csvText = fs.readFileSync(await csv.path(), 'utf8').replace(/^\uFEFF/, '');
  ok(
    csv.suggestedFilename() === 'pilotage-par-structure.csv' &&
      csvText.split('\n')[0].startsWith('Structure;Personnes;1 · Prise en main') &&
      /\nAntenne Est;—;—;—;—;—;—/.test(csvText),
    `export CSV structure × module, structure de 4 personnes masquée (« ${csvText.split('\n').slice(0, 2).join(' / ')} »)`,
  );
  // Anonymat b) : textes dessinés dans le PNG relevés ; la ligne « Antenne Est » n'a que « — »
  await page.evaluate(() => {
    window.__drawn = [];
    const orig = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      window.__drawn.push(String(text));
      return orig.call(this, text, ...rest);
    };
  });
  const [png] = await Promise.all([
    page.waitForEvent('download'),
    pane.getByRole('button', { name: 'Exporter le tableau en image PNG' }).click(),
  ]);
  const head = fs.readFileSync(await png.path()).subarray(0, 8);
  ok(
    png.suggestedFilename() === 'pilotage-par-structure.png' &&
      head.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'export PNG de la carte de chaleur',
  );
  const drawn = await page.evaluate(() => window.__drawn);
  const at = drawn.indexOf('Antenne Est');
  ok(
    at >= 0 &&
      drawn.slice(at + 1, at + 5).every((x) => x === '—') &&
      !drawn.some((x) => /Moins de 5/.test(x)),
    `anonymat b) : PNG, ligne « Antenne Est » dessinée « — » seulement (${drawn.slice(at, at + 5).join(' | ')})`,
  );

  if (SHOTS) await page.screenshot({ path: `${SHOTS}/pilotage-structures${sfx}.png`, fullPage: true });
  const axe = await new AxeBuilder({ page }).include('#l13-panel-structures').analyze();
  ok(axe.violations.length === 0, `axe, onglet (${axe.violations.map((v) => v.id).join(', ')})`);

  // ===== Clic sur une case : liste filtrée sur la structure et le module =====
  const nord = heat.locator('tbody tr', { has: page.locator('th', { hasText: 'Antenne Nord' }) });
  await nord.locator('td button').first().click();
  await page.waitForSelector('.l13-table');
  const url = page.url();
  ok(
    /structure=st-nord/.test(url) && /module=m-prise/.test(url) && !/tab=structures/.test(url),
    `case : onglet Apprenants filtré sur la structure et le module (${url.split('?')[1]})`,
  );

  // ===== 390 px : la carte défile dans sa carte, la page ne déborde pas =====
  const ctx2 = await themedContext(b, { viewport: { width: 390, height: 844 } });
  const phone = await ctx2.newPage();
  phone.on('pageerror', (e) => errors.push(e.message));
  const state2 = await install(phone);
  state2.learners = data().progress;
  await phone.goto(`${APP}/#/learners?tab=structures`);
  await phone.locator('#l13-panel-structures').waitFor();
  const over = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 0, `390 px : pas de défilement horizontal de la page (${over} px)`);
  const scroll = await phone
    .locator('.l13-structures__scroll')
    .evaluate((el) => el.scrollWidth > el.clientWidth && getComputedStyle(el).overflowX === 'auto');
  ok(scroll, '390 px : la carte de chaleur défile dans sa carte');
  // Recette UX d0a61e7c (P3) : sous la courbe, au plus 4 semaines, 40 px d'écart au moins, la dernière affichée
  const ticks = await phone
    .locator('svg.l13-trend__svg text')
    .evaluateAll((ts) =>
      ts
        .filter((t) => /^S\d+$/.test(t.textContent.trim()))
        .map((t) => ({ s: t.textContent.trim(), c: t.getBBox().x + t.getBBox().width / 2 })),
    );
  const lastWeek = await phone.locator('#l13-panel-structures table.sr-only tbody tr th').last().innerText();
  const gaps = ticks.slice(1).map((t, i) => t.c - ticks[i].c);
  ok(
    ticks.length >= 1 &&
      ticks.length <= 4 &&
      gaps.every((g) => g >= 40) &&
      ticks[ticks.length - 1].s === lastWeek.trim(),
    `390 px : semaines sous la courbe (${ticks.map((t) => t.s).join(', ')} ; écarts ${gaps.map(Math.round).join(', ')} px)`,
  );
  // P2 : boutons d'export présents à 390 ; P3 : l'onglet actif est visible dans sa barre
  ok(
    await phone.getByRole('button', { name: 'Exporter le tableau en CSV' }).isVisible(),
    '390 px : bouton d’export CSV visible dans la tête de carte',
  );
  const tabIn = await phone.locator('#l13-tab-structures').evaluate((el) => {
    const bar = el.parentElement.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return r.left >= bar.left - 1 && r.right <= bar.right + 1;
  });
  ok(tabIn, '390 px : onglet « Pilotage par structure » entièrement visible');
  if (SHOTS) await phone.screenshot({ path: `${SHOTS}/pilotage-structures-390${sfx}.png`, fullPage: true });

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

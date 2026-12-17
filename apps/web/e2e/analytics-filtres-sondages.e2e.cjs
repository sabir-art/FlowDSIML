/**
 * Lot 3 (L19 §1) : les filtres du haut d'Analytics s'appliquent à « Sondages et tests » et à « Segments ».
 *  - barre de filtres (puces, « Ajouter un filtre ») au-dessus de « Sondages et tests » ;
 *  - un filtre de segment et la période partent avec survey_results et choice_results ;
 *  - résultat vide sous filtre : état vide EMPTY-01 et « Retirer les filtres » (source et puces retirées) ;
 *  - Segments : aucun visiteur avec la source choisie, même action ; Temps réel reste hors filtres ;
 *  - clair et sombre (THEME=dark), axe.
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const state = seed();
  const nps = (n) => ({
    id: 'q1',
    type: 'nps',
    prompt: 'Recommanderiez-vous ce tutoriel à un collègue ?',
    responses: n,
    nps: { histogram: [2, 1, 1, 2, 2, 4, 5, 9, 21, 31, 18].map((x) => Math.round((x * n) / 96)), score: 42 },
    choices: null,
  });
  // Réponses selon les filtres reçus : 96 sur 30 jours, 40 sur 7 jours, aucune avec un segment
  state.surveysFn = (a) => {
    const days = Math.round((Date.parse(a.p_to) - Date.parse(a.p_from)) / 86400000);
    const rows = a.p_segment ? [] : [nps(days <= 7 ? 40 : 96)];
    return Object.fromEntries(state.tables.demos.map((d) => [d.id, rows]));
  };
  // Test A/B en cours sur la première démo : il compte depuis son début (arbitrage du chef)
  state.tables.ab_tests = [
    {
      id: 'ab1',
      workspace_id: state.tables.demos[0].workspace_id,
      demo_id: state.tables.demos[0].id,
      step_id: 's1',
      status: 'running',
      goal: 'completion',
      label_b: 'Texte court',
      started_at: new Date(Date.now() - 5 * 86400000).toISOString(),
      ended_at: null,
      split_b: 50,
      variant_b: {},
      history: [],
    },
  ];
  await install(page, state);
  const last = () => state.surveyCalls[state.surveyCalls.length - 1];

  // ===== Barre de filtres sur « Sondages et tests » =====
  await page.goto(`${APP}/#/analytics?tab=tests`);
  const panel = page.locator('#an-panel-tests');
  await panel.getByText('96 réponses').first().waitFor();
  ok(
    (await page.getByRole('button', { name: 'Ajouter un filtre' }).count()) === 1 && !('p_segment' in last()),
    'barre de filtres affichée au-dessus de « Sondages et tests », appel sans p_segment sans filtre',
  );

  ok(
    (await panel.locator('.l19-q', { hasText: 'depuis le début du test' }).count()) === 1,
    'carte A/B : « depuis le début du test » (hors période et hors filtres)',
  );
  ok(
    (await panel.getByText('La période et les filtres ne s’appliquent pas').count()) === 0 &&
      (await panel.getByLabel('Sondages de la démo').count()) === 1 &&
      (await panel.getByText('Les sondages se lisent démo par démo.').count()) === 1,
    'menu « Sondages de la démo » nommé et expliqué ; pas de mention sur la carte A/B à la période par défaut',
  );

  // ===== Période : les chiffres changent =====
  await page.getByRole('radio', { name: '7 j' }).click();
  await panel.getByText('40 réponses').first().waitFor({ timeout: 5000 });
  ok(true, 'période 7 jours : 40 réponses au lieu de 96 (la carte dit sur combien de réponses elle porte)');

  ok(
    (await panel.getByText('La période et les filtres ne s’appliquent pas à un test A/B.').count()) === 1,
    'période 7 jours : la carte A/B dit que période et filtres ne s’y appliquent pas',
  );

  // ===== Filtre de segment : envoyé, résultat vide, « Retirer les filtres » =====
  // Sans test A/B (il ne suit pas les filtres, l'onglet ne serait pas vide)
  state.tables.ab_tests = [];
  const f = encodeURIComponent(JSON.stringify({ c: [['device', 'is', 'mobile']] }));
  await page.goto(`${APP}/#/analytics?tab=tests&f=${f}`);
  await panel.getByText('Aucune réponse avec ces filtres').waitFor();
  const save = page.getByRole('button', { name: 'Enregistrer comme segment' });
  ok(
    (await save.evaluate((el) => Math.round(el.getBoundingClientRect().height))) === 40 &&
      (await save.locator('svg').count()) === 1 &&
      (await save.evaluate((el) => el.previousElementSibling?.textContent.includes('Ajouter un filtre'))),
    '« Enregistrer comme segment » : bouton discret de 40 px avec icône, après « Ajouter un filtre »',
  );
  ok(
    JSON.stringify(last().p_segment) ===
      JSON.stringify({ match: 'all', conditions: [{ field: 'device', op: 'is', value: 'mobile' }] }) &&
      (await page.getByRole('button', { name: 'Retirer le filtre Type d’appareil' }).count()) === 1,
    'filtre « Type d’appareil » : puce affichée, envoyé aux sondages (p_segment)',
  );
  const axe = await new AxeBuilder({ page }).include('#an-panel-tests').analyze();
  ok(axe.violations.length === 0, `axe, état vide filtré (${axe.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/analytics-sondages-filtre-vide${sfx}.png` });
  await panel.getByRole('button', { name: 'Retirer les filtres' }).click();
  // La période choisie (7 jours) est gardée : seules la source et les puces sont retirées
  await panel.getByText('40 réponses').first().waitFor({ timeout: 5000 });
  ok(
    !decodeURIComponent(page.url()).includes('f=') &&
      (await page.getByRole('button', { name: 'Retirer le filtre Type d’appareil' }).count()) === 0 &&
      !('p_segment' in last()),
    '« Retirer les filtres » : puces retirées, période gardée, réponses revenues',
  );

  // ===== Segments : source sans visiteur =====
  await page.goto(`${APP}/#/analytics?tab=segments`);
  await page.getByRole('heading', { name: 'Nouveau segment' }).waitFor();
  await page.getByRole('button', { name: /^Source/ }).click();
  await page.getByRole('menuitem', { name: 'Page de la démo' }).click();
  const segPanel = page.locator('#an-panel-segments');
  await segPanel.getByText('Aucun visiteur ne correspond avec la source choisie').waitFor({ timeout: 5000 });
  ok(true, 'Segments : aucun visiteur avec la source « Page de la démo », message et action');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/analytics-segments-aucun-visiteur${sfx}.png` });
  await segPanel.getByRole('button', { name: 'Retirer les filtres' }).click();
  await page.waitForTimeout(800);
  ok(
    (await segPanel.getByText('Aucun visiteur ne correspond avec la source choisie').count()) === 0,
    'Segments : « Retirer les filtres » remet toutes les sources',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/analytics-segments-filtre${sfx}.png` });

  // ===== Temps réel : hors filtres =====
  await page.goto(`${APP}/#/analytics?tab=live&f=${f}`);
  await page.locator('#an-panel-live').waitFor();
  ok(
    (await page.getByRole('button', { name: 'Ajouter un filtre' }).count()) === 0,
    'Temps réel : pas de barre de puces (toujours en direct)',
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

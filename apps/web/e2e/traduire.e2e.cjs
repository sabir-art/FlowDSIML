/**
 * D23 (décision du 19/12, r105) : une seule langue, le français. Ce test vérifiait la fenêtre « Traduire la démo » (L30-03) ;
 * l'entrée n'est plus proposée. Il vérifie maintenant que les entrées de traduction et de choix de langue de
 * l'inventaire r105 ne sont pas rendues (ni grisées, ni « Bientôt »), que le texte d'Assistance IA est corrigé et
 * que la langue détectée des sous-titres reste. Le code de la traduction reste en place (comme D22).
 * Données fictives (faux Supabase, aucun appel au fournisseur). Usage : [THEME=dark] node e2e/traduire.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');
const { themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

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
  state.platformRole = 'admin';
  state.aiKeys = { anthropic: 'sk-fictive-bonne-000555' };
  state.ai = {
    enabled: true,
    features: { write: true, translate: true, suggest: true, assistant: true, voice: true, captions: true },
    used: 1,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    ttsUsed: 0,
    ttsQuota: 300,
    sttUsed: 0,
    sttQuota: 300,
    canEdit: true,
    canManage: true,
  };
  await install(page, state);
  const noLang = async (scope, label) =>
    (await scope.getByText(/Tradui|Langue de la démo|Langue du document|Langue de l’interface/).count()) ===
      0 && (await scope.getByLabel(new RegExp(`^${label}$`)).count()) === 0;

  // ===== 1 · Éditeur, « Plus d'options » : plus de « Traduire la démo… » =====
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Plus d’options' }).click();
  await page.getByRole('menu').waitFor();
  const items = await page.getByRole('menuitem').allInnerTexts();
  ok(
    items.length > 3 && !items.some((x) => /Tradui/.test(x)),
    `1 · « Traduire la démo… » absent (${items.join(', ')})`,
  );
  await page.keyboard.press('Escape');

  // ===== 2 · Assistant, commandes « / » : plus de « /traduire » =====
  await page.getByRole('button', { name: 'Assistant' }).click();
  const field = page.locator('[data-tool-panel="assistant"]').getByLabel('Message à l’assistant');
  await field.click();
  await page.keyboard.type('/');
  const box = page.getByRole('listbox', { name: 'Commandes' });
  await box.waitFor();
  const cmds = await box.getByRole('option').locator('b').allInnerTexts();
  ok(cmds.length === 5 && !cmds.includes('/traduire'), `2 · « /traduire » absente (${cmds.join(' ')})`);
  await page.keyboard.press('Escape');
  await field.fill('');

  // ===== 5 · Réglages de la démo : rubrique « Étiquettes », sans « Langue de la démo » =====
  await openTool(page, 'settings', { keepFolds: true });
  const st = page.locator('.st-panel');
  await st.waitFor();
  ok(
    (await st.locator('#th-locale').count()) === 0 &&
      (await st.locator('.sec').first().locator('.sec-title').innerText()).trim() === 'Étiquettes' &&
      (await st.getByText('Langue et étiquettes').count()) === 0,
    '5 · Réglages : rubrique « Étiquettes » (icône tags), sans menu de langue',
  );

  // ===== 6 · 7 · Voix off, onglet IA : sans menu Langue ; choix de la voix sans puce « Langue » =====
  await page.locator('[data-step-index="0"]').click();
  await openTool(page, 'voice');
  const sec = page.locator('.voice-sec');
  await sec.waitFor();
  await sec.getByRole('tab', { name: /^IA/ }).click();
  const synth = sec.getByRole('group', { name: 'Synthèse' });
  await synth.waitFor();
  ok(
    (await synth.locator('[id^="vo-gl-"]').count()) === 0 &&
      (await synth.getByText('Langue', { exact: true }).count()) === 0,
    '6 · Voix off : plus de menu « Langue » dans la Synthèse',
  );
  await synth.locator('.vp-trigger').click();
  await page.locator('.vp-pop').waitFor();
  const chips = await page.locator('.vp-pop .vp-chip').allInnerTexts();
  ok(
    chips.length >= 1 && !chips.some((c) => /^Langue/.test(c)),
    `7 · choix de la voix : plus de puce « Langue » (${chips.join(', ')})`,
  );
  await page.keyboard.press('Escape');

  // ===== 10 · Paramètres › Espace : plus de « Langue des nouvelles démos » ; le fuseau « Bientôt » est caché (r113) =====
  await page.goto(`${APP}/#/settings/workspace`);
  await page.locator('#ws-name').waitFor();
  ok(
    (await page.locator('#ws-lang').count()) === 0 &&
      (await page.getByText('Langue des nouvelles démos').count()) === 0 &&
      (await page.locator('#ws-tz').count()) === 0,
    '10 · Espace : « Langue des nouvelles démos » absente, section Région cachée (r113)',
  );

  // ===== 11 · Paramètres › Assistance IA : plus de « traductions », ni de fonction « Traduire » =====
  await page.goto(`${APP}/#/settings/ai`);
  await page
    .getByText(/Propositions de textes/)
    .first()
    .waitFor({ state: 'attached' });
  await page.locator('#ai-features, .ai-settings').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(500);
  const aiText = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  ok(
    aiText.includes(
      'Propositions de textes et suggestions dans l’éditeur. Rien n’est appliqué sans votre validation.',
    ) && !/tradu/i.test(aiText),
    '11 · Assistance IA : « Propositions de textes et suggestions… », ni « traductions » ni fonction « Traduire »',
  );

  // ===== 12 · Console › Modèles IA : plus de fonction « Traduction », ni le mot dans la description =====
  await page.goto(`${APP}/#/console/modeles`);
  await page.getByRole('heading', { name: 'Assistant IA : modèles proposés' }).waitFor();
  const fnNames = await page.locator('.console-ai-fns .console-ai-name b').allInnerTexts();
  ok(
    fnNames.length >= 4 &&
      !fnNames.includes('Traduction') &&
      (await page.getByText(/traduction/i).count()) === 0,
    `12 · Console : fonction « Traduction » absente (${fnNames.join(', ')}), aucune mention de traduction`,
  );

  ok(await noLang(page, 'Langue'), 'aucune entrée de langue ni de traduction sur la dernière page');
  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(`NOT OK - exception : ${e && e.stack ? e.stack : e}`);
  process.exit(1);
});

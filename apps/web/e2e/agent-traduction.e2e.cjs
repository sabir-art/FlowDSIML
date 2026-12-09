/**
 * AGENT-01 · outils reportés, lot 3 : translate_texts (docs/ux/specs/agent-01-outils-reportes.md §3).
 *  - carte de « Textes réécrits » avec la langue : « Traduire 12 textes en anglais » puis « 12 textes traduits en
 *    anglais », cible « Étapes 1 à 5 » ;
 *  - détails : avant barré puis après pour les 3 premiers textes, puis « et 9 autres » ; aucun coût affiché ;
 *  - variables gardées en pastille ; une variable changée par la traduction : rien n'est modifié, toute la carte échoue ;
 *  - Historique : « 12 textes traduits en anglais », avec la langue ;
 *  - seuil des 25 : au-delà, la fenêtre « Modifier 26 textes ? » s'ouvre ; « Tout annuler » rétablit tout.
 * Faux Supabase et fausse tâche agent (SSE scripté). Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const usage = { input: 10, output: 5 };
const plain = (x) =>
  String(x ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000ra', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, ...(confirm ? { confirm } : {}) }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
let steps = [];
let spot = null;
/** Textes des étapes 1 à 5 (titre et texte) et de la bulle de l'étape 1 : 12 textes, traduits en anglais. */
const twelve = () => [
  ...steps.slice(0, 5).flatMap((s, i) => [
    { id: `s:${s.id}:title`, text: `Step ${i + 1}` },
    { id: `s:${s.id}:body`, text: `English text ${i + 1}.` },
  ]),
  { id: `h:${spot.id}:title`, text: 'Create an opportunity' },
  { id: `h:${spot.id}:body`, text: 'Welcome to {{company|vous}}' },
];
const all = () =>
  steps.flatMap((s, i) => [
    { id: `s:${s.id}:title`, text: `Step ${i + 1}` },
    { id: `s:${s.id}:body`, text: `English text ${i + 1}.` },
  ]);
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est fait.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/variable/i.test(text))
    return toolTurn(body, {
      id: 'tu_v',
      name: 'translate_texts',
      // Les 12 textes, dont un où la variable a été traduite : toute la carte est bloquée
      input: {
        lang: 'en',
        items: twelve().map((x) =>
          x.id.endsWith(':body') && x.id.startsWith('h:') ? { ...x, text: 'Welcome to {{entreprise}}' } : x,
        ),
      },
    });
  if (/toute/i.test(text))
    return toolTurn(
      body,
      { id: 'tu_26', name: 'translate_texts', input: { lang: 'en', items: all() } },
      'conf-bulk',
    );
  if (/anglais/i.test(text))
    return toolTurn(body, { id: 'tu_t', name: 'translate_texts', input: { lang: 'en', items: twelve() } });
  return endTurn('Je ne sais pas.');
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = seed();
  state.ai = {
    enabled: true,
    features: { write: true, translate: true, assistant: true },
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  state.agentScript = script;
  // Journal de la démo (Historique) : rempli par les modifications de l'agent
  state.tables.demo_agent_log = [];
  // 13 étapes (26 textes) ; les étapes de départ reçoivent un texte fictif
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const n0 = state.tables.steps.filter((s) => s.demo_id === DEMO).length;
  for (let i = 0; i < 13 - n0; i++)
    state.tables.steps.push({
      ...base,
      id: `0b5c1f0e-0000-4000-8000-0000000006${String(i).padStart(2, '0')}`,
      kind: 'text',
      title: `Étape fictive ${i + 1}`,
      body: 'Texte fictif.',
      image_path: null,
      position: n0 + i,
    });
  steps = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((a, c) => a.position - c.position);
  steps.forEach((s, i) => {
    if (!s.body) s.body = `Texte de l’écran ${i + 1}.`;
  });
  spot = state.tables.hotspots.find((h) => h.step_id === steps[0].id);
  const snap = () =>
    JSON.stringify([
      ...state.tables.steps
        .filter((s) => s.demo_id === DEMO)
        .sort((a, c) => a.position - c.position)
        .map((s) => [s.title, s.body]),
      [spot.title, spot.body],
    ]);
  const before = snap();
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');

  // ===== 1. Aperçu : libellé avec la langue, cible, 3 textes puis « et 9 autres », aucun coût =====
  await field.fill('Traduis les étapes 1 à 5 en anglais');
  await field.press('Enter');
  const card = panel.locator('.ai-ag-act').last();
  await card.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  await card.getByRole('button', { name: 'Détails' }).click();
  await sleep(300);
  const row = plain(await card.locator('.ai-ag-act__row').first().innerText());
  const details = (await card.locator('.ai-ag-act__detail').allInnerTexts()).map(plain);
  ok(
    /^En attente Étapes 1 à 5 · Traduire 12 textes en anglais/.test(row),
    `libellé à l’infinitif avec la langue, cible « Étapes 1 à 5 » (« ${row} »)`,
  );
  ok(
    details.length === 4 &&
      details[3] === 'et 9 autres' &&
      (await card.locator('.ai-ag-act__detail s').count()) >= 3,
    `détails : 3 textes, avant barré puis après, puis « et 9 autres » (${JSON.stringify(details)})`,
  );
  const cardText = plain(await card.innerText());
  ok(!/crédit|coût|€/i.test(cardText), 'aucun coût affiché');
  ok(snap() === before, 'avant « Appliquer » : aucun texte changé');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-traduction-apercu${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, carte de traduction (${axe.violations.map((v) => v.id).join(', ')})`);

  // ===== 2. Appliquer : textes traduits, variable gardée ; « Tout annuler » rétablit tout =====
  await card.getByRole('button', { name: 'Appliquer', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(600);
  const done = plain(await card.locator('.ai-ag-act__row').first().innerText());
  ok(
    /^Faite Étapes 1 à 5 · 12 textes traduits en anglais/.test(done) &&
      steps[4].title === 'Step 5' &&
      spot.body === 'Welcome to {{company|vous}}' &&
      steps[5].title !== 'Step 6',
    `textes traduits, variable gardée (« ${done} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-traduction-faite${sfx}.png` });
  await card.getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(900);
  ok(snap() === before, 'Tout annuler : les 12 textes reviennent');

  // ===== 3. Variable changée par la traduction : rien n'est modifié =====
  await field.fill('Traduis la bulle, avec sa variable');
  await field.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(300);
  const vars = plain(await panel.locator('.ai-ag-act').last().innerText());
  ok(
    snap() === before &&
      vars.includes('Échouée 12 textes non traduits') &&
      vars.includes(
        'Rien n’a été modifié : une variable avait changé dans la traduction. Les variables restent telles quelles.',
      ),
    `variable changée : rien de modifié, la ligne le dit (« ${vars.slice(0, 140)} »)`,
  );

  // ===== 4. 26 textes : fenêtre « Modifier 26 textes ? », rien avant le clic =====
  await field.fill('Traduis toute la démo en anglais');
  await field.press('Enter');
  const dlg = page.getByRole('dialog', { name: /^Modifier 26 textes/ });
  await dlg.waitFor();
  ok(snap() === before, '26 textes : fenêtre « Modifier 26 textes ? », rien de changé avant le clic');
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  await sleep(500);
  ok(snap() === before, '26 textes : fenêtre annulée, rien de changé');

  // ===== 5. Historique : la langue appliquée, comme sur la carte =====
  // Date posée par la base en vrai (valeur par défaut), absente du faux backend
  for (const x of state.tables.demo_agent_log) x.at ||= new Date().toISOString();
  await page.getByRole('button', { name: 'Plus d’options' }).first().click();
  await page.getByRole('menuitem', { name: 'Historique' }).click();
  const hist = page.locator('[data-tool-panel="history"]');
  await hist.waitFor();
  await hist.locator('.hi-it').first().waitFor();
  const its = (await hist.locator('.hi-it b').allInnerTexts()).map(plain);
  ok(
    its.includes('12 textes traduits en anglais'),
    `Historique : « 12 textes traduits en anglais » (${JSON.stringify(its)})`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

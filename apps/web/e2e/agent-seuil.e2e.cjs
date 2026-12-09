/**
 * AGENT-01 C5 (docs/tech/assistant-agent.md §1.2) : seuil des 25. En mode « Appliquer », une modification qui touche
 * 25 éléments s'applique directement ; au-delà, elle ouvre sa fenêtre (« Modifier 26 textes ? ») et rien ne change
 * avant le clic ; le clic est rendu au serveur ; « Tout annuler » rétablit tout.
 * Faux Supabase et fausse tâche agent (SSE scripté ; la demande de confirmation vient du serveur, valeur fictive).
 * Usage : [THEME=dark] [SHOTS_DIR=…] node …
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
let steps = [];
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r6', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, ...(confirm ? { confirm } : {}) }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
const items = (n, mark) =>
  steps
    .flatMap((s) => [`s:${s.id}:title`, `s:${s.id}:body`])
    .slice(0, n)
    .map((id, i) => ({ id, text: `${mark} ${i + 1}` }));
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est fait.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/25 textes/.test(text))
    return toolTurn(body, { id: 'tu_25', name: 'set_texts', input: { items: items(25, 'Vingt-cinq') } });
  if (/tous les textes/.test(text))
    return toolTurn(
      body,
      { id: 'tu_26', name: 'set_texts', input: { items: items(26, 'Nouveau') } },
      'conf-bulk',
    );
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
    features: {
      write: true,
      translate: true,
      suggest: true,
      generate: true,
      dataset: true,
      chart: true,
      assistant: true,
    },
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  state.agentScript = script;
  // 13 étapes : 26 textes (titre et texte de chaque étape)
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const n0 = state.tables.steps.filter((s) => s.demo_id === DEMO).length;
  for (let i = 0; i < 13 - n0; i++)
    state.tables.steps.push({
      ...base,
      id: `0b5c1f0e-0000-4000-8000-0000000005${String(i).padStart(2, '0')}`,
      kind: 'text',
      title: `Étape fictive ${i + 1}`,
      body: 'Texte fictif.',
      image_path: null,
      position: n0 + i,
    });
  steps = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((a, c) => a.position - c.position);
  const before = JSON.stringify(steps.map((s) => [s.title, s.body]));
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  await panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' }).click();
  await page.getByRole('menuitemradio', { name: /Appliquer et me laisser annuler/ }).click();
  const field = panel.getByLabel('Message à l’assistant');
  const now = () =>
    JSON.stringify(
      state.tables.steps
        .filter((s) => s.demo_id === DEMO)
        .sort((a, c) => a.position - c.position)
        .map((s) => [s.title, s.body]),
    );

  // ===== 1. 25 éléments : appliqué directement, sans fenêtre =====
  await field.fill('Réécris 25 textes');
  await field.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(800);
  ok(
    (await page.locator('dialog[open]').count()) === 0 &&
      now().includes('Vingt-cinq 25') &&
      !now().includes('Vingt-cinq 26'),
    '25 éléments : appliqués directement en mode Appliquer, sans fenêtre',
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(now() === before, '25 éléments : « Tout annuler » rétablit tout');

  // ===== 2. 26 éléments : fenêtre « Modifier 26 textes ? », rien avant le clic =====
  const calls0 = state.agentCalls.length;
  await field.fill('Réécris tous les textes');
  await field.press('Enter');
  const dlg = page.getByRole('dialog', { name: /^Modifier 26/ });
  await dlg.waitFor();
  await sleep(300);
  const focus = await page.evaluate(() => document.activeElement?.textContent?.trim());
  ok(
    now() === before && focus === 'Annuler',
    `26 éléments : fenêtre, rien de changé avant le clic, focus sur « Annuler » (${focus})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-seuil${sfx}.png` });
  const body = (await dlg.locator('p').first().innerText()).replace(/[\u00a0\u202f]/g, ' ');
  ok(
    body ===
      'Au-delà de 25 éléments modifiés en une fois, une confirmation est demandée. Vous pourrez tout rétablir avec « Annuler ».',
    `fenêtre du seuil : la phrase dit pourquoi (${body})`,
  );
  const waiting = (
    await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__row').first().innerText()
  ).replace(/\s+/g, ' ');
  ok(waiting === 'À confirmer Réécrire 26 textes', `ligne à l’infinitif : « ${waiting} »`);
  const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(axe.violations.length === 0, `axe, fenêtre du seuil (${axe.violations.map((v) => v.id).join(', ')})`);
  await dlg.getByRole('button', { name: /^Modifier 26/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(500);
  const next = state.agentCalls[calls0 + 1];
  ok(
    now().includes('Nouveau 26') &&
      next?.confirms?.[0]?.id === 'tu_26' &&
      next.confirms[0].value === 'conf-bulk' &&
      /^Modifier 26/.test(next.confirms[0].label),
    `26 éléments : appliqués après le clic, clic rendu au serveur (${JSON.stringify(next && next.confirms)})`,
  );
  const doneRow = (
    await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__row').first().innerText()
  ).replace(/\s+/g, ' ');
  ok(doneRow === 'Faite 26 textes réécrits', `ligne au participe : « ${doneRow} »`);
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(now() === before, '26 éléments : « Tout annuler » rétablit tout');

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

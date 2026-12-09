/**
 * AGENT-01 C3 (spec agent-01-confirmations.md §1, §2) : accès à la démo par l'agent, toujours avec la fenêtre.
 *  - mot de passe : fenêtre « Protéger la démo par un mot de passe ? », focus dans le champ, bouton désactivé sous
 *    8 caractères, Entrée enregistre ; la valeur n'apparaît dans aucune requête vers la tâche agent ni dans le journal ;
 *  - mode d'accès : « Passer l’accès à « Toute personne avec le lien » ? », « Changer l’accès » ;
 *  - domaines autorisés : « Autoriser 2 domaines ? » et leur liste.
 * Faux Supabase et fausse tâche agent (SSE scripté). Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const SECRET = 'motdepasse-fictif-e2e';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const usage = { input: 10, output: 5 };
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r5', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, confirm }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est noté.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/mot de passe/i.test(text))
    return toolTurn(body, { id: 'tu_pw', name: 'set_password', input: {} }, 'conf-pw');
  if (/lien public/i.test(text))
    return toolTurn(body, { id: 'tu_ac', name: 'set_access_mode', input: { mode: 'link' } }, 'conf-ac');
  if (/autorise/i.test(text))
    return toolTurn(
      body,
      { id: 'tu_dom', name: 'set_allowed_domains', input: { domains: ['acme.example', 'globex.example'] } },
      'conf-dom',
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
  // Toute requête envoyée par la page, pour vérifier que le mot de passe ne va jamais à la tâche agent
  const sent = [];
  page.on('request', (r) => sent.push({ url: r.url(), body: r.postData() || '' }));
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
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const access = () => (state.tables.demo_access || []).find((x) => x.demo_id === DEMO) || {};
  const ask = async (text, n) => {
    await field.fill(text);
    await field.press('Enter');
    return n;
  };

  // ===== 1. Mot de passe tapé par la personne =====
  await ask('Protège la démo par un mot de passe');
  const pw = page.getByRole('dialog', { name: /^Protéger la démo par un mot de passe/ });
  await pw.waitFor();
  await sleep(200);
  const save = pw.getByRole('button', { name: 'Enregistrer le mot de passe' });
  const focusType = await page.evaluate(() => document.activeElement?.getAttribute('autocomplete'));
  ok(
    focusType === 'new-password' && (await save.isDisabled()),
    `mot de passe : focus dans le champ, bouton désactivé avant 8 caractères (${focusType})`,
  );
  await page.keyboard.type('court');
  ok(await save.isDisabled(), 'mot de passe : 5 caractères, bouton toujours désactivé');
  await pw.locator('input[autocomplete="new-password"]').fill(SECRET);
  ok(!(await save.isDisabled()), 'mot de passe : 8 caractères ou plus, bouton actif');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-motdepasse${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axe.violations.length === 0,
    `axe, fenêtre du mot de passe (${axe.violations.map((v) => v.id).join(', ')})`,
  );
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(400);
  const toAgent = sent.filter((r) => /functions\/v1\/ai/.test(r.url));
  const leaked = toAgent.some((r) => r.body.includes(SECRET));
  const inLog = JSON.stringify(state.tables.demo_agent_log || []).includes(SECRET);
  const row = (await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' ');
  ok(
    access().password === SECRET &&
      access().mode === 'password' &&
      !leaked &&
      !inLog &&
      !row.includes(SECRET),
    `mot de passe : enregistré, mode « Avec un mot de passe », absent des ${toAgent.length} requêtes à l’agent, du journal et de la carte`,
  );
  ok(row.includes('Accès · Mot de passe enregistré'), `carte : « ${row.slice(0, 80)} »`);

  // ===== 2. Mode d'accès =====
  await ask('Repasse en lien public');
  const mode = page.getByRole('dialog', { name: /^Passer l’accès à/ });
  await mode.waitFor();
  await sleep(200);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-acces${sfx}.png` });
  ok(access().mode === 'password', 'mode d’accès : rien ne change avant le clic');
  await mode.getByRole('button', { name: 'Changer l’accès' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(400);
  ok(
    access().mode === 'link',
    `mode d’accès : « Toute personne avec le lien » après le clic (${access().mode})`,
  );

  // ===== 3. Domaines autorisés =====
  await ask('Autorise acme.example et globex.example');
  const dom = page.getByRole('dialog', { name: /^Autoriser 2/ });
  await dom.waitFor();
  const items = await dom.locator('li').allInnerTexts();
  const domBody = await dom.locator('p').first().innerText();
  ok(
    domBody ===
      'Seules les personnes qui confirment une adresse e-mail de ces domaines pourront voir la démo.',
    `domaines : la phrase de la fenêtre (${domBody})`,
  );
  const domWait = (
    await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__row').first().innerText()
  ).replace(/\s+/g, ' ');
  ok(domWait === 'À confirmer Accès · Autoriser 2 domaines', `ligne à l’infinitif : « ${domWait} »`);
  await dom.getByRole('button', { name: /^Autoriser 2/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 3);
  await sleep(400);
  ok(
    JSON.stringify(items) === '["acme.example","globex.example"]' &&
      JSON.stringify(access().domains || []) === '["acme.example","globex.example"]',
    `domaines : liste dans la fenêtre, enregistrés après le clic (${JSON.stringify(access().domains)})`,
  );
  const domDone = (
    await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__row').first().innerText()
  ).replace(/\s+/g, ' ');
  ok(domDone === 'Faite Accès · 2 domaines autorisés', `ligne au participe : « ${domDone} »`);

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

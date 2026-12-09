/**
 * AGENT-01 C2 (spec agent-01-confirmations.md §1) : publier et dépublier par l'agent, toujours avec la fenêtre.
 *  - dépublier : fenêtre « Dépublier « Démo CRM » ? », clic → démo hors ligne ; pas de « Tout annuler » ;
 *  - publier : fenêtre « Publier « Démo CRM » ? », clic → le dialogue de publication de l'éditeur (avertissement RGPD)
 *    s'ouvre ; rien n'est publié tant que la personne ne l'a pas confirmé ;
 *  - Échap dans la fenêtre de l'agent : le dialogue de publication ne s'ouvre pas, « Rien n’a été publié. ».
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
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r4', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, confirm }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
let n = 0;
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est noté.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  n++;
  if (/dépublie/i.test(text))
    return toolTurn(body, { id: `tu_u${n}`, name: 'unpublish_demo', input: {} }, `conf-u${n}`);
  if (/publie/i.test(text))
    return toolTurn(body, { id: `tu_p${n}`, name: 'publish_demo', input: {} }, `conf-p${n}`);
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
  const demo = () => state.tables.demos.find((d) => d.id === DEMO);
  demo().status = 'published';
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  await panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' }).click();
  await page.getByRole('menuitemradio', { name: /Appliquer et me laisser annuler/ }).click();
  const field = panel.getByLabel('Message à l’assistant');
  const plain = (x) => String(x ?? '').replace(/[  ]/g, ' ');

  // ===== 1. Dépublier =====
  await field.fill('Dépublie la démo');
  await field.press('Enter');
  const un = page.getByRole('dialog', { name: /^Dépublier/ });
  await un.waitFor();
  await sleep(200);
  const unText = plain((await un.innerText()).replace(/\s+/g, ' '));
  ok(
    demo().status === 'published' &&
      unText.includes('Dépublier « Démo CRM » ?') &&
      unText.includes('Le lien affichera « Démo indisponible » jusqu’à la prochaine publication.'),
    `dépublier : fenêtre, démo encore en ligne avant le clic (« ${unText.slice(0, 120)}… »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-depublier${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axe.violations.length === 0,
    `axe, fenêtre « Dépublier » (${axe.violations.map((v) => v.id).join(', ')})`,
  );
  await un.getByRole('button', { name: 'Dépublier', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(400);
  const card1 = panel.locator('.ai-ag-act').last();
  ok(
    demo().status === 'draft' &&
      (await card1.getByRole('button', { name: 'Tout annuler' }).count()) === 0 &&
      (await card1.innerText()).includes('Démo dépubliée'),
    'dépublier : démo hors ligne après le clic, ligne « Démo dépubliée », pas de « Tout annuler »',
  );

  // ===== 2. Publier : le clic ouvre le dialogue de publication de l'éditeur (RGPD) =====
  await field.fill('Publie la démo');
  await field.press('Enter');
  const pub = page.getByRole('dialog', { name: /^Publier .*Démo CRM/ });
  await pub.waitFor();
  await sleep(200);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-publier${sfx}.png` });
  await pub.getByRole('button', { name: 'Publier', exact: true }).click();
  const gdpr = page.getByRole('dialog', { name: /Publier en accès public/ });
  await gdpr.waitFor();
  ok(
    demo().status === 'draft',
    'publier : le dialogue de publication de l’éditeur (RGPD) s’ouvre, rien de publié avant',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-publier-rgpd${sfx}.png` });
  await page.keyboard.press('Escape');
  await gdpr.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  ok(demo().status === 'draft', 'publier : dialogue RGPD fermé, la démo reste hors ligne');

  // ===== 3. Échap dans la fenêtre de l'agent : le dialogue de publication ne s'ouvre pas =====
  await field.fill('Publie la démo maintenant');
  await field.press('Enter');
  const pub2 = page.getByRole('dialog', { name: /^Publier .*Démo CRM/ });
  await pub2.waitFor();
  await sleep(200);
  await page.keyboard.press('Escape');
  await pub2.waitFor({ state: 'detached' });
  await sleep(500);
  const rtext = (await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' ');
  ok(
    (await page.getByRole('dialog', { name: /Publier en accès public/ }).count()) === 0 &&
      rtext.includes('Annulée par vous') &&
      rtext.includes('Rien n’a été publié.'),
    `Échap : pas de dialogue de publication, « Rien n’a été publié. » (${rtext.slice(0, 100)})`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

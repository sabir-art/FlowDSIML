/**
 * AGENT-01 C2 (spec agent-01-confirmations.md §1) : publier et dépublier par l'agent, toujours avec la fenêtre.
 *  - dépublier : fenêtre « Dépublier « Démo CRM » ? », clic → démo hors ligne ; pas de « Tout annuler » ;
 *  - publier : le dialogue de publication de l'éditeur s'ouvre directement (pas de fenêtre de l'agent) ; Échap → rien
 *    n'est publié, « Annulée par vous » ; « Publier en public » → « Démo publiée », clic rendu au serveur.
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
  if (/vérifie/i.test(text))
    return [
      ...(body.run
        ? []
        : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r4', mode: body.mode, level: 'balanced' }]]),
      ['card', { cardId: 'tu_chk', tool: 'check_demo' }],
      ['tool_input', { cardId: 'tu_chk', input: {} }],
      ['card', { cardId: 'tu_diff', tool: 'get_publish_diff' }],
      ['tool_input', { cardId: 'tu_diff', input: {} }],
      [
        'done',
        {
          stopReason: 'tool_use',
          usage,
          content: [
            { type: 'tool_use', id: 'tu_chk', name: 'check_demo', input: {} },
            { type: 'tool_use', id: 'tu_diff', name: 'get_publish_diff', input: {} },
          ],
          run: 'jeton-fictif-e2e',
        },
      ],
    ];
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

  // ===== 2. Publier puis fermer : le dialogue de l'éditeur s'ouvre directement ; Échap, rien n'est publié =====
  await field.fill('Publie la démo');
  await field.press('Enter');
  const gdpr = page.getByRole('dialog', { name: /Publier en accès public/ });
  await gdpr.waitFor();
  // Fondu d'ouverture terminé : le rendu réel du dialogue (fond opaque)
  await sleep(500);
  const pending = (await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' ');
  ok(
    (await page.getByRole('dialog', { name: /^Publier .*Démo CRM/ }).count()) === 0 &&
      pending.includes('À confirmer') &&
      demo().status === 'draft',
    `publier : une seule fenêtre, celle de l’éditeur ; ligne « À confirmer » (${pending.slice(0, 80)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-publier-rgpd${sfx}.png` });
  const bg = await gdpr.evaluate((el) => getComputedStyle(el).backgroundColor);
  ok(!/rgba\(.*, 0(\.\d+)?\)$/.test(bg) && bg !== 'transparent', `dialogue de publication opaque (${bg})`);
  await page.keyboard.press('Escape');
  await gdpr.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(300);
  const rtext = (await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' ');
  ok(
    demo().status === 'draft' && rtext.includes('Annulée par vous') && rtext.includes('Rien n’a été publié.'),
    `Échap : rien de publié, « Annulée par vous · Rien n’a été publié. » (${rtext.slice(0, 90)})`,
  );

  // ===== 3. Publier jusqu'au bout : la ligne dit « Démo publiée », le clic est rendu au serveur =====
  const calls0 = state.agentCalls.length;
  await field.fill('Publie la démo pour de bon');
  await field.press('Enter');
  const gdpr2 = page.getByRole('dialog', { name: /Publier en accès public/ });
  await gdpr2.waitFor();
  for (const box of await gdpr2.getByRole('checkbox').all()) await box.check();
  await gdpr2.getByRole('button', { name: 'Publier en public' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 3, null, {
    timeout: 30000,
  });
  await sleep(300);
  const next = state.agentCalls[calls0 + 1];
  const done = (await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' ');
  ok(
    demo().status === 'published' &&
      done.includes('Faite') &&
      done.includes('Démo publiée') &&
      next?.confirms?.[0]?.label === 'Publier en public',
    `publier : démo publiée par le dialogue, ligne « Démo publiée », clic rendu au serveur (${JSON.stringify(next && next.confirms)})`,
  );

  // ===== 4. « Vérifier » et différences avec la version en ligne : lecture seule, rendue au modèle =====
  const calls1 = state.agentCalls.length;
  const status1 = demo().status;
  // Après la publication, l'éditeur ouvre « Partager » : on le ferme pour revenir au panneau
  const share = page.getByRole('dialog', { name: /^Partager/ });
  if (await share.isVisible().catch(() => false)) {
    await page.keyboard.press('Escape');
    await share.waitFor({ state: 'detached' });
  }
  await field.fill('Vérifie la démo et dis-moi ce qui a changé depuis la publication');
  await field.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 4, null, {
    timeout: 30000,
  });
  const back = state.agentCalls[calls1 + 1]?.messages.at(-1).content ?? [];
  const resOf = (id) => {
    const r = back.find((c) => c.type === 'tool_result' && c.tool_use_id === id);
    return r ? JSON.parse(r.content) : null;
  };
  const chk = resOf('tu_chk');
  const diff = resOf('tu_diff');
  ok(
    chk?.canPublish === true && chk.blocking === null && Array.isArray(chk.toComplete),
    `check_demo : contrôles du bouton « Publier » rendus au modèle (${JSON.stringify(chk).slice(0, 120)})`,
  );
  ok(
    diff?.published === true && diff.unchanged === true && diff.version === 1 && demo().status === status1,
    `get_publish_diff : version en ligne lue, rien de changé depuis, rien d’écrit (${JSON.stringify(diff)})`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

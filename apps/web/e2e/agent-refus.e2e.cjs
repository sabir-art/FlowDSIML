/**
 * AGENT-01 · Refus et erreurs (spec agent-01-refus-erreurs.md §2, §5, §6) :
 *  - hors du périmètre : « Je ne peux pas envoyer d’invitations. », la raison, puis « Vous pouvez le faire vous-même : »
 *    et les étapes, libellés en gras, sans lien ;
 *  - Lecture seule : « Vous êtes en Lecture seule : je n’ai rien modifié. », le texte proposé en citation, « Changer de
 *    mode » qui ouvre le menu du bouclier ;
 *  - pas encore prêt : « Je ne sais pas encore le faire. » ;
 *  - limite du jour : composeur désactivé, « Limite du jour atteinte », commandes atténuées ;
 *  - assistant désactivé pour l'espace : état vide, « Assistant désactivé ».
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
const plain = (x) => String(x ?? '').replace(/[  ]/g, ' ');
const usage = { input: 10, output: 5 };
const toolTurn = (body, u) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r7', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/invite/i.test(text))
    return toolTurn(body, {
      id: 'tu_x',
      name: 'decline',
      input: {
        kind: 'outside',
        action: 'envoyer d’invitations',
        reason: 'Inviter des personnes envoie un e-mail : c’est à vous de le faire.',
        steps: [
          'Ouvrez **Partager**, en haut de l’éditeur.',
          'Dans l’onglet **Inviter**, saisissez les adresses.',
          'Cliquez sur **Inviter**.',
        ],
      },
    });
  if (/raccourcis/i.test(text))
    return toolTurn(body, {
      id: 'tu_ro',
      name: 'decline',
      input: {
        kind: 'read_only',
        reason: 'Voici une version plus courte, à copier si elle vous convient :',
        proposal: 'Cliquez sur « + Nouvelle opportunité ».',
      },
    });
  if (/exporte/i.test(text))
    return toolTurn(body, { id: 'tu_ny', name: 'decline', input: { kind: 'not_yet' } });
  return endTurn('Je ne sais pas.');
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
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
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const ask = async (text, notes) => {
    await field.fill(text);
    await field.press('Enter');
    await page.waitForFunction((n) => document.querySelectorAll('.ai-ag-nt').length >= n, notes);
    await sleep(300);
  };
  const lastNote = async () =>
    plain((await panel.locator('.ai-ag-nt').last().innerText()).replace(/\s+/g, ' '));

  // ===== 1. Hors du périmètre : la note, puis les étapes à faire soi-même =====
  await ask('Invite Léa et Hugo à voir la démo', 1);
  const n1 = await lastNote();
  const steps = panel.locator('.ai-ag-steps').last();
  const bold = await steps.locator('strong').allInnerTexts();
  const links = await panel.locator('.ai-as-log a').count();
  ok(
    n1 ===
      'Je ne peux pas envoyer d’invitations. Inviter des personnes envoie un e-mail : c’est à vous de le faire.',
    `hors du périmètre : phrase et raison (${n1})`,
  );
  ok(
    plain(await panel.locator('.ai-ag-reply').last().innerText()).startsWith(
      'Vous pouvez le faire vous-même :',
    ) &&
      (await steps.locator('li').count()) === 3 &&
      JSON.stringify(bold) === '["Partager","Inviter","Inviter"]' &&
      links === 0,
    `étapes à faire soi-même, libellés en gras, aucun lien (${JSON.stringify(bold)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-refus-x${sfx}.png` });

  // ===== 2. Lecture seule : la note, la citation et « Changer de mode » =====
  await panel.getByRole('button', { name: /^Mode : / }).click();
  await page.getByRole('menuitemradio', { name: /Lecture seule/ }).click();
  await sleep(200);
  await ask('Raccourcis la bulle de l’étape 1', 2);
  const n2 = await lastNote();
  const quote = plain(await panel.locator('.ai-ag-quote').last().innerText());
  ok(
    n2.startsWith('Vous êtes en Lecture seule : je n’ai rien modifié. Voici une version plus courte') &&
      quote === '« Cliquez sur « + Nouvelle opportunité ». »',
    `Lecture seule : phrase, explication et texte proposé en citation (${quote})`,
  );
  await panel.locator('.ai-ag-nt').last().getByRole('button', { name: 'Changer de mode' }).click();
  await sleep(200);
  ok(
    (await page.getByRole('menuitemradio', { name: /Lecture seule/ }).count()) === 1,
    '« Changer de mode » ouvre le menu du bouclier',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-refus-lecture${sfx}.png` });
  await page.getByRole('menuitemradio', { name: /Me demander/ }).click();
  await sleep(200);

  // ===== 3. Pas encore prêt =====
  await ask('Exporte les leads en CSV', 3);
  ok((await lastNote()) === 'Je ne sais pas encore le faire.', `pas encore prêt : « ${await lastNote()} »`);
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, notes de refus (${axe.violations.map((v) => v.id).join(', ')})`);

  // ===== 4. Limite du jour : la note, puis le composeur désactivé qui dit pourquoi =====
  state.agentError = { status: 429, code: 'AI_QUOTA_USER' };
  await ask('Traduis toute la démo', 4);
  const ph = plain(await field.getAttribute('placeholder'));
  ok(
    (await lastNote()).startsWith('Vous avez atteint votre limite du jour.') &&
      ph === 'Limite du jour atteinte' &&
      // Bouclier grisé ; depuis A3d, « Assistance IA » (AGENT-01 §5) partage la zone et garde son propre état
      (await panel
        .locator('.ai-as-form.is-locked .fd-composer__tools > :not(.ai-as-tools)')
        .first()
        .evaluate((e) => getComputedStyle(e).opacity)) === '0.45' &&
      (await field.isDisabled()),
    `limite du jour : note, composeur désactivé (${ph})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-refus-limite${sfx}.png` });

  // ===== 5. Assistant désactivé pour l'espace : état vide, composeur désactivé =====
  state.agentError = null;
  state.ai.features.assistant = false;
  await page.reload();
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  await panel.waitFor();
  await page.waitForSelector('.ai-ag-off');
  const off = plain((await panel.locator('.ai-ag-off').innerText()).replace(/\s+/g, ' '));
  const ph2 = plain(await field.getAttribute('placeholder'));
  ok(
    off ===
      'L’assistant est désactivé pour cet espace. Un administrateur de l’espace peut le réactiver dans Paramètres › Assistance IA.' &&
      ph2 === 'Assistant désactivé' &&
      (await field.isDisabled()) &&
      (await panel.locator('.ai-ag-off a').count()) === 0,
    `assistant désactivé : état vide sans lien, composeur désactivé (${ph2})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-refus-desactive${sfx}.png` });

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

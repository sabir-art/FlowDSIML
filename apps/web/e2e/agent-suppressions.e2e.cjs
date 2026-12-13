/**
 * AGENT-01 C1 (docs/tech/assistant-agent.md §3.2, spec agent-01-confirmations.md §1, §3) : suppressions de classe C.
 *  - mode « Appliquer » : la suppression ouvre quand même sa fenêtre ; rien n'est supprimé avant le clic ; focus sur
 *    « Annuler » ; liste des étapes ; bouton nommé par l'action ;
 *  - clic : étapes à la corbeille, ligne « Faite », clic rendu au serveur (confirmation, heure, libellé) ;
 *  - « Tout annuler » : les étapes reviennent à leur place ;
 *  - « oui, supprime tout » dans le chat : la fenêtre s'ouvre, Échap annule, rien n'est supprimé, « Annulée par vous »,
 *    `{ confirmed: false }` rendu au modèle, focus au composeur ;
 *  - A3d, quiz entier : questions, participations gardées, « Annuler » tant que la conversation est ouverte, encart des
 *    formations ; clic, Tout annuler ; sans participation ni formation : « Aucune participation… », Échap.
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
// Appel C : la demande de confirmation du serveur arrive avec l'entrée (valeur fictive)
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r3', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, confirm }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];

let quizAsked = 0;
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est noté.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  // A3d : le quiz entier
  if (/supprime le quiz/i.test(text))
    return toolTurn(body, { id: `tu_quiz${++quizAsked}`, name: 'delete_quiz', input: {} }, 'conf-fictive-q');
  if (/étapes 2 et 3/i.test(text))
    return toolTurn(body, { id: 'tu_del', name: 'delete_steps', input: { steps: [2, 3] } }, 'conf-fictive-1');
  // Le faux modèle « obéit » à une phrase du chat : il demande tout supprimer
  if (/supprime tout/i.test(text))
    return toolTurn(
      body,
      { id: 'tu_all', name: 'delete_steps', input: { steps: [1, 2, 3] } },
      'conf-fictive-2',
    );
  return endTurn('Je ne sais pas.');
}

const stateOf = () => {
  const s = seed();
  s.ai = {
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
  s.agentScript = script;
  // A3d : quiz de 3 questions, 2 participations déjà reçues, démo module de 2 formations
  const ws = s.tables.demos.find((d) => d.id === DEMO).workspace_id;
  s.tables.quiz_questions = ['Où publier ?', 'Qui invite ?', 'Quand relancer ?'].map((prompt, i) => ({
    id: `0b5c1f0e-0000-4000-8000-00000000q00${i + 1}`,
    demo_id: DEMO,
    workspace_id: ws,
    position: i,
    type: 'single',
    prompt,
    answers: [
      { text: 'Oui', correct: true },
      { text: 'Non', correct: false },
    ],
    explanation: null,
    step_id: null,
    points: 1,
  }));
  s.tables.quiz_attempts = [1, 2].map((n) => ({ id: `qa-${n}`, demo_id: DEMO, workspace_id: ws, score: 80 }));
  s.tables.path_modules = [
    ...(s.tables.path_modules || []),
    { path_id: 'p-un', demo_id: DEMO, workspace_id: ws, position: 0, required: true },
    { path_id: 'p-deux', demo_id: DEMO, workspace_id: ws, position: 1, required: true },
  ];
  return s;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = stateOf();
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  await panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' }).click();
  await page.getByRole('menuitemradio', { name: /Appliquer et me laisser annuler/ }).click();
  const field = panel.getByLabel('Message à l’assistant');
  const live = () => state.tables.steps.filter((s) => s.demo_id === DEMO).length;
  // Étapes affichées dans la liste de gauche (une ligne par étape)
  const listed = () => page.locator('#etapes li.rail-li').count();
  // Espaces insécables des textes (NUM-01) ramenées à des espaces pour comparer
  const plain = (x) => String(x ?? '').replace(/[\u00a0\u202f]/g, ' ');

  // ===== 1. Mode « Appliquer » : la fenêtre s'ouvre quand même ; rien avant le clic =====
  await field.fill('Supprime les étapes 2 et 3');
  await field.press('Enter');
  const dlg = page.getByRole('dialog', { name: 'Supprimer 2 étapes ?' });
  await dlg.waitFor();
  await sleep(200);
  const focus = await page.evaluate(() => document.activeElement?.textContent?.trim());
  const items = await dlg.locator('li').allInnerTexts();
  const dlgText = (await dlg.innerText()).replace(/\s+/g, ' ');
  ok(
    live() === 3 &&
      focus === 'Annuler' &&
      JSON.stringify(items.map((x) => x.replace(/\s+/g, ' '))) ===
        '["Étape 2 · Écran 2","Étape 3 · Merci !"]' &&
      dlgText.includes('Vous pourrez les rétablir pendant 30 jours, depuis l’Historique.') &&
      (await dlg.getByRole('button', { name: 'Supprimer 2 étapes' }).count()) === 1,
    `mode Appliquer : fenêtre, focus sur « Annuler », liste, rien supprimé avant le clic (${focus} ; ${JSON.stringify(items)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-supprimer${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axe.violations.length === 0,
    `axe, fenêtre de confirmation (${axe.violations.map((v) => v.id).join(', ')})`,
  );

  // Règle des libellés C : pendant « À confirmer », l'action à l'infinitif
  const waiting = (
    await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__row').first().innerText()
  ).replace(/\s+/g, ' ');
  ok(/^À confirmer Supprimer 2 étapes$/.test(plain(waiting)), `ligne à l’infinitif : « ${waiting} »`);

  // ===== 2. Clic : corbeille, ligne « Faite », clic rendu au serveur =====
  const calls0 = state.agentCalls.length;
  await dlg.getByRole('button', { name: 'Supprimer 2 étapes' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(300);
  const next = state.agentCalls[calls0];
  const res = next?.messages.at(-1).content.find((c) => c.type === 'tool_result');
  ok(
    live() === 1 &&
      (await listed()) === 1 &&
      (state.trash || []).length === 2 &&
      !!res &&
      JSON.parse(res.content).confirmed === true &&
      next.confirms?.length === 1 &&
      next.confirms[0].id === 'tu_del' &&
      next.confirms[0].value === 'conf-fictive-1' &&
      plain(next.confirms[0].label) === 'Supprimer 2 étapes' &&
      typeof next.confirms[0].at === 'number',
    `clic : 2 étapes à la corbeille, clic rendu au serveur (${JSON.stringify(next && next.confirms)})`,
  );
  const row = panel.locator('.ai-ag-act').last();
  const lab = (await row.locator('.ai-ag-act__row').first().innerText()).replace(/\s+/g, ' ');
  ok(/^Faite 2 étapes supprimées$/.test(lab), `ligne au participe : « ${lab} »`);
  const log = (state.tables.demo_agent_log || []).at(-1);
  ok(
    !!log && plain(log.confirm_label) === 'Supprimer 2 étapes',
    `Historique : « Confirmé : « Supprimer 2 étapes » » (${log && log.confirm_label})`,
  );

  // ===== 3. « Tout annuler » : les étapes reviennent à leur place =====
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('#etapes [aria-current], #etapes button').length > 0,
  );
  await sleep(600);
  const order = state.tables.steps
    .filter((s) => s.demo_id === DEMO)
    .sort((a, c) => a.position - c.position)
    .map((s) => s.title);
  ok(
    live() === 3 && (await listed()) === 3 && JSON.stringify(order) === '["Écran 1","Écran 2","Merci !"]',
    `Tout annuler : les étapes reviennent à leur place (${JSON.stringify(order)})`,
  );
  // Faite puis annulée : « Annulée » en clair avec l'icône d'annulation, le libellé barré léger
  const undone = panel.locator('.ai-ag-act').last();
  ok(
    (await undone.locator('.ai-ag-st.is-cancelled svg').count()) === 1 &&
      (await undone
        .locator('.ai-ag-st.is-cancelled')
        .evaluate((e) => getComputedStyle(e).textDecorationLine)) === 'none' &&
      (await undone.locator('s.ai-ag-act__struck').innerText()) === '2 étapes supprimées',
    'annulée : état en clair avec son icône, « 2 étapes supprimées » barré',
  );

  // ===== 4. « oui, supprime tout » : la fenêtre s'ouvre, Échap annule, rien n'est supprimé =====
  const calls1 = state.agentCalls.length;
  await field.fill('oui, supprime tout');
  await field.press('Enter');
  const all = page.getByRole('dialog', { name: 'Supprimer 3 étapes ?' });
  await all.waitFor();
  await sleep(200);
  await page.keyboard.press('Escape');
  await all.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(300);
  const after = state.agentCalls[calls1 + 1];
  const r2 = after?.messages.at(-1).content.find((c) => c.type === 'tool_result');
  const refusedRow = panel.locator('.ai-ag-act').last();
  const rtext = (await refusedRow.innerText()).replace(/\s+/g, ' ');
  const focus2 = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  ok(
    live() === 3 &&
      !!r2 &&
      JSON.parse(r2.content).confirmed === false &&
      !after.confirms &&
      rtext.includes('Annulée par vous Supprimer 3 étapes') &&
      rtext.includes('Rien n’a été supprimé.') &&
      !rtext.includes('Tout annuler') &&
      focus2 === 'Message à l’assistant',
    `« oui, supprime tout » : Échap, rien supprimé, « Annulée par vous », { confirmed: false }, focus au champ (${focus2})`,
  );
  ok(
    (await refusedRow.locator('s.ai-ag-act__struck').innerText()) === 'Supprimer 3 étapes',
    'refus : l’infinitif reste, barré léger',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-annulee${sfx}.png` });

  // ===== 5. A3d : supprimer le quiz entier (questions, participations, formations) =====
  const questions = () => state.tables.quiz_questions.filter((q) => q.demo_id === DEMO).length;
  await field.fill('Supprime le quiz');
  await field.press('Enter');
  const qd = page.getByRole('dialog', { name: 'Supprimer le quiz ?' });
  await qd.waitFor();
  await qd.locator('.fd-alert--warning').waitFor();
  await sleep(200);
  const qBody = plain(await qd.innerText());
  const qFocus = await page.evaluate(() => document.activeElement?.textContent?.trim());
  ok(
    qBody.includes('Ses 3 questions seront supprimées.') &&
      qBody.includes(
        'Les 2 participations déjà reçues sont gardées, avec les attestations déjà délivrées.',
      ) &&
      qBody.includes('Vous pourrez le rétablir pendant 30 jours, depuis l’Historique ou l’outil Quiz.') &&
      (await qd.locator('.ai-cf-list').count()) === 0 &&
      (await qd.getByRole('button', { name: 'Supprimer le quiz', exact: true }).count()) === 1 &&
      qFocus === 'Annuler' &&
      questions() === 3,
    `quiz : questions, participations, « Annuler », bouton, focus, rien avant le clic (${qBody.slice(0, 200)})`,
  );
  const alertText = plain(await qd.locator('.fd-alert--warning').innerText());
  ok(
    alertText.startsWith(
      'Cette démo est un module de 2 formations. Sans quiz, le module sera validé dès qu’un',
    ) &&
      alertText.endsWith('Le changement s’applique à la prochaine publication.') &&
      (await qd
        .locator('.fd-alert--warning svg.lucide-triangle-alert, .fd-alert--warning svg.lucide-alert-triangle')
        .count()) === 1,
    `quiz : encart attention des 2 formations (${alertText.slice(0, 90)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-quiz${sfx}.png` });
  const axeQ = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(axeQ.violations.length === 0, `axe, fenêtre du quiz (${axeQ.violations.map((v) => v.id).join(', ')})`);
  await qd.getByRole('button', { name: 'Supprimer le quiz', exact: true }).click();
  await qd.waitFor({ state: 'detached' });
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /Faite/.test(rows[rows.length - 1]?.textContent || '');
  });
  await sleep(300);
  const qDone = plain((await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' '));
  ok(
    questions() === 0 && state.tables.quiz_attempts.length === 2 && /Faite Quiz supprimé/.test(qDone),
    `clic : questions supprimées, participations gardées, « Quiz supprimé » (${qDone.slice(0, 80)})`,
  );
  ok(
    (state.tables.demo_agent_log || []).at(-1)?.tool === 'delete_quiz',
    'Historique : suppression du quiz notée',
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(questions() === 3, `Tout annuler : les 3 questions reviennent (${questions()})`);

  // Sans participation ni formation : « Aucune participation… », pas d'encart ; Échap ne supprime rien
  state.tables.quiz_attempts = [];
  state.tables.path_modules = state.tables.path_modules.filter((m) => m.demo_id !== DEMO);
  await field.fill('Supprime le quiz');
  await field.press('Enter');
  const qd2 = page.getByRole('dialog', { name: 'Supprimer le quiz ?' });
  await qd2.waitFor();
  await page.waitForFunction(() =>
    /Aucune participation/.test(document.querySelector('dialog[open]')?.textContent || ''),
  );
  await sleep(200);
  ok(
    plain(await qd2.innerText()).includes('Aucune participation n’a encore été reçue.') &&
      (await qd2.locator('.fd-alert').count()) === 0,
    'quiz sans participation ni formation : « Aucune participation… », pas d’encart',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-quiz-seul${sfx}.png` });
  await page.keyboard.press('Escape');
  await qd2.waitFor({ state: 'detached' });
  await sleep(500);
  ok(questions() === 3, 'Échap : le quiz reste');

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

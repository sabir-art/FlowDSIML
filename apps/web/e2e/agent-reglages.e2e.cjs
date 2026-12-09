/**
 * AGENT-01 A3d (docs/tech/assistant-agent.md §1.5, §1.6) : quiz, voix off et design de la démo par l'agent, mode
 * « Appliquer ».
 *  - thème (couleur principale, arrondi) et voix off (lecteur Orbe) : seules les clés demandées changent ;
 *  - script de la voix off d'une étape ; question ajoutée au quiz, puis son énoncé modifié ;
 *  - aperçu en mots (« Bulle → Orbe », « 20 px → 8 px ») ; « Tout annuler » remet tout comme avant (question retirée).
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
const toolTurn = (body, u) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r4', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];

function script(body, _n, state) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est fait.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/thème/i.test(text))
    return toolTurn(body, { id: 'tu_t', name: 'set_theme', input: { primary: '#1F6FEB', radius: 8 } });
  if (/orbe/i.test(text))
    return toolTurn(body, { id: 'tu_v', name: 'set_voice_settings', input: { player: 'orb' } });
  if (/script/i.test(text))
    return toolTurn(body, {
      id: 'tu_s',
      name: 'set_voice_script',
      input: { step: 1, script: 'Bienvenue dans la démo.' },
    });
  if (/ajoute une question/i.test(text))
    return toolTurn(body, {
      id: 'tu_q',
      name: 'add_questions',
      input: { questions: [{ text: 'Où publier ?', answers: ['Partager', 'Réglages'], correct: 0 }] },
    });
  if (/reformule/i.test(text)) {
    const q = (state.tables.quiz_questions || [])[0];
    return toolTurn(body, {
      id: 'tu_r',
      name: 'set_question',
      input: { question: q ? q.id : 'inconnue', text: 'Depuis quel bouton publier ?' },
    });
  }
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
  return s;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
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
  let replies = 0;
  const ask = async (text) => {
    await field.fill(text);
    await field.press('Enter');
    replies++;
    await panel
      .locator('.ai-mention')
      .nth(replies - 1)
      .waitFor();
    await sleep(300);
  };
  const demo = () => state.tables.demos.find((d) => d.id === DEMO);
  const s1 = () => state.tables.steps.find((s) => s.id === 's1');
  const before = { settings: JSON.stringify(demo().settings), transcript: s1().voice_transcript ?? null };
  const details = async () => {
    const card = panel.locator('.ai-ag-act').last();
    await card.getByRole('button', { name: 'Détails' }).click();
    return (await card.locator('.ai-ag-act__detail').allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
  };

  await ask('Change le thème : bleu et bulles moins arrondies');
  const theme = demo().settings.theme || {};
  const themeText = await details();
  ok(
    theme.primary === '#1F6FEB' && theme.radius === 8 && demo().settings.locale === before.settings.locale,
    `thème : couleur et arrondi changés, le reste des réglages gardé (${JSON.stringify(theme)})`,
  );
  ok(
    themeText.includes('#A3195B') &&
      themeText.includes('#1F6FEB') &&
      themeText.includes('20 px') &&
      themeText.includes('8 px') &&
      (await panel.locator('.ai-ag-act').last().locator('.ai-ag-chip').count()) === 2 &&
      (await panel.locator('.ai-ag-act').last().locator('.ai-ag-bub').count()) === 2,
    `aperçu du thème : pastilles de couleur et mini-bulles d’arrondi (« ${themeText} »)`,
  );

  await ask('Passe le lecteur en orbe');
  const voiceText = await details();
  ok(
    (demo().settings.voice || {}).player === 'orb' &&
      voiceText.includes('Bulle') &&
      voiceText.includes('Orbe'),
    `voix off : lecteur Orbe (« ${voiceText} »)`,
  );
  // Recette UX : Détails ouverts (thème et voix)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-reglages-details${sfx}.png` });

  await ask('Écris le script de l’étape 1');
  ok(s1().voice_transcript === 'Bienvenue dans la démo.', 'script de la voix off de l’étape 1 écrit');

  await ask('Ajoute une question sur la publication');
  const q = (state.tables.quiz_questions || []).find((x) => x.demo_id === DEMO);
  ok(
    !!q &&
      q.prompt === 'Où publier ?' &&
      q.type === 'single' &&
      q.answers.length === 2 &&
      q.answers[0].correct === true,
    `question ajoutée au quiz (choix unique, bonne réponse marquée) : ${q && q.prompt}`,
  );
  const qLab = (await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__lab').innerText()).replace(
    /\s+/g,
    ' ',
  );
  const qText = await details();
  ok(
    qLab.includes('Quiz · Question 1') && qLab.includes('Question ajoutée') && !qLab.includes('Questions'),
    `cible « Quiz · Question 1 » et libellé au singulier (« ${qLab} »)`,
  );
  ok(
    qText.includes('Où publier ?') &&
      qText.includes(`Bonne réponse : ${q.answers[0].label}`) &&
      !qText.includes('(vide)'),
    `bonne réponse dans l’aperçu (« ${qText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-reglages-question${sfx}.png` });
  await ask('Reformule la question');
  ok(
    (state.tables.quiz_questions || [])[0].prompt === 'Depuis quel bouton publier ?',
    'énoncé de la question modifié',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-reglages${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, panneau (${axe.violations.map((v) => v.id).join(', ')})`);

  await page.locator('#ed-tool-menu').getByRole('button', { name: 'Tout annuler' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Tout annuler' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-ag-st.is-cancelled').length >= 5, null, {
    timeout: 8000,
  });
  await sleep(600);
  ok(
    JSON.stringify(demo().settings) === before.settings &&
      (s1().voice_transcript ?? null) === before.transcript &&
      !(state.tables.quiz_questions || []).some((x) => x.demo_id === DEMO),
    'Tout annuler : réglages, script et quiz reviennent comme avant (question retirée)',
  );
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

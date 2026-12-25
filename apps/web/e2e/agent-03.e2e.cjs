/**
 * AGENT-03 (spec docs/ux/specs/agent-03-retablir-suppressions.md) : rétablir pendant 30 jours ce que l'assistant a
 * supprimé, après la fin de la conversation.
 *  1. Session : l'assistant supprime la voix off de l'étape 1 puis le quiz ; chaque suppression est gardée côté serveur
 *     et sa ligne d'Historique sait la rétablir ; la carte dit « Rétablissable pendant 30 jours, depuis l’Historique. ».
 *     Garanties (consigne du chef) : voix gardée mais retrait en échec : aucune ligne d'Historique, donc ni ligne
 *     trompeuse ni « Rétablir » (la ligne est écrite quand le retrait finit par s'enregistrer) ; corbeille refusée : rien
 *     n'est retiré.
 *  2. Démo rouverte : Historique (« Rétablir », délai), outil Quiz vide (« Rétablir le quiz »), outil Voix off
 *     (rappel, « Rétablir »), toasts avec « Aller à l’étape 1 », puis « Rétablie par vous le … ».
 *  3. Lignes préparées : 2 étapes rétablies à leur place ; voix remplacée après confirmation (« Remplacer la voix off
 *     actuelle ? ») et la voix remplacée entre à son tour dans l'Historique ; étape supprimée et audio introuvable :
 *     bouton désactivé, avec la raison ; au-delà de 30 jours : « Supprimé définitivement » ; la même voix déjà en place :
 *     « Déjà en place. », sans « Rétablir ».
 *  4. Lecteur : l'Historique, sans « Rétablir ».
 * axe sur l'Historique, la fenêtre de remplacement et les deux rappels. Faux Supabase et fausse tâche agent (SSE
 * scripté), données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/agent-03.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const { openTool } = require('./editor-rail.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const { sleep } = require('./_calme.cjs');
const plain = (x) => String(x ?? '').replace(/[  ]/g, ' ');
const usage = { input: 10, output: 5 };
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000003r1', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, confirm }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
let asked = 0;
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est noté.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  asked += 1;
  if (/supprime le quiz/i.test(text))
    return toolTurn(body, { id: `tu_q${asked}`, name: 'delete_quiz', input: {} }, `conf-q${asked}`);
  const m = /étape (\d)/i.exec(text);
  if (m)
    return toolTurn(
      body,
      { id: `tu_v${asked}`, name: 'delete_voice', input: { steps: [m[1]] } },
      `conf-v${asked}`,
    );
  return endTurn('Je ne sais pas.');
}

const dayMs = 86400000;
const ago = (days) => new Date(Date.now() - days * dayMs).toISOString();
const quizRows = (ws) =>
  ['Où publier ?', 'Qui invite ?', 'Quand relancer ?'].map((prompt, i) => ({
    id: `0b5c1f0e-0000-4000-8000-0000000003q${i + 1}`,
    demo_id: DEMO,
    workspace_id: ws,
    position: i,
    type: 'single',
    prompt,
    answers: [
      { id: 'a', label: 'Oui', correct: true },
      { id: 'b', label: 'Non', correct: false },
    ],
    explanation: null,
    step_id: null,
    points: 1,
  }));
const baseState = () => {
  const s = seed();
  s.ai = {
    enabled: true,
    features: { write: true, translate: true, assistant: true, voice: true },
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  s.agentScript = script;
  s.tables.demo_agent_log = [];
  return s;
};
const stepOf = (state, id) => state.tables.steps.find((x) => x.id === id);

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const newPage = async (state, hash = 'edit') => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/${hash}`);
    if (hash === 'edit') await page.waitForSelector('.canvas-frame img');
    return page;
  };
  const openHistory = async (page) => {
    await page.getByRole('button', { name: 'Plus d’options' }).first().click();
    await page.getByRole('menuitem', { name: 'Historique de l’assistant' }).click();
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    const panel = page.locator('[data-tool-panel="history"]');
    await panel.locator('.hi-run').first().waitFor();
    // Les demandes repliées (jours passés) sont dépliées pour tout voir
    // Un clic renomme « Déplier » en « Replier » : on déplie toujours le premier restant, jusqu'au dernier
    const fold = panel.getByRole('button', { name: /^Déplier/ });
    while ((await fold.count()) > 0) await fold.first().click();
    return panel;
  };
  const axe = async (page, sel, label) => {
    const r = await new AxeBuilder({ page }).include(sel).analyze();
    ok(r.violations.length === 0, `axe, ${label} (${r.violations.map((v) => v.id).join(', ')})`);
  };
  const toastText = async (page, re) => {
    const t = page.locator('.toast').filter({ hasText: re }).last();
    await t.waitFor({ timeout: 8000 }).catch(() => {});
    return plain(await t.innerText().catch(() => ''));
  };

  // ===== 1. Session de l'assistant =====
  const state = baseState();
  const ws = state.tables.demos.find((d) => d.id === DEMO).workspace_id;
  state.tables.quiz_questions = quizRows(ws);
  Object.assign(stepOf(state, 's1'), {
    voice_path: 'ws-1/demo/voix-1.mp3',
    voice_duration_ms: 6000,
    voice_transcript: 'Bienvenue dans le CRM.',
  });
  Object.assign(stepOf(state, 's2'), {
    voice_path: 'ws-1/demo/voix-2.mp3',
    voice_duration_ms: 5000,
    voice_transcript: 'Cliquez sur « Nouveau ».',
  });
  Object.assign(stepOf(state, 's3'), {
    voice_path: 'ws-1/demo/voix-3.mp3',
    voice_duration_ms: 4000,
    voice_transcript: 'Merci !',
  });
  {
    const page = await newPage(state);
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    const field = panel.getByLabel('Message à l’assistant');
    const lastRow = async () =>
      plain((await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' '));
    const confirmDelete = async (text, dialogName, btnName) => {
      // Lignes d'action avant la demande : on attend la NOUVELLE ligne (la dernière pouvait déjà dire « Échouée »,
      // celle de l'action précédente, et l'attente réussissait avant la fin de cette action : CI de 8c6343df)
      const before = await page.locator('.ai-ag-act').count();
      await field.fill(text);
      await field.press('Enter');
      const dlg = page.getByRole('dialog', { name: dialogName });
      await dlg.waitFor();
      await sleep(200);
      const body = plain(await dlg.innerText());
      await dlg.getByRole('button', { name: btnName, exact: true }).click();
      await dlg.waitFor({ state: 'detached' });
      await page.waitForFunction((n) => {
        const rows = document.querySelectorAll('.ai-ag-act');
        return (
          rows.length > n && /Faite|Échouée|Non enregistr/.test(rows[rows.length - 1]?.textContent || '')
        );
      }, before);
      await sleep(500);
      return body;
    };

    // Voix off de l'étape 1 : gardée, retirée, ligne rétablissable
    const vBody = await confirmDelete(
      'Supprime la voix off de l’étape 1',
      'Supprimer la voix off de l’étape 1 ?',
      'Supprimer la voix off',
    );
    const vt1 = (state.tables.voice_trash || []).find((v) => v.step_id === 's1');
    const log1 = state.tables.demo_agent_log.find((l) => l.tool === 'delete_voice');
    ok(
      vBody.includes('Vous pourrez la rétablir pendant 30 jours, depuis l’Historique ou l’outil Voix off') &&
        vt1?.voice_path === 'ws-1/demo/voix-1.mp3' &&
        stepOf(state, 's1').voice_path === null &&
        log1?.restore_ref?.kind === 'voice' &&
        log1.restore_ref.trash === vt1.id,
      `voix : fenêtre « pendant 30 jours », voix gardée puis retirée, ligne rétablissable (${JSON.stringify(log1?.restore_ref)})`,
    );
    ok(
      (await lastRow()).includes('Rétablissable pendant 30 jours, depuis l’Historique.'),
      `carte : « Rétablissable pendant 30 jours, depuis l’Historique. » (${(await lastRow()).slice(0, 120)})`,
    );

    // Garantie 1 : voix gardée, mais son retrait n'est pas enregistré : aucune ligne d'Historique
    const failSave = (r) =>
      r.request().method() === 'PATCH'
        ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"panne"}' })
        : r.fallback();
    await page.route('**/rest/v1/steps?**', failSave);
    const logsBefore = state.tables.demo_agent_log.length;
    await confirmDelete(
      'Supprime la voix off de l’étape 2',
      'Supprimer la voix off de l’étape 2 ?',
      'Supprimer la voix off',
    );
    await page.unroute('**/rest/v1/steps?**', failSave);
    const vt2 = (state.tables.voice_trash || []).filter((v) => v.step_id === 's2');
    ok(
      vt2.length === 1 &&
        stepOf(state, 's2').voice_path === 'ws-1/demo/voix-2.mp3' &&
        state.tables.demo_agent_log.length === logsBefore,
      `retrait en échec après la corbeille : voix toujours en place, aucune ligne d’Historique (${state.tables.demo_agent_log.length - logsBefore} ligne)`,
    );

    // Garantie 2 : la corbeille refuse : rien n'est retiré, rien n'est noté
    state.failTrashVoice = true;
    await confirmDelete(
      'Supprime la voix off de l’étape 3',
      'Supprimer la voix off de l’étape 3 ?',
      'Supprimer la voix off',
    );
    state.failTrashVoice = false;
    await sleep(300);
    ok(
      // (la ligne de l'étape 2 peut s'écrire maintenant : son retrait, refusé plus haut, est retenté)
      stepOf(state, 's3').voice_path === 'ws-1/demo/voix-3.mp3' &&
        !state.tables.demo_agent_log
          .slice(logsBefore)
          .some((l) => /"s3"|[ÉEée]tape 3/.test(JSON.stringify(l))) &&
        /Échouée/.test(await lastRow()),
      `corbeille refusée : voix en place, ligne « Échouée », rien au journal (${(await lastRow()).slice(0, 80)})`,
    );

    // Quiz entier
    const qBody = await confirmDelete('Supprime le quiz', 'Supprimer le quiz ?', 'Supprimer le quiz');
    const qt = (state.tables.quiz_trash || [])[0];
    const qlog = state.tables.demo_agent_log.find((l) => l.tool === 'delete_quiz');
    ok(
      qBody.includes('Vous pourrez le rétablir pendant 30 jours, depuis l’Historique ou l’outil Quiz.') &&
        qt?.kind === 'quiz' &&
        qt.items.length === 3 &&
        state.tables.quiz_questions.filter((q) => q.demo_id === DEMO).length === 0 &&
        qlog?.restore_ref?.trash === qt.id,
      `quiz : corbeille « quiz entier » de 3 questions, ligne rétablissable (${JSON.stringify(qlog?.restore_ref)})`,
    );
    await page.close();
  }
  // Le retrait de l'étape 2, d'abord en échec, a été enregistré ensuite (écriture de la suppression du quiz) : sa
  // ligne d'Historique est écrite à ce moment-là (dette du 13/12), rétablissable comme les autres
  // ===== 2. Démo rouverte : Historique, outil Quiz, outil Voix off =====
  {
    const page = await newPage(state);
    const panel = await openHistory(page);
    const restoreBtns = panel.getByRole('button', { name: /^Rétablir/ });
    const names = (await restoreBtns.evaluateAll((xs) => xs.map((x) => x.getAttribute('aria-label')))).map(
      plain,
    );
    const text = plain(await panel.innerText());
    ok(
      names.length === 3 &&
        names.includes('Rétablir : Voix off supprimée, Étape 1') &&
        names.includes('Rétablir : Quiz supprimé') &&
        names.includes('Rétablir : Voix off supprimée, Étape 2'),
      `Historique : « Rétablir » sur les voix des étapes 1 et 2 (enregistrée après coup) et le quiz (${JSON.stringify(names)})`,
    );
    ok(/Rétablissable jusqu’au \d{1,2}(er)? \S+ \d{4}/.test(text), 'délai : « Rétablissable jusqu’au … »');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-03-historique${sfx}.png` });
    await axe(page, '[data-tool-panel="history"]', 'Historique');
    await page.close();
  }
  {
    // Outil Quiz vide : rappel et « Rétablir le quiz »
    const page = await newPage(state, 'quiz');
    const empty = page.locator('.quiz-empty');
    await empty.getByRole('button', { name: 'Rétablir le quiz' }).waitFor();
    const txt = plain(await empty.innerText());
    ok(
      /Le quiz de cette démo a été supprimé le \d{1,2}(er)? \S+\./.test(txt),
      `outil Quiz : « Le quiz de cette démo a été supprimé le … » (${txt.slice(0, 120)})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-03-quiz${sfx}.png` });
    await axe(page, '.quiz-empty', 'rappel du Quiz');
    await empty.getByRole('button', { name: 'Rétablir le quiz' }).click();
    const tq = await toastText(page, /Quiz rétabli/);
    await page
      .locator('.quiz-empty')
      .waitFor({ state: 'detached', timeout: 8000 })
      .catch(() => {});
    ok(
      tq.includes('Quiz rétabli.') &&
        state.tables.quiz_questions.filter((q) => q.demo_id === DEMO).length === 3 &&
        (await page.locator('.quiz-empty').count()) === 0,
      `« Rétablir le quiz » : toast « Quiz rétabli. », 3 questions revenues (${tq})`,
    );
    await page.close();
  }
  {
    // Outil Voix off de l'étape 1 : rappel, « Rétablir », toast (l'étape est déjà ouverte : pas de lien)
    const page = await newPage(state);
    const vp = await openTool(page, 'voice');
    const notice = vp.locator('.hi-notice');
    await notice.waitFor();
    const nt = plain(await notice.innerText());
    ok(
      /La voix off de cette étape a été supprimée le \d{1,2}(er)? \S+\./.test(nt) &&
        (await notice.getByRole('button', { name: 'Rétablir' }).count()) === 1,
      `outil Voix off : rappel et « Rétablir » (${nt})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-03-voix${sfx}.png` });
    await axe(page, '.hi-notice', 'rappel de la Voix off');
    await notice.getByRole('button', { name: 'Rétablir' }).click();
    const tv = await toastText(page, /Voix off rétablie/);
    await notice.waitFor({ state: 'detached' });
    ok(
      tv.includes('Voix off rétablie.') &&
        stepOf(state, 's1').voice_path === 'ws-1/demo/voix-1.mp3' &&
        stepOf(state, 's1').voice_transcript === 'Bienvenue dans le CRM.',
      `rétablie : toast « Voix off rétablie. », audio et script revenus, rappel retiré (${tv})`,
    );
    // L'Historique dit qui a rétabli et quand ; seule la voix de l'étape 2 reste à rétablir
    const panel = await openHistory(page);
    const text = plain(await panel.innerText());
    ok(
      /Rétablie par vous le \d/.test(text) &&
        /Rétabli par vous le \d/.test(text) &&
        (await panel.getByRole('button', { name: /^Rétablir/ }).count()) === 1,
      'Historique : « Rétablie par vous le … » (voix), « Rétabli par vous le … » (quiz), un seul bouton restant (étape 2)',
    );
    await page.close();
  }

  // ===== 3. Lignes préparées : étapes, remplacement, refus, délai passé =====
  const prepared = () => {
    const s = baseState();
    const row = (id, tool, step, ref, at = ago(2)) => ({
      id,
      demo_id: DEMO,
      workspace_id: 'ws-1',
      user_id: 'u-alice',
      run_id: null,
      at,
      tool,
      summary_key: `agent.history.${tool}`,
      summary_params: { step, count: tool === 'delete_steps' ? 2 : 1 },
      confirm_label: null,
      before: null,
      after: null,
      restore_ref: ref,
      restored_at: null,
      restored_by: null,
    });
    const trash = (id, step, path, at = ago(2)) => ({
      id,
      step_id: step,
      demo_id: DEMO,
      workspace_id: 'ws-1',
      reason: 'deleted',
      voice_path: path,
      voice_duration_ms: 4000,
      voice_transcript: `Ancienne voix de ${step}.`,
      voice_autoplay: true,
      voice_options: {},
      deleted_at: at,
      restored_at: null,
    });
    // Étape 1 : une nouvelle voix depuis ; étape 2 : la même voix déjà en place (Annuler pendant la session)
    Object.assign(stepOf(s, 's1'), { voice_path: 'ws-1/demo/nouvelle.mp3', voice_transcript: 'Nouvelle.' });
    Object.assign(stepOf(s, 's2'), { voice_path: 'ws-1/demo/meme.mp3', voice_transcript: 'Même.' });
    // Étape 3 à la corbeille, avec une voix gardée
    const s3 = stepOf(s, 's3');
    s.tables.steps = s.tables.steps.filter((x) => x !== s3);
    s.trash = [{ ...s3, deleted_at: ago(1) }];
    s.tables.voice_trash = [
      trash('vt-rempl', 's1', 'ws-1/demo/ancienne.mp3'),
      trash('vt-meme', 's2', 'ws-1/demo/meme.mp3'),
      trash('vt-etape', 's3', 'ws-1/demo/etape3.mp3'),
      trash('vt-perdu', 's1', 'ws-1/demo/perdue.mp3'),
      trash('vt-vieux', 's1', 'ws-1/demo/vieille.mp3', ago(40)),
    ];
    s.missingVoices = ['ws-1/demo/perdue.mp3'];
    s.tables.demo_agent_log = [
      row(11, 'delete_voice', 1, { kind: 'voice', trash: 'vt-rempl' }, ago(0.01)),
      row(12, 'delete_voice', 2, { kind: 'voice', trash: 'vt-meme' }, ago(0.02)),
      row(13, 'delete_voice', 3, { kind: 'voice', trash: 'vt-etape' }, ago(0.03)),
      row(14, 'generate_voice', 1, { kind: 'voice', trash: 'vt-perdu' }, ago(0.04)),
      row(15, 'delete_voice', 1, { kind: 'voice', trash: 'vt-vieux' }, ago(40)),
    ];
    return s;
  };
  {
    const s = prepared();
    const page = await newPage(s);
    const panel = await openHistory(page);
    const btn = (re) => panel.getByRole('button', { name: re });
    // La même voix déjà en place (ligne 12) : aucun bouton
    ok(
      (await btn(/^Rétablir : Voix off supprimée, Étape 2$/).count()) === 0,
      'même voix déjà en place : pas de « Rétablir » qui la reposerait',
    );
    ok(
      plain(await panel.innerText()).includes('Déjà en place.'),
      'même voix déjà en place : « Déjà en place. » en atténué',
    );
    // Étape supprimée (ligne 13) : désactivé d'emblée, avec la raison
    const blocked = btn(/^Rétablir : Voix off supprimée, Étape 3$/);
    const why = await blocked.evaluate((x) => ({
      dis: x.getAttribute('aria-disabled'),
      desc: document.getElementById(x.getAttribute('aria-describedby') || '')?.textContent,
    }));
    ok(
      why.dis === 'true' && plain(why.desc) === 'L’étape a été supprimée : rétablissez-la d’abord.',
      `étape supprimée : bouton désactivé, raison liée (${JSON.stringify(why)})`,
    );
    // Au-delà de 30 jours : « Supprimé définitivement », sans bouton
    const text = plain(await panel.innerText());
    ok(
      text.includes('Supprimé définitivement') && (await panel.locator('.hi-it.is-purged').count()) === 1,
      'au-delà de 30 jours : « Supprimé définitivement », ligne atténuée, sans bouton',
    );
    // Audio introuvable découvert au clic (ligne 14) : toast, puis bouton désactivé avec la raison
    const lost = btn(/^Rétablir : Voix off générée, Étape 1$/);
    await lost.click();
    const tl = await toastText(page, /n’existe plus/);
    await page.waitForFunction(() =>
      [...document.querySelectorAll('[data-tool-panel="history"] button[aria-disabled="true"]')].some((x) =>
        /Voix off générée/.test(x.getAttribute('aria-label') || ''),
      ),
    );
    ok(
      tl.includes('L’audio de cette voix off n’existe plus : elle ne peut pas être rétablie.') &&
        stepOf(s, 's1').voice_path === 'ws-1/demo/nouvelle.mp3',
      `audio introuvable : toast, bouton désactivé, rien ne change (${tl})`,
    );
    // Remplacer la voix actuelle (ligne 11) : fenêtre neutre, focus « Annuler »
    await btn(/^Rétablir : Voix off supprimée, Étape 1$/).click();
    const dlg = page.getByRole('dialog', { name: 'Remplacer la voix off actuelle ?' });
    await dlg.waitFor();
    await sleep(200);
    const body = plain(await dlg.innerText());
    const focus = await page.evaluate(() => document.activeElement?.textContent?.trim());
    ok(
      body.includes(
        'La voix off actuelle de l’étape 1 sera remplacée par l’ancienne. Vous pourrez la rétablir à son tour pendant 30 jours.',
      ) &&
        focus === 'Annuler' &&
        (await dlg.getByRole('button', { name: 'Rétablir l’ancienne voix' }).count()) === 1,
      `fenêtre « Remplacer la voix off actuelle ? », focus sur « Annuler » (${focus})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-03-remplacer${sfx}.png` });
    await axe(page, 'dialog[open]', 'fenêtre de remplacement');
    await dlg.getByRole('button', { name: 'Rétablir l’ancienne voix' }).click();
    const tr = await toastText(page, /Voix off rétablie/);
    await page.waitForFunction(() => /Voix off remplacée/.test(document.body.innerText));
    ok(
      tr.includes('Voix off rétablie.') &&
        stepOf(s, 's1').voice_path === 'ws-1/demo/ancienne.mp3' &&
        s.tables.voice_trash.some((v) => v.voice_path === 'ws-1/demo/nouvelle.mp3' && !v.restored_at) &&
        (await btn(/^Rétablir : Voix off remplacée, Étape 1$/).count()) === 1,
      `remplacée : l’ancienne voix revient, la voix remplacée entre dans l’Historique, rétablissable (${tr})`,
    );
    await page.close();
  }
  {
    // Étapes supprimées : revenues à leur place, toast et « Aller à l’étape 2 »
    const s = baseState();
    const gone = s.tables.steps.filter((x) => x.id === 's2' || x.id === 's3');
    s.tables.steps = s.tables.steps.filter((x) => !gone.includes(x));
    s.trash = gone.map((x) => ({ ...x, deleted_at: ago(3) }));
    s.tables.demo_agent_log = [
      {
        id: 21,
        demo_id: DEMO,
        workspace_id: 'ws-1',
        user_id: 'u-alice',
        run_id: null,
        at: ago(3),
        tool: 'delete_steps',
        summary_key: 'agent.history.delete_steps',
        summary_params: { step: 2, count: 2 },
        confirm_label: 'Supprimer 2 étapes',
        before: null,
        after: null,
        restore_ref: { kind: 'steps', ids: ['s2', 's3'] },
        restored_at: null,
        restored_by: null,
      },
    ];
    const page = await newPage(s);
    const panel = await openHistory(page);
    await panel.getByRole('button', { name: /^Rétablir : Étapes supprimées/ }).click();
    const ts = await toastText(page, /étapes rétablies/);
    await page.waitForFunction(() => document.querySelectorAll('#etapes li.rail-li').length === 3);
    ok(
      ts.includes('2 étapes rétablies.') &&
        ts.includes('Aller à l’étape 2') &&
        s.tables.steps.filter((x) => x.demo_id === DEMO).length === 3,
      `étapes : « 2 étapes rétablies. », « Aller à l’étape 2 », revenues dans l’éditeur (${ts})`,
    );
    await page.calme();
    ok(
      /Rétablies par vous le \d/.test(plain(await panel.innerText())),
      'étapes : « Rétablies par vous le … »',
    );
    await page.close();
  }

  // ===== 4. Lecteur : l'Historique, sans « Rétablir » =====
  {
    const s = prepared();
    s.role = 'viewer';
    for (const m of s.tables.members) if (m.user_id === 'u-alice') m.role = 'viewer';
    const page = await newPage(s);
    const panel = await openHistory(page);
    ok(
      (await panel.getByRole('button', { name: /^Rétablir/ }).count()) === 0 &&
        /Rétablissable jusqu’au/.test(plain(await panel.innerText())),
      `lecteur : l’Historique et ses délais, sans « Rétablir » (${await panel.getByRole('button', { name: /^Rétablir/ }).count()} bouton)`,
    );
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

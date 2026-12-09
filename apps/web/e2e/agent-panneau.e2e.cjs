/**
 * AGENT-01 A2b (lot « Lecture, aide, flux » de assistant-agent.md) : panneau de l'assistant parlant à l'agent.
 * Drapeau allumé pour ce test seulement (localStorage['fd.agent'] = '1', lu par lib/env.ts en développement).
 *  - réponse en flux, en étapes : liste numérotée, libellés en gras, source de l'aide en texte, aucun lien ;
 *  - aucun changement de route, de panneau, d'étape ni de focus (§0, l'agent ne navigue jamais) ;
 *  - journal `role="log"` sans annonce ; la région polie ne change que 2 fois sur 20 morceaux (début, fin) ;
 *  - lecture d'une étape : carte, résultat renvoyé avec le jeton de la demande, réponse au tour suivant ;
 *  - question de précision et réponse par un choix ; Arrêter ; erreur en phrase de l'i18n ;
 *  - bouclier : 3 modes, pastille hors du défaut, mode envoyé ; mention « Auto · Équilibré ».
 * Faux Supabase et fausse tâche agent (SSE scripté), aucun fournisseur. Usage : [THEME=dark] [SHOTS_DIR=…] node …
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
  return s;
};

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
  const open = async (state) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    // Compteur des changements de la région d'annonce (§5.4)
    await page.evaluate(() => {
      window.__announces = [];
      const el = document.querySelector('[data-tool-panel="assistant"] [role="status"][aria-live="polite"]');
      new MutationObserver(() => window.__announces.push(el.textContent)).observe(el, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });
    return { page, panel, field: panel.getByLabel('Message à l’assistant') };
  };
  const ask = async (field, text) => {
    await field.fill(text);
    await field.press('Enter');
  };

  // ===== Réponse en étapes, sans navigation =====
  const state = stateOf();
  const { page, panel, field } = await open(state);
  const log = panel.locator('[role="log"]');
  ok(
    (await log.getAttribute('aria-live')) === 'off' &&
      (await panel.locator('[role="status"][aria-live="polite"]').count()) === 1,
    'journal role="log" aria-live="off", région d’annonce polie séparée',
  );
  const url = page.url();
  const stepBefore = await page
    .locator('[aria-current="step"], .step-item.is-selected, .is-current')
    .first()
    .textContent()
    .catch(() => '');
  await ask(field, 'Comment publier avec un mot de passe ?');
  await panel.locator('.ai-mention').first().waitFor();
  const steps = panel.locator('ol.ai-ag-steps li');
  ok(
    (await steps.count()) === 3 &&
      (await steps.first().locator('strong').innerText()) === 'Partager' &&
      (await panel.locator('.ai-ag-source').innerText()).includes('D’après l’aide') &&
      (await panel.locator('.ai-ag-source').innerText()).includes('Partager une démo') &&
      (await log.locator('a').count()) === 0,
    'réponse en étapes : 3 étapes numérotées, libellés en gras, source de l’aide en texte, aucun lien',
  );
  // Recette UX A2b : toute la réponse (intro et liste) dans une seule bulle ; source et mention dessous
  const bubble = panel.locator('.ai-as-msg.is-assistant').last();
  ok(
    (await bubble.locator(':scope > .ai-as-text').count()) === 1 &&
      (await bubble.locator(':scope > .ai-as-text ol.ai-ag-steps').count()) === 1 &&
      (await bubble.locator(':scope > .ai-as-text p').first().innerText()).startsWith('Pour publier') &&
      (await bubble.locator('.ai-as-text .ai-ag-source, .ai-as-text .ai-mention').count()) === 0 &&
      (await bubble
        .locator(':scope > .ai-as-text')
        .evaluate((el) => getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)')),
    'une seule bulle (fond) pour l’intro et la liste ; « D’après l’aide » et la mention hors de la bulle',
  );
  ok(
    page.url() === url &&
      (await panel.isVisible()) &&
      (await page.locator('[data-tool-panel]').count()) === 1 &&
      (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
        'Message à l’assistant' &&
      (await page
        .locator('[aria-current="step"], .step-item.is-selected, .is-current')
        .first()
        .textContent()
        .catch(() => '')) === stepBefore,
    'aucun changement de route, de panneau, d’étape ni de focus',
  );
  ok(
    (await panel.locator('.ai-mention').last().innerText()) ===
      'Généré par IA · Auto · Équilibré, à vérifier',
    'mention « Généré par IA · Auto · Équilibré, à vérifier »',
  );
  const first = state.agentCalls[0];
  ok(
    first.task === 'agent' &&
      first.mode === 'ask' &&
      first.effort === 'balanced' &&
      !('run' in first) &&
      first.messages.length === 1 &&
      first.demo === DEMO,
    `demande : tâche agent, mode ask, Équilibré, la démo ouverte, sans jeton (${JSON.stringify({ mode: first.mode, effort: first.effort })})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-reponse-etapes${sfx}.png` });

  // ===== Annonces : 20 morceaux, la région ne change que 2 fois =====
  await page.evaluate(() => (window.__announces = []));
  await ask(field, 'Une réponse long svp');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await page.waitForTimeout(200);
  const said = await page.evaluate(() => window.__announces);
  ok(
    said.length === 2 && said[0] === 'L’assistant répond…' && said[1] === 'Réponse terminée',
    `20 morceaux : 2 annonces seulement, début et fin (${JSON.stringify(said)})`,
  );

  // ===== Lecture d'une étape : carte, résultat renvoyé avec le jeton, réponse au tour suivant =====
  const n0 = state.agentCalls.length;
  await ask(field, 'Que contient l’étape 1 ?');
  await panel.getByText('L’étape 1 s’appelle').waitFor();
  const card = panel.locator('.ai-ag-card').last();
  const second = state.agentCalls[n0 + 1];
  const result = second.messages.at(-1).content[0];
  ok(
    (await card.innerText()).includes('Lecture d’une étape') &&
      (await card.innerText()).includes('Lu') &&
      second.run === 'jeton-fictif-e2e' &&
      result.type === 'tool_result' &&
      result.tool_use_id === 'tu_step' &&
      JSON.parse(result.content).title === 'Écran 1',
    'lecture d’une étape : carte « Lu », résultat (données de la démo) renvoyé avec le jeton de la demande',
  );
  // L'historique n'est jamais réécrit : la 2e demande prolonge la 1re
  ok(
    second.messages.length === state.agentCalls[n0].messages.length + 2,
    'historique prolongé, jamais réécrit (tour de l’assistant puis résultats)',
  );

  // ===== Question de précision =====
  await ask(field, 'Modifie laquelle ?');
  const q = panel.getByRole('group', { name: 'Quelle étape voulez-vous ?' });
  await q.waitFor();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-question${sfx}.png` });
  // « Autre… » : n'envoie rien, remet le focus dans le champ, la question reste affichée
  const nOther = state.agentCalls.length;
  const lastBtn = q.getByRole('button').last();
  await lastBtn.click();
  await page.waitForTimeout(300);
  const otherDbg = JSON.stringify({
    label: await lastBtn.innerText(),
    sent: state.agentCalls.length - nOther,
    focus: await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
  });
  ok(
    (await lastBtn.innerText()) === 'Autre…' &&
      state.agentCalls.length === nOther &&
      (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
        'Message à l’assistant' &&
      (await q.isVisible()),
    `« Autre… » en dernier : rien n’est envoyé, focus dans le champ, la question reste affichée (${otherDbg})`,
  );
  const nq = state.agentCalls.length;
  await q.getByRole('button', { name: 'Étape 2' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 3);
  const reply = state.agentCalls[nq];
  const qr = reply?.messages.at(-1).content[0];
  ok(
    !!reply &&
      reply.run === 'jeton-fictif-e2e' &&
      qr.type === 'tool_result' &&
      qr.tool_use_id === 'tu_q' &&
      qr.content === 'Étape 2',
    'question : réponse par un choix, renvoyée comme résultat de ask_user',
  );

  // ===== Bouclier =====
  const shield = panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' });
  await shield.click();
  const menu = page.getByRole('menu', { name: 'Mode d’autorisation' });
  await menu.waitFor();
  const modes = await menu.getByRole('menuitemradio').allInnerTexts();
  ok(
    modes.length === 3 &&
      modes[0].includes('Me demander avant chaque modification') &&
      modes[1].includes('Appliquer et me laisser annuler') &&
      modes[2].includes('Lecture seule'),
    'bouclier : 3 modes, aucun sans restriction',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-bouclier${sfx}.png` });
  const bad = (
    await new AxeBuilder({ page }).include('.aim-menu').withTags(['wcag2a', 'wcag2aa']).analyze()
  ).violations.map((v) => v.id);
  ok(bad.length === 0, `axe, menu du bouclier (${bad.join(', ')})`);
  await menu.getByRole('menuitemradio', { name: /^Lecture seule/ }).click();
  await menu.waitFor({ state: 'detached' });
  ok(
    (await panel.locator('.ai-ag-modepill').innerText()).replace(/\s+/g, ' ') === 'Mode : Lecture seule' &&
      (await panel.getByRole('button', { name: 'Mode : Lecture seule' }).count()) === 1,
    'Lecture seule : pastille « Mode : Lecture seule » au-dessus du champ',
  );
  await ask(field, 'Et ensuite ?');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 4);
  ok(state.agentCalls.at(-1).mode === 'read', 'mode Lecture seule envoyé avec la demande');

  // ===== Erreur avant le flux : note de la spec (phrase en gras, explication), jamais le code =====
  state.agentError = { status: 409, code: 'RUN_ACTIVE' };
  await ask(field, 'Encore ?');
  const note = panel.locator('.ai-ag-nt').last();
  await note.waitFor();
  ok(
    (await note.locator('b').innerText()) === 'Une autre demande est déjà en cours.' &&
      (await note.locator('p').innerText()) === 'Attendez sa fin ou arrêtez-la.' &&
      (await note.getByRole('button').count()) === 0 &&
      !(await note.innerText()).includes('RUN_ACTIVE'),
    'erreur RUN_ACTIVE : note (phrase et explication), aucun code, aucun bouton',
  );
  // 503 (assistant sans fournisseur ni clé) avec Auto : « L’assistant n’a pas pu répondre. », « Réessayer » seul
  state.agentError = { status: 503, code: 'UNAVAILABLE' };
  await ask(field, 'Raccourcis le titre');
  await page.waitForFunction(
    () => document.querySelectorAll('[data-tool-panel="assistant"] .ai-ag-nt').length >= 2,
  );
  const down = panel.locator('.ai-ag-nt').last();
  const downBtns = await down.getByRole('button').allInnerTexts();
  ok(
    (await down.locator('b').innerText()) === 'L’assistant n’a pas pu répondre.' &&
      (await down.locator('p').innerText()) === 'Réessayez dans un instant.' &&
      JSON.stringify(downBtns) === '["Réessayer"]',
    `503 avec Auto : note claire, « Réessayer » seul (${JSON.stringify(downBtns)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-indisponible${sfx}.png` });
  // « Réessayer » : la même demande repart, sans doubler le message ; la note disparaît
  delete state.agentError;
  const users = await panel.locator('.ai-as-msg.is-user').count();
  const calls0 = state.agentCalls.length;
  await down.getByRole('button', { name: 'Réessayer' }).click();
  await page.waitForFunction((n) => document.querySelectorAll('.ai-mention').length >= n, 5);
  const again = state.agentCalls[calls0];
  const asks = (again?.messages || []).filter(
    (m) => m.role === 'user' && m.content.some((c) => c.type === 'text' && c.text === 'Raccourcis le titre'),
  );
  ok(
    !!again &&
      asks.length === 1 &&
      (await panel.locator('.ai-as-msg.is-user').count()) === users &&
      (await panel.locator('.ai-ag-nt').count()) === 1,
    `« Réessayer » : même demande renvoyée une fois, pas de message en double, note retirée (${asks.length})`,
  );
  // Modèle choisi : « Réessayer » et « Changer de modèle », qui ouvre « Modèle et effort » (aucune navigation)
  await panel.locator('.aim-pill').click();
  // Recette UX : Claude Opus · Équilibré
  await page.getByRole('menuitemradio', { name: /^Claude Opus/ }).click();
  state.agentError = { status: 503, code: 'UNAVAILABLE' };
  await ask(field, 'Raccourcis le titre');
  await page.waitForFunction(
    () => document.querySelectorAll('[data-tool-panel="assistant"] .ai-ag-nt').length >= 2,
  );
  const chosen = panel.locator('.ai-ag-nt').last();
  const chosenBtns = await chosen.getByRole('button').allInnerTexts();
  const pill = (await panel.locator('.aim-pill').innerText()).replace(/\s+/g, ' ');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-indisponible-modele${sfx}.png` });
  const url0 = page.url();
  await chosen.getByRole('button', { name: 'Changer de modèle' }).click();
  const modelMenu = page
    .getByRole('menu')
    .filter({ has: page.getByRole('menuitemradio', { name: /^Claude Opus/ }) });
  await modelMenu.waitFor();
  await page.waitForTimeout(300);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-indisponible-menu${sfx}.png` });
  ok(
    pill.startsWith('Claude Opus · Équilibré') &&
      (await chosen.locator('b').innerText()) === 'Le modèle choisi est indisponible pour le moment.' &&
      JSON.stringify(chosenBtns) === '["Réessayer","Changer de modèle"]' &&
      page.url() === url0,
    `modèle choisi (${pill}) indisponible : deux boutons, « Changer de modèle » ouvre le menu (${JSON.stringify(chosenBtns)})`,
  );
  await page.keyboard.press('Escape');
  await modelMenu.waitFor({ state: 'detached' });
  delete state.agentError;
  const bad2 = (
    await new AxeBuilder({ page })
      .include('[data-tool-panel="assistant"]')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze()
  ).violations.map((v) => v.id);
  ok(bad2.length === 0, `axe, panneau de l’agent (${bad2.join(', ')})`);
  await page.close();

  // ===== Arrêter avant la fin de la réponse =====
  const s2 = stateOf();
  s2.agentDelay = 3000;
  const p2 = await open(s2);
  await p2.page.evaluate(() => (window.__announces = []));
  await ask(p2.field, 'Bonjour');
  const stopBtn = p2.panel.getByRole('button', { name: 'Arrêter' });
  await stopBtn.waitFor();
  await stopBtn.click();
  await p2.panel.getByText('Réponse arrêtée.').waitFor();
  const said2 = await p2.page.evaluate(() => window.__announces);
  ok(
    said2.at(-1) === 'Réponse arrêtée' &&
      (await p2.panel.getByRole('button', { name: 'Envoyer' }).count()) === 1,
    `Arrêter : « Réponse arrêtée » affiché et annoncé, l’envoi revient (${JSON.stringify(said2)})`,
  );
  await p2.page.close();

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

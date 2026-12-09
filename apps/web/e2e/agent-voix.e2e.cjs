/**
 * AGENT-01 C4 (spec agent-01-confirmations.md §1, §3, §3.2) : voix off générée par l'agent, quota mensuel en secondes.
 *  - fenêtre « Générer la voix off de 2 étapes ? » : scripts lus, ancien audio récupérable, « Environ … de voix de
 *    synthèse », « Restant ce mois-ci : 12 min 30 s », bouton « Générer · environ … », focus sur « Annuler » ;
 *  - après le clic : « 1 sur 2 · environ … » pendant la génération, puis « Écouter l’étape 1 · 38 s de voix générées »,
 *    voix en place avec le repère IA ; « Tout annuler » remet l'ancien audio ;
 *  - quota insuffisant : encart en danger, bouton désactivé ; Échap : « Annulée par vous », rien de généré ;
 *  - échec du service : « Voix off non générée » et « Rien n’a été décompté. ».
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
let asked = 0;
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r6', mode: body.mode, level: 'balanced' }]]),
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
  if (/voix off/i.test(text)) {
    asked += 1;
    return toolTurn(
      body,
      { id: `tu_vo${asked}`, name: 'generate_voice', input: { steps: ['1', '2'] } },
      `conf-vo${asked}`,
    );
  }
  return endTurn('Je ne sais pas.');
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  // Fichiers retirés du stockage des voix (Tout annuler)
  const removed = [];
  page.on('request', (r) => {
    if (r.method() === 'DELETE' && r.url().includes('/storage/v1/object/voices'))
      removed.push(r.postData() || '');
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = seed();
  state.ai = {
    enabled: true,
    features: { write: true, translate: true, assistant: true, voice: true },
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
    // 15 min de voix par mois, 2 min 30 s déjà utilisées : 12 min 30 s restantes
    ttsUsed: 150,
    ttsQuota: 900,
  };
  // Voix rendue par le faux service : 19 s par étape
  let made = 0;
  state.aiReply = (task, input) =>
    task === 'voice'
      ? { path: `ws/${input.stepId}/agent-${++made}.mp3`, durationMs: 19000 }
      : { text: `${input.text || input.title} (proposition)` };
  state.agentScript = script;
  // Scripts des étapes 1 et 2 ; l'étape 2 a déjà un audio, gardé pour « Annuler »
  const steps = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position);
  steps[0].voice_transcript = 'Bienvenue dans le CRM : voici le tableau de bord des opportunités.';
  steps[1].voice_transcript =
    'Cliquez sur « Nouvelle opportunité » pour en créer une, puis remplissez le formulaire.';
  steps[1].voice_path = 'ws/ancien-audio.mp3';
  steps[1].voice_duration_ms = 7000;
  const stepRow = (i) => state.tables.steps.find((s) => s.id === steps[i].id);
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const lastRow = async () =>
    plain((await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' '));

  // ===== 1. Fenêtre : durée estimée et temps restant ce mois-ci, rien avant le clic =====
  await field.fill('Génère la voix off des étapes 1 et 2');
  await field.press('Enter');
  const dlg = page.getByRole('dialog', { name: /^Générer la voix off de 2 étapes/ });
  await dlg.waitFor();
  await page.waitForFunction(() => document.querySelector('dialog[open] .ai-cf-cost .ai-ag-muted'));
  await sleep(200);
  const body = plain(await dlg.innerText());
  const focus = await page.evaluate(() => document.activeElement?.textContent?.trim());
  const gen = dlg.getByRole('button', { name: /^Générer · environ \d+ s$/ });
  ok(
    body.includes('Les scripts actuels des 2 étapes seront lus.') &&
      body.includes('L’ancien audio d’une étape reste récupérable avec « Annuler ».') &&
      /Environ \d+ s de voix de synthèse/.test(body) &&
      body.includes('Restant ce mois-ci : 12 min 30 s') &&
      (await gen.count()) === 1 &&
      !(await gen.isDisabled()) &&
      focus === 'Annuler',
    `fenêtre : scripts, ancien audio, durée, temps restant, bouton, focus sur « Annuler » (${body.slice(0, 200)})`,
  );
  ok(
    /À confirmer 2 étapes · Générer la voix off/.test(await lastRow()) && !stepRow(0).voice_path,
    `ligne à l’infinitif, rien de généré avant le clic (${(await lastRow()).slice(0, 80)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axe.violations.length === 0,
    `axe, fenêtre de la voix off (${axe.violations.map((v) => v.id).join(', ')})`,
  );

  // ===== 2. Clic : avancement, puis voix en place et durée réellement générée =====
  state.aiDelay = 700;
  const calls0 = state.agentCalls.length;
  await gen.click();
  await panel.locator('.ai-vo-prog').waitFor();
  await page.waitForFunction(() => /1 sur\s2/.test(document.querySelector('.ai-vo-note')?.textContent || ''));
  const running = await lastRow();
  ok(
    /En cours 2 étapes · Génération de la voix off…/.test(running) && /1 sur 2 · environ \d+ s/.test(running),
    `génération : « En cours », au présent, jauge et « 1 sur 2 · environ … » (${running.slice(0, 90)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix-encours${sfx}.png` });
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  state.aiDelay = 0;
  await sleep(400);
  const next = state.agentCalls[calls0];
  const done = await lastRow();
  ok(
    stepRow(0).voice_path === 'ws/' + steps[0].id + '/agent-1.mp3' &&
      stepRow(1).voice_path === 'ws/' + steps[1].id + '/agent-2.mp3' &&
      stepRow(0).options?.aiVoice === true &&
      stepRow(1).voice_duration_ms === 19000 &&
      next?.confirms?.[0]?.id === 'tu_vo1' &&
      /^Générer · environ/.test(plain(next.confirms[0].label)),
    `clic : voix des 2 étapes en place, repère IA, clic rendu au serveur (${JSON.stringify(next && next.confirms)})`,
  );
  ok(
    /Faite 2 étapes · Voix off générée/.test(done) &&
      done.includes('Écouter l’étape 1 · 38 s de voix générées'),
    `ligne faite : « ${done.slice(0, 110)} »`,
  );
  const log = (state.tables.demo_agent_log || []).at(-1);
  ok(log?.tool === 'generate_voice', `Historique : action notée (${log && log.tool})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix-faite${sfx}.png` });
  // Écoute dans le panneau : l'extrait de l'étape 1 est signé, l'outil Voix off ne s'ouvre pas
  const signed = page.waitForRequest((r) =>
    r.url().includes(`/object/sign/voices/ws/${steps[0].id}/agent-1.mp3`),
  );
  await panel.getByRole('button', { name: 'Écouter l’étape 1' }).click();
  ok(!!(await signed.catch(() => null)), 'écouter : extrait de l’étape 1 lu dans le panneau');

  // ===== 3. « Tout annuler » : l'ancien audio revient =====
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(
    !stepRow(0).voice_path &&
      stepRow(1).voice_path === 'ws/ancien-audio.mp3' &&
      stepRow(1).voice_duration_ms === 7000,
    `Tout annuler : l’ancien audio de l’étape 2 revient (${stepRow(1).voice_path})`,
  );
  const gone = removed.join(' ');
  ok(
    gone.includes(`ws/${steps[0].id}/agent-1.mp3`) &&
      gone.includes(`ws/${steps[1].id}/agent-2.mp3`) &&
      !gone.includes('ancien-audio'),
    `Tout annuler : les 2 voix générées quittent le stockage, l’ancien audio reste (${gone.slice(0, 160)})`,
  );

  // ===== 4. Quota insuffisant : encart en danger, bouton désactivé, Échap annule =====
  state.ai.ttsUsed = 895;
  const generated = made;
  await field.fill('Refais la voix off');
  await field.press('Enter');
  const dlg2 = page.getByRole('dialog', { name: /^Générer la voix off de 2 étapes/ });
  await dlg2.waitFor();
  await page.waitForFunction(() => document.querySelector('dialog[open] .ai-cf-cost.is-short'));
  await sleep(200);
  const body2 = plain(await dlg2.innerText());
  ok(
    /Environ \d+ s nécessaires, 5 s restantes ce mois-ci\./.test(body2) &&
      body2.includes('Le propriétaire de l’espace peut augmenter le quota.') &&
      (await dlg2.getByRole('button', { name: /^Générer · environ/ }).isDisabled()),
    `quota insuffisant : encart en danger, bouton désactivé (${body2.slice(-160)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix-quota${sfx}.png` });
  await page.keyboard.press('Escape');
  await dlg2.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(300);
  const refused = await lastRow();
  ok(
    made === generated &&
      refused.includes('Annulée par vous 2 étapes · Générer la voix off') &&
      refused.includes('Rien n’a été généré.'),
    `Échap : rien de généré, « Annulée par vous » (${refused.slice(0, 110)})`,
  );

  // ===== 5. Échec du service : rien de décompté =====
  state.ai.ttsUsed = 150;
  state.aiFail = true;
  await field.fill('Génère encore la voix off');
  await field.press('Enter');
  const dlg3 = page.getByRole('dialog', { name: /^Générer la voix off de 2 étapes/ });
  await dlg3.waitFor();
  await page.waitForFunction(() => document.querySelector('dialog[open] .ai-cf-cost .ai-ag-muted'));
  await dlg3.getByRole('button', { name: /^Générer · environ/ }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 3);
  await sleep(300);
  const failed = await lastRow();
  ok(
    failed.includes('Échouée 2 étapes · Voix off non générée') && failed.includes('Rien n’a été décompté.'),
    `échec : « Voix off non générée », « Rien n’a été décompté. » (${failed.slice(0, 140)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix-echec${sfx}.png` });

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

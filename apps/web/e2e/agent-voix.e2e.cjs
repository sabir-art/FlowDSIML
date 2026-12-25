/**
 * AGENT-01 C4 (spec agent-01-confirmations.md §1, §3, §3.2) : voix off générée par l'agent, quota mensuel en secondes.
 *  - fenêtre « Générer la voix off de 2 étapes ? » : scripts lus, ancien audio récupérable, « Environ … de voix de
 *    synthèse », « Restant ce mois-ci : 12 min 30 s », bouton « Générer · environ … », focus sur « Annuler » ;
 *  - après le clic : « 1 sur 2 · environ … » pendant la génération, puis « Écouter l’étape 1 · 38 s de voix générées »,
 *    voix en place avec le repère IA ; « Tout annuler » remet l'ancien audio ;
 *  - quota insuffisant : encart en danger, bouton désactivé ; Échap : « Annulée par vous », rien de généré ;
 *  - échec du service : « Voix off non générée » et « Rien n’a été décompté. » ;
 *  - A3d, suppression (spec du 10/12) : fenêtre « Supprimer la voix off de l’étape 2 ? » (script gardé, « Annuler »
 *    pendant 30 jours, secondes non rendues), audio retiré sans toucher au stockage, « Tout annuler » le remet ;
 *    2 étapes : titre au pluriel et liste, Échap ne supprime rien.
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
const { sleep, jusqua } = require('./_calme.cjs');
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
  // A3d : suppression de la voix off (étape 2, ou étapes 1 et 2)
  if (/supprime/i.test(text)) {
    asked += 1;
    return toolTurn(
      body,
      {
        id: `tu_vd${asked}`,
        name: 'delete_voice',
        input: { steps: /1 et 2/.test(text) ? ['1', '2'] : ['2'] },
      },
      `conf-vd${asked}`,
    );
  }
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
      body.includes('L’ancienne voix reste rétablissable pendant 30 jours.') &&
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
  await panel.locator('.ai-vo-prog').attendreBrut();
  await page.brut.waitForFunction(() =>
    /1 sur\s2/.test(document.querySelector('.ai-vo-note')?.textContent || ''),
  );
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
  await jusqua(() => stepRow(1).voice_path === 'ws/ancien-audio.mp3');
  await page.calme();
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

  // ===== 6. A3d : supprimer la voix off (suppression douce, « Annuler » la remet) =====
  state.aiFail = false;
  const removedBefore = removed.length;
  await field.fill('Supprime la voix off de l’étape 2');
  await field.press('Enter');
  const del = page.getByRole('dialog', { name: 'Supprimer la voix off de l’étape 2 ?' });
  await del.waitFor();
  await sleep(200);
  const delBody = plain(await del.innerText());
  const delFocus = await page.evaluate(() => document.activeElement?.textContent?.trim());
  const delBtn = del.getByRole('button', { name: 'Supprimer la voix off', exact: true });
  ok(
    delBody.includes(
      'Les scripts sont gardés : seul l’audio est retiré. Sans audio, les sous-titres ne s’affichent plus.',
    ) &&
      delBody.includes(
        'Vous pourrez la rétablir pendant 30 jours, depuis l’Historique ou l’outil Voix off, sans nouveau décompte.',
      ) &&
      delBody.includes('Les secondes déjà utilisées ce mois-ci ne sont pas rendues.') &&
      (await del.locator('.ai-cf-list').count()) === 0 &&
      (await delBtn.count()) === 1 &&
      delFocus === 'Annuler' &&
      stepRow(1).voice_path === 'ws/ancien-audio.mp3',
    `suppression : titre, 3 phrases, pas de liste pour 1 étape, focus sur « Annuler », rien avant le clic (${delBody.slice(0, 220)})`,
  );
  ok(
    await page.evaluate(() =>
      /muted/.test(
        [...document.querySelectorAll('dialog[open] p')].find((x) =>
          /secondes déjà utilisées/.test(x.textContent),
        )?.className || '',
      ),
    ),
    'suppression : la phrase des secondes est atténuée',
  );
  ok(
    /À confirmer Étape 2 · Supprimer la voix off/.test(await lastRow()),
    `ligne à l’infinitif (${(await lastRow()).slice(0, 80)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix-supprimer${sfx}.png` });
  const axeDel = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axeDel.violations.length === 0,
    `axe, fenêtre de suppression (${axeDel.violations.map((v) => v.id).join(', ')})`,
  );
  const calls1 = state.agentCalls.length;
  await delBtn.click();
  await del.waitFor({ state: 'detached' });
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /Faite/.test(rows[rows.length - 1]?.textContent || '');
  });
  await jusqua(() => stepRow(1).voice_path === null);
  await page.calme();
  const delDone = await lastRow();
  const delNext = state.agentCalls[calls1];
  ok(
    stepRow(1).voice_path === null &&
      stepRow(1).voice_duration_ms === null &&
      stepRow(1).voice_transcript.startsWith('Cliquez sur') &&
      /Faite Étape 2 · Voix off supprimée/.test(delDone) &&
      delNext?.confirms?.[0]?.id === 'tu_vd4' &&
      plain(delNext.confirms[0].label) === 'Supprimer la voix off',
    `clic : audio retiré, script gardé, ligne « Voix off supprimée », clic rendu au serveur (${delDone.slice(0, 90)})`,
  );
  ok(removed.length === removedBefore, 'suppression douce : aucun fichier retiré du stockage');
  const delLog = (state.tables.demo_agent_log || []).at(-1);
  ok(
    delLog?.tool === 'delete_voice' && delLog.confirm_label === 'Supprimer la voix off',
    `Historique : suppression notée avec le libellé accepté (${delLog && delLog.tool})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix-supprimee${sfx}.png` });
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(
    stepRow(1).voice_path === 'ws/ancien-audio.mp3' &&
      stepRow(1).voice_duration_ms === 7000 &&
      removed.length === removedBefore,
    `Tout annuler : l’audio revient, rien n’est retiré du stockage (${stepRow(1).voice_path})`,
  );

  // Deux étapes : titre au pluriel et liste ; Échap ne supprime rien
  stepRow(0).voice_path = 'ws/etape-1.mp3';
  stepRow(0).voice_duration_ms = 5000;
  await page.reload();
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  await panel.waitFor();
  await field.fill('Supprime la voix off des étapes 1 et 2');
  await field.press('Enter');
  const del2 = page.getByRole('dialog', { name: 'Supprimer la voix off de 2 étapes ?' });
  await del2.waitFor();
  await sleep(200);
  const items = (await del2.locator('.ai-cf-list li').allInnerTexts()).map(plain);
  ok(
    items.length === 2 && /^Étape 1/.test(items[0]) && /^Étape 2/.test(items[1]),
    `2 étapes : liste (${items.join(' | ')})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-voix-supprimer-2${sfx}.png` });
  await page.keyboard.press('Escape');
  await del2.waitFor({ state: 'detached' });
  await sleep(500);
  ok(
    stepRow(0).voice_path === 'ws/etape-1.mp3' &&
      stepRow(1).voice_path === 'ws/ancien-audio.mp3' &&
      (await lastRow()).includes('Annulée par vous 2 étapes · Supprimer la voix off') &&
      (await lastRow()).includes('Rien n’a été supprimé.'),
    `Échap : rien supprimé, « Annulée par vous » (${(await lastRow()).slice(0, 110)})`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

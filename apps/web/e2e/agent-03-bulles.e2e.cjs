/**
 * AGENT-03 §7 (spec agent-03-retablir-suppressions.md 23a5b82c) : les bulles supprimées par l'assistant se rétablissent
 * pendant 30 jours depuis l'Historique ; et dette du 13/12 : la ligne d'Historique d'une voix off est écrite quand
 * l'enregistrement de son retrait finit par réussir.
 *  1. L'assistant supprime 2 bulles de l'étape 3 : fenêtre « pendant 30 jours, depuis l’Historique », note de la carte.
 *     Démo rouverte : « Rétablir : Bulles supprimées, Étape 3 », toast « 2 bulles rétablies. » et « Aller à l’étape 3 »,
 *     bulles revenues à leur place.
 *  2. Bulle reliée à une étape supprimée : revient sans lien, le toast ajoute la phrase.
 *  3. Étape des bulles supprimée : bouton désactivé, avec la raison. Bulles déjà revenues : « Déjà en place. ».
 *  4. Voix off : retrait d'abord en échec (aucune ligne), puis enregistré : la ligne rétablissable est écrite.
 * axe sur l'Historique. Faux Supabase et fausse tâche agent (SSE scripté), données fictives.
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/agent-03-bulles.e2e.cjs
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
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000003b1', mode: body.mode, level: 'balanced' }]]),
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
  if (/bulles/i.test(text))
    return toolTurn(
      body,
      { id: `tu_h${asked}`, name: 'delete_hotspots', input: { hotspots: ['hb', 'hc'] } },
      `conf-h${asked}`,
    );
  if (/voix/i.test(text))
    return toolTurn(
      body,
      { id: `tu_v${asked}`, name: 'delete_voice', input: { steps: ['1'] } },
      `conf-v${asked}`,
    );
  return endTurn('Je ne sais pas.');
}

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const bubble = (id, step, position, title, action = { type: 'next' }) => ({
  id,
  step_id: step,
  demo_id: DEMO,
  workspace_id: 'ws-1',
  x: 0.1 + position * 0.2,
  y: 0.3,
  w: 0.04,
  h: 0.04,
  title,
  body: '',
  placement: 'auto',
  action,
  cta: null,
  pulse: true,
  position,
  style: 'beacon',
  sel: null,
});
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
  // Étape 3 (« Merci ! ») : 3 bulles A, B, C
  s.tables.hotspots = [
    ...s.tables.hotspots,
    bubble('ha', 's3', 0, 'Bulle A'),
    bubble('hb', 's3', 1, 'Bulle B'),
    bubble('hc', 's3', 2, 'Bulle C'),
  ];
  return s;
};
const titles = (state, step) =>
  state.tables.hotspots
    .filter((h) => h.step_id === step)
    .sort((x, y) => x.position - y.position)
    .map((h) => h.title);

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
  const newPage = async (state) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await install(page, state);
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    return page;
  };
  const openHistory = async (page) => {
    await page.getByRole('button', { name: 'Plus d’options' }).first().click();
    await page.getByRole('menuitem', { name: 'Historique' }).click();
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    const panel = page.locator('[data-tool-panel="history"]');
    await panel.locator('.hi-run').first().waitFor();
    // Un clic renomme « Déplier » en « Replier » : on déplie toujours le premier restant, jusqu'au dernier
    const fold = panel.getByRole('button', { name: /^Déplier/ });
    while ((await fold.count()) > 0) await fold.first().click();
    return panel;
  };
  const toastText = async (page, re) => {
    const t = page.locator('.toast').filter({ hasText: re }).last();
    await t.waitFor({ timeout: 8000 }).catch(() => {});
    return plain(await t.innerText().catch(() => ''));
  };
  const assistant = async (page) => {
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    return panel;
  };
  const confirmDelete = async (page, panel, text, dialogName, btnName) => {
    const field = panel.getByLabel('Message à l’assistant');
    await field.fill(text);
    await field.press('Enter');
    const dlg = page.getByRole('dialog', { name: dialogName });
    await dlg.waitFor();
    await sleep(200);
    const body = plain(await dlg.innerText());
    await dlg.getByRole('button', { name: btnName, exact: true }).click();
    await dlg.waitFor({ state: 'detached' });
    await page.waitForFunction(() => {
      const rows = document.querySelectorAll('.ai-ag-act');
      return /Faite|Échouée|Non enregistr/.test(rows[rows.length - 1]?.textContent || '');
    });
    await sleep(500);
    return body;
  };

  // ===== 1. L'assistant supprime 2 bulles de l'étape 3, puis la démo est rouverte =====
  const state = baseState();
  {
    const page = await newPage(state);
    const panel = await assistant(page);
    const body = await confirmDelete(
      page,
      panel,
      'Supprime les bulles B et C',
      'Supprimer 2 bulles ?',
      'Supprimer 2 bulles',
    );
    const ht = (state.tables.hotspot_trash || [])[0];
    const log = state.tables.demo_agent_log.find((l) => l.tool === 'delete_hotspots');
    const card = plain((await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' '));
    ok(
      body.includes('Vous pourrez les rétablir pendant 30 jours, depuis l’Historique.') &&
        ht?.items.length === 2 &&
        JSON.stringify(titles(state, 's3')) === '["Bulle A"]' &&
        log?.restore_ref?.kind === 'bubbles' &&
        log.restore_ref.trash === ht.id,
      `fenêtre « pendant 30 jours », 2 bulles à la corbeille, ligne rétablissable (${JSON.stringify(log?.restore_ref)})`,
    );
    ok(
      card.includes('Rétablissable pendant 30 jours, depuis l’Historique.'),
      `carte : « Rétablissable pendant 30 jours, depuis l’Historique. » (${card.slice(0, 120)})`,
    );
    await page.close();
  }
  {
    const page = await newPage(state);
    const panel = await openHistory(page);
    const btn = panel.getByRole('button', { name: /^Rétablir/ });
    const names = (await btn.evaluateAll((xs) => xs.map((x) => x.getAttribute('aria-label')))).map(plain);
    ok(
      names.length === 1 && names[0] === 'Rétablir : Bulles supprimées, Étape 3',
      `Historique : « Rétablir : Bulles supprimées, Étape 3 » (${JSON.stringify(names)})`,
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-03-bulles-historique${sfx}.png` });
    const axe = await new AxeBuilder({ page }).include('[data-tool-panel="history"]').analyze();
    ok(axe.violations.length === 0, `axe, Historique (${axe.violations.map((v) => v.id).join(', ')})`);
    await btn.first().click();
    const tt = await toastText(page, /bulles rétablies/);
    await page.waitForFunction(() =>
      /Rétablies par vous le/.test(document.body.innerText.replace(/ /g, ' ')),
    );
    ok(
      tt.includes('2 bulles rétablies.') &&
        tt.includes('Aller à l’étape 3') &&
        !/sans lien/.test(tt) &&
        JSON.stringify(titles(state, 's3')) === '["Bulle A","Bulle B","Bulle C"]',
      `rétablies : toast « 2 bulles rétablies. » et « Aller à l’étape 3 », à leur place (${tt})`,
    );
    await page.close();
  }

  // ===== 2 et 3. Lignes préparées : lien vers une étape supprimée, étape supprimée, déjà en place =====
  {
    const s = baseState();
    const row = (id, trash, step, count, at = ago(1)) => ({
      id,
      demo_id: DEMO,
      workspace_id: 'ws-1',
      user_id: 'u-alice',
      run_id: null,
      at,
      tool: 'delete_hotspots',
      summary_key: 'agent.history.delete_hotspots',
      summary_params: { step, count },
      confirm_label: null,
      before: null,
      after: null,
      restore_ref: { kind: 'bubbles', trash },
      restored_at: null,
      restored_by: null,
    });
    const trash = (id, items) => ({
      id,
      demo_id: DEMO,
      workspace_id: 'ws-1',
      items,
      deleted_at: ago(1),
      restored_at: null,
    });
    // Étape 2 à la corbeille ; une bulle de l'étape 1 y menait
    const s2 = s.tables.steps.find((x) => x.id === 's2');
    s.tables.steps = s.tables.steps.filter((x) => x !== s2);
    s.trash = [{ ...s2, deleted_at: ago(1) }];
    s.tables.hotspot_trash = [
      trash('ht-lien', [bubble('hl', 's1', 1, 'Vers l’étape 2', { type: 'goto', stepId: 's2' })]),
      trash('ht-etape', [bubble('he', 's2', 0, 'Sur l’étape 2')]),
      trash('ht-meme', [bubble('ha', 's3', 0, 'Bulle A')]),
    ];
    s.tables.demo_agent_log = [
      row(31, 'ht-lien', 1, 1, ago(0.01)),
      row(32, 'ht-etape', 2, 1, ago(0.02)),
      row(33, 'ht-meme', 3, 1, ago(0.03)),
    ];
    const page = await newPage(s);
    const panel = await openHistory(page);
    // Étape supprimée : désactivé d'emblée, avec la raison
    const why = await panel
      .getByRole('button', { name: /^Rétablir : Bulle supprimée, Étape 2/ })
      .evaluate((x) => ({
        dis: x.getAttribute('aria-disabled'),
        desc: document.getElementById(x.getAttribute('aria-describedby') || '')?.textContent,
      }));
    ok(
      why.dis === 'true' && plain(why.desc) === 'L’étape a été supprimée : rétablissez-la d’abord.',
      `étape supprimée : bouton désactivé, raison liée (${JSON.stringify(why)})`,
    );
    // Déjà en place : pas de bouton, « Déjà en place. »
    ok(
      (await panel.getByRole('button', { name: /^Rétablir : Bulle supprimée, Étape 3/ }).count()) === 0 &&
        plain(await panel.innerText()).includes('Déjà en place.'),
      'bulle déjà revenue : « Déjà en place. », sans « Rétablir »',
    );
    // Lien vers une étape supprimée : la bulle revient sans lien, le toast le dit
    await panel.getByRole('button', { name: /^Rétablir : Bulle supprimée, Étape 1/ }).click();
    const tl = await toastText(page, /bulle rétablie/);
    const back = s.tables.hotspots.find((h) => h.id === 'hl');
    ok(
      tl.includes('1 bulle rétablie.') &&
        tl.includes('Une bulle reliée à une étape supprimée revient sans lien.') &&
        back?.action?.type === 'next',
      `lien vers une étape supprimée : revenue sans lien, phrase dans le toast (${tl})`,
    );
    await page.close();
  }

  // ===== 4. Voix off : retrait enregistré après coup, la ligne d'Historique est écrite =====
  {
    const s = baseState();
    Object.assign(
      s.tables.steps.find((x) => x.id === 's1'),
      { voice_path: 'ws-1/demo/voix-1.mp3', voice_duration_ms: 5000, voice_transcript: 'Bonjour.' },
    );
    const page = await newPage(s);
    const panel = await assistant(page);
    const failSave = (r) =>
      r.request().method() === 'PATCH'
        ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"panne"}' })
        : r.fallback();
    await page.route('**/rest/v1/steps?**', failSave);
    await confirmDelete(
      page,
      panel,
      'Supprime la voix de l’étape 1',
      'Supprimer la voix off de l’étape 1 ?',
      'Supprimer la voix off',
    );
    const before = s.tables.demo_agent_log.length;
    ok(
      before === 0 && s.tables.voice_trash?.length === 1,
      `retrait en échec : voix gardée, aucune ligne d’Historique (${before})`,
    );
    await page.unroute('**/rest/v1/steps?**', failSave);
    // Nouvel essai : automatique, ou « Réessayer » quand l'éditeur a abandonné
    const deadline = Date.now() + 40000;
    while (Date.now() < deadline && !s.tables.demo_agent_log.length) {
      const retry = page.getByRole('button', { name: 'Réessayer' });
      if (await retry.count())
        await retry
          .first()
          .click()
          .catch(() => {});
      await sleep(1000);
    }
    const log = s.tables.demo_agent_log[0];
    ok(
      s.tables.steps.find((x) => x.id === 's1').voice_path === null &&
        log?.tool === 'delete_voice' &&
        log.restore_ref?.kind === 'voice' &&
        log.restore_ref.trash === s.tables.voice_trash[0].id,
      `retrait enregistré ensuite : la ligne rétablissable est écrite (${JSON.stringify(log?.restore_ref)})`,
    );
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

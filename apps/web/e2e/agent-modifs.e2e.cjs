/**
 * AGENT-01 A3a (docs/tech/assistant-agent.md §1.5, §1.6, §3.1 ; planche HD `act` et `ai-plan`) : modifications de
 * texte de l'agent dans le panneau de l'assistant. Drapeau allumé pour ce test seulement (localStorage['fd.agent']).
 *  - mode « Me demander » : aperçu avant / après, rien n'est écrit avant « Appliquer » ; « Enregistré » après la
 *    sauvegarde ; journal de la démo sans texte de conversation ; « Tout annuler » remet l'avant ; « Ignorer » ;
 *  - plan : rien n'est modifié avant « Lancer le plan » ; lignes lancées appliquées, action hors du plan refusée ;
 *  - mode « Appliquer » : écriture refusée → « Non enregistré · nouvel essai automatique », puis « Enregistré » ;
 *  - rien ne bouge dans l'éditeur (étape sélectionnée, URL) ; région polie : bilan de la demande.
 * Faux Supabase et fausse tâche agent (SSE scripté), aucun fournisseur. Usage : [THEME=dark] [SHOTS_DIR=…] node …
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const BODY = 'Bienvenue chez {{company|vous}} : cliquez sur « + Nouvelle opportunité ».';
const SHORT = 'Cliquez sur « + Nouvelle opportunité ».';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const usage = { input: 10, output: 5 };
const RUN = 'jeton-fictif-e2e';
const startEv = (body) =>
  body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r1', mode: body.mode, level: 'balanced' }]];
const toolTurn = (body, uses, refused = []) => [
  ...startEv(body),
  ...uses.flatMap((u) => [
    ['card', { cardId: u.id, tool: u.name }],
    [
      'tool_input',
      { cardId: u.id, input: u.input, ...(refused.includes(u.id) ? { refused: 'OUT_OF_PLAN' } : {}) },
    ],
  ]),
  [
    'done',
    {
      stopReason: 'tool_use',
      usage,
      content: uses.map((u) => ({ type: 'tool_use', ...u })),
      run: RUN,
    },
  ],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
const lastResults = (body) => {
  const last = body.messages[body.messages.length - 1];
  return last.content.filter((b) => b.type === 'tool_result');
};

/** Script de la fausse tâche agent : selon la demande et le tour. */
function script(body) {
  const last = body.messages[body.messages.length - 1];
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  const results = lastResults(body);
  const has = (id) => results.find((r) => r.tool_use_id === id);
  if (has('tu_plan')) {
    const r = JSON.parse(has('tu_plan').content);
    if (!r.launched) return endTurn('D’accord, je ne change rien.');
    return toolTurn(
      body,
      [
        { id: 'tu_a', name: 'set_hotspot', input: { hotspot: 'h1', title: 'Nouvelle opportunité' } },
        { id: 'tu_b', name: 'set_step', input: { step: 1, title: 'Créer une opportunité' } },
        {
          id: 'tu_c',
          name: 'set_cta',
          input: { step: 1, label: 'Essayer', destination: 'https://acme.example/' },
        },
      ],
      ['tu_c'],
    );
  }
  if (results.length) return endTurn('C’est fait.');
  if (/raccourcis/i.test(text))
    return toolTurn(body, [{ id: 'tu_h', name: 'set_hotspot', input: { hotspot: 'h1', body: SHORT } }]);
  if (/plan/i.test(text))
    return [
      ...toolTurn(body, [
        {
          id: 'tu_plan',
          name: 'propose_plan',
          input: {
            steps: [
              { tool: 'set_hotspot', target: 'Étape 1 · Bulle 1', label: 'Retitrer la bulle' },
              { tool: 'set_step', target: 'Étape 1', label: 'Retitrer l’étape' },
            ],
          },
        },
      ]),
    ];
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
  const open = async (state, failHotspotPatch = 0) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await install(page, state);
    const patches = [];
    let refuse = failHotspotPatch;
    await page.route('**/rest/v1/hotspots**', (r) => {
      if (r.request().method() !== 'PATCH') return r.fallback();
      patches.push(r.request().postDataJSON());
      if (refuse > 0) {
        refuse--;
        return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"erreur"}' });
      }
      return r.fallback();
    });
    await page.goto(`${APP}/#/demos/${DEMO}/edit`);
    await page.waitForSelector('.canvas-frame img');
    await page.getByRole('button', { name: 'Assistant' }).click();
    const panel = page.locator('[data-tool-panel="assistant"]');
    await panel.waitFor();
    await page.evaluate(() => {
      window.__announces = [];
      const el = document.querySelector('[data-tool-panel="assistant"] [role="status"][aria-live="polite"]');
      new MutationObserver(() => window.__announces.push(el.textContent)).observe(el, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });
    return { page, panel, field: panel.getByLabel('Message à l’assistant'), patches };
  };
  const ask = async (field, text) => {
    await field.fill(text);
    await field.press('Enter');
  };
  const h1 = (state) => state.tables.hotspots.find((h) => h.id === 'h1');
  const s1 = (state) => state.tables.steps.find((s) => s.id === 's1');
  const selected = (page) =>
    page
      .locator('[aria-current="step"], .step-item.is-selected, .is-current')
      .first()
      .textContent()
      .catch(() => '');

  // ===== 1. Mode « Me demander » : aperçu, Appliquer, Enregistré, journal, Tout annuler =====
  {
    const state = stateOf();
    const { page, panel, field, patches } = await open(state);
    const url = page.url();
    const stepBefore = await selected(page);
    await ask(field, 'Raccourcis la bulle de l’étape 1');
    const card = panel.locator('.ai-ag-act').last();
    await card.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
    await card.getByRole('button', { name: 'Détails' }).click();
    const detail = await card.locator('.ai-ag-act__detail').innerText();
    ok(
      patches.length === 0 &&
        h1(state).body === BODY &&
        (await card.locator('.ai-ag-st').innerText()) === 'En attente' &&
        (await card.locator('.ai-ag-act__lab').innerText()).startsWith('Étape 1 · Bulle 1') &&
        !detail.includes('{{') &&
        (await card.locator('.ai-ag-act__detail s .var-chip').innerText()) === 'Nom de l’entreprise' &&
        detail.includes(SHORT) &&
        (await card.locator('.ai-ag-act__detail s').innerText()).startsWith('Bienvenue chez'),
      'aperçu avant / après (« Étape 1 · Bulle 1 », avant barré), variable en pastille sans {{…}}, rien d’écrit avant « Appliquer »',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-modif-apercu${sfx}.png` });
    await card.getByRole('button', { name: 'Appliquer', exact: true }).click();
    await card.locator('.ai-ag-act__save.is-saved').waitFor();
    await panel.getByText('C’est fait.').waitFor();
    const res = lastResults(state.agentCalls.at(-1))[0];
    ok(
      h1(state).body === SHORT &&
        patches.length === 1 &&
        (await card.locator('.ai-ag-act__save').innerText()).includes('Enregistré') &&
        (await card.locator('.ai-ag-st').innerText()) === 'Faite' &&
        res.tool_use_id === 'tu_h' &&
        JSON.parse(res.content).applied === true &&
        JSON.parse(res.content).saved === true,
      'Appliquer : bulle écrite en base, « Faite » puis « Enregistré », résultat renvoyé au modèle',
    );
    const logRow = (state.tables.demo_agent_log || [])[0];
    ok(
      !!logRow &&
        logRow.tool === 'set_hotspot' &&
        logRow.summary_key === 'agent.history.set_hotspot' &&
        logRow.run_id === '0b5c1f0e-0000-4000-8000-0000000000r1' &&
        !JSON.stringify(logRow).includes('Raccourcis'),
      'journal de la démo : une ligne (outil, résumé, avant / après), sans texte de conversation',
    );
    ok(
      page.url() === url && (await selected(page)) === stepBefore && (await panel.isVisible()),
      'rien ne bouge dans l’éditeur : même URL, même étape sélectionnée, panneau ouvert',
    );
    await page.waitForTimeout(200);
    const said = await page.evaluate(() => window.__announces);
    ok(said.at(-1) === '1 action faite.', `bilan annoncé (${JSON.stringify(said)})`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-modif-enregistre${sfx}.png` });
    await card.getByRole('button', { name: 'Tout annuler' }).click();
    await card.locator('.ai-ag-st.is-cancelled').waitFor();
    await page.waitForTimeout(300);
    ok(
      h1(state).body === BODY && patches.length === 2,
      'Tout annuler : la bulle revient à son texte d’avant, en base',
    );
    const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
    ok(axe.violations.length === 0, `axe, carte d’actions (${axe.violations.map((v) => v.id).join(', ')})`);

    // Ignorer : rien n'est écrit
    const n = patches.length;
    await ask(field, 'Raccourcis encore la bulle');
    const card2 = panel.locator('.ai-ag-act').last();
    await card2.getByRole('button', { name: 'Ignorer' }).click();
    await panel.locator('.ai-mention').last().waitFor();
    await page.waitForTimeout(200);
    ok(
      patches.length === n &&
        (await card2.locator('.ai-ag-st').innerText()) === 'Ignorée' &&
        JSON.parse(lastResults(state.agentCalls.at(-1))[0].content).ignored === true,
      'Ignorer : rien n’est écrit, ligne « Ignorée », le modèle le sait',
    );
    await page.close();
  }

  // ===== 2. Plan : rien avant « Lancer le plan », lignes lancées appliquées, hors du plan refusé =====
  {
    const state = stateOf();
    const { page, panel, field, patches } = await open(state);
    await ask(field, 'Fais un plan pour retitrer la bulle et l’étape');
    const plan = panel.locator('.ai-ag-plan');
    await plan.getByRole('button', { name: 'Lancer le plan' }).waitFor();
    ok(
      (await plan.locator('li').count()) === 2 &&
        (await plan.locator('.ai-ag-plan__head').innerText()) === 'Plan · 2 actions' &&
        patches.length === 0 &&
        state.agentCalls.length === 1,
      'plan proposé : 2 lignes avec leur cible, rien n’est modifié ni envoyé avant « Lancer le plan »',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-plan${sfx}.png` });
    await plan.getByRole('button', { name: 'Lancer le plan' }).click();
    await panel.getByText('C’est fait.').waitFor();
    const launch = lastResults(state.agentCalls[1])[0];
    const card = panel.locator('.ai-ag-act').last();
    const results = lastResults(state.agentCalls[2]);
    ok(
      JSON.parse(launch.content).launched === true &&
        JSON.stringify(JSON.parse(launch.content).lines) === '[0,1]' &&
        h1(state).title === 'Nouvelle opportunité' &&
        s1(state).title === 'Créer une opportunité',
      'plan lancé (lignes 0 et 1) : la bulle et l’étape sont retitrées sans autre clic',
    );
    ok(
      (await card.locator('.ai-ag-st.is-failed').count()) === 1 &&
        (await card.locator('.ai-ag-act__error').innerText()).startsWith('Hors du plan lancé') &&
        !s1(state).cta &&
        results.find((r) => r.tool_use_id === 'tu_c').is_error === true,
      'action hors du plan (refus du serveur) : jamais exécutée, ligne « Échouée » avec la raison',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-plan-lance${sfx}.png` });
    await page.close();
  }

  // ===== 3. Mode « Appliquer » : écriture refusée, nouvel essai automatique, puis Enregistré =====
  {
    const state = stateOf();
    const { page, panel, field } = await open(state, 1);
    await panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' }).click();
    await page.getByRole('menuitemradio', { name: /Appliquer et me laisser annuler/ }).click();
    await ask(field, 'Raccourcis la bulle');
    const card = panel.locator('.ai-ag-act').last();
    await card.locator('.ai-ag-act__save.is-retry').waitFor();
    ok(
      (await card.locator('.ai-ag-act__save').innerText()) === 'Non enregistré · nouvel essai automatique' &&
        (await card.locator('.ai-ag-act__save svg.lucide-refresh-cw').count()) === 1 &&
        (await card.locator('.ai-ag-act__save').evaluate((el) => {
          // Couleur d'attention du thème (jeton warning), jamais le rouge de l'échec
          const probe = document.createElement('span');
          probe.style.color = 'var(--fd-color-warning)';
          el.append(probe);
          const want = getComputedStyle(probe).color;
          probe.remove();
          return getComputedStyle(el).color === want;
        })) &&
        (await card.getByRole('button', { name: 'Appliquer', exact: true }).count()) === 0,
      'mode « Appliquer » : appliqué sans clic ; écriture refusée → « Non enregistré · nouvel essai automatique », orange, icône refresh-cw',
    );
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-non-enregistre${sfx}.png` });
    await card.locator('.ai-ag-act__save.is-saved').waitFor({ timeout: 12000 });
    ok(h1(state).body === SHORT, 'nouvel essai réussi : « Enregistré », la bulle est en base');
    await page.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

/**
 * Statut de l'IA lent ou en échec (L30 §0 7 bis et 7 ter, amendement UX 867a5db1). Pour chaque fenêtre, le statut
 * (rpc ai_status) est retenu, ou en échec avec STATUS=echec, puis l'action est déclenchée :
 *  - la fenêtre entre dans son état « en cours » (aria-busy="true") moins de 100 ms après le clic ou Entrée ;
 *  - rien n'affiche « Assistance IA désactivée » ;
 *  - le focus n'est jamais sur la page (body), pendant l'état « en cours » ni après (précision UX 475a0ff9) ;
 *  - le statut arrive (ou l'échec est constaté) : l'action aboutit, avec une seule demande envoyée.
 * En échec, un refus du serveur (IA désactivée) est dit en role="alert" avec le texte de la règle 4.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/ia-statut-lent.e2e.cjs ; WIDTH=390 pour le téléphone,
 * STATUS=echec pour le statut en échec, ONLY=<nom> pour un seul cas.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const HTML_STEP = '0b5c1f0e-0000-4000-8000-0000000000e1';
const WIDTH = Number(process.env.WIDTH || 1440);
const FAIL = process.env.STATUS === 'echec';
const BUSY_MAX_MS = 100;
let failed = 0;
const ok = (c, l) => {
  if (!c) failed++;
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
};

const AI = {
  enabled: true,
  features: {
    write: true,
    translate: true,
    suggest: true,
    generate: true,
    dataset: true,
    chart: true,
    assistant: true,
    voice: true,
    captions: true,
  },
  used: 1,
  quota: 500,
  userToday: 0,
  userDailyRequests: 30,
  workspaceQuotaReached: false,
  userQuotaReached: false,
  renewsOn: '2026-12-01',
  canEdit: true,
  canManage: true,
};

/** Réponses fictives, par tâche. */
const reply = (task, input) =>
  ({
    suggest: () => ({ suggestions: [] }),
    translate: () => ({ items: input.items.map((i) => ({ id: i.id, text: `EN ${i.text}` })) }),
    generate: () => ({
      title: 'Créer un usager',
      chapters: [{ title: '', steps: [{ title: 'Ouvrir', text: 'Ouvrez le menu.' }] }],
      quiz: [],
    }),
    assistant: () => ({
      text: 'Je propose une bulle plus directe.',
      changes: [{ id: 'h:h1:body', text: 'Cliquez sur Ajouter.' }],
    }),
    write: () => ({ text: 'Cliquez sur Ajouter.' }),
    write_all: () => ({ items: input.items.map((i) => ({ id: i.id, text: `${i.text} (corrigé)` })) }),
    voice: () => ({ path: 'voix-fictive.mp3', durationMs: 4000 }),
    dataset: () => ({ rows: Array.from({ length: input.rows }, () => input.columns.map(() => 'Nord')) }),
    chart: () => ({
      type: 'bar',
      title: 'Suivis par structure',
      labelColumn: 'structure',
      valueColumn: 'suivis',
      aggregate: 'sum',
    }),
  })[task]();

/** Page HTML avec un graphique (comme graphique-ia.e2e), et un jeu de données relié. */
const htmlPage = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Tableau</title></head><body>
  <main><h1>Tableau de bord</h1><section class="chart"><h2>Rapports par mois</h2><div class="bars">
  <div class="bar-item"><b>18</b><i style="display:block;height:54px;width:36px;background:#2897D5"></i><span>juil.</span></div>
  <div class="bar-item"><b>22</b><i style="display:block;height:66px;width:36px;background:#2897D5"></i><span>août</span></div>
  </div></section></main></body></html>`;
function withChart(state) {
  const ws = state.tables.workspaces[0].id;
  const path = `${ws}/${DEMO}/${HTML_STEP}.html`;
  state.htmlPages = { [path]: htmlPage };
  state.tables.steps.push({
    id: HTML_STEP,
    demo_id: DEMO,
    position: -1,
    kind: 'html',
    title: 'Tableau de bord',
    image_path: null,
    html_path: path,
    html_ops: [],
    html_meta: { title: 'Tableau', url: 'https://app.acme.example/', viewport: { w: 1280, h: 720 } },
  });
  state.tables.steps.sort((a, b) => a.position - b.position);
  (state.tables.demo_datasets ||= []).push({
    id: 'ds1',
    demo_id: DEMO,
    workspace_id: ws,
    name: 'Données fictives',
    columns: ['structure', 'suivis'],
    rows: [
      ['Nord', '12'],
      ['Sud', '9'],
    ],
    bindings: [],
    row_mode: 'first',
    link_column: null,
  });
}

/** Étape 1 avec une voix enregistrée et sa transcription (fenêtres Audio et Voix). */
function withVoice(state) {
  const ws = state.tables.workspaces[0].id;
  const base = state.tables.steps.find((x) => x.demo_id === DEMO && x.position === 0);
  Object.assign(base, {
    voice_path: `${ws}/${DEMO}/0b5c1f0e-0000-4000-8000-0000000000b1.webm`,
    voice_duration_ms: 9000,
    voice_transcript: 'Bienvenue. Ouvrez la fiche du jeune.',
  });
}
const bubble = async (p) => {
  await p.waitForSelector('.canvas-frame img');
  await p.locator('.canvas-hotspot').first().click();
  await p.waitForSelector('#hs-body');
  await openTool(p, 'assistant');
};
const voicePanel = async (p) => {
  await p.locator('[data-step-index="0"]').click();
  await openTool(p, 'voice');
  await p.locator('.voice-sec').waitFor();
};

/**
 * Chaque cas : route, données (`prepare`), étapes préalables avec le statut libre (`before`), ouverture de la
 * fenêtre avec SON statut retenu ou en échec (`open`), puis le geste qui lance l'action (`go`), le résultat
 * attendu (`done`) et la tâche dont on compte les demandes (`task`, null : aucune demande attendue à ce stade).
 */
const CASES = [
  {
    name: 'Suggestions',
    route: `/#/demos/${DEMO}/edit`,
    open: async (p) => {
      await p.getByRole('button', { name: 'Plus d’options' }).click();
      await p.getByRole('menuitem', { name: 'Suggestions' }).click();
    },
    go: (p) => p.getByRole('button', { name: 'Analyser la démo' }).click(),
    done: (p) => p.getByRole('button', { name: 'Analyser à nouveau' }),
    task: 'suggest',
  },
  {
    name: 'Générer une démo',
    route: '/#/demos',
    before: async (p) => {
      await p.getByRole('button', { name: 'Nouvelle démo' }).first().click();
      await p.getByRole('button', { name: 'Continuer', exact: true }).click();
      await p.getByRole('button', { name: /Générer avec l’IA/ }).waitFor();
    },
    open: async (p) => {
      await p.getByRole('button', { name: /Générer avec l’IA/ }).click();
      await p.getByLabel('Décrivez la procédure, une étape par ligne').fill('Ouvrir le menu');
    },
    go: (p) => p.getByRole('button', { name: 'Proposer les étapes' }).click(),
    done: (p) => p.getByRole('button', { name: 'Créer la démo' }),
    task: 'generate',
  },
  {
    name: 'Rédiger',
    route: `/#/demos/${DEMO}/edit`,
    open: async (p) => {
      await bubble(p);
      await p.getByRole('button', { name: 'Assistance IA' }).click();
    },
    go: (p) => p.getByRole('menuitem', { name: 'Raccourcir' }).click(),
    done: (p) => p.locator('.ai-preview').getByRole('button', { name: 'Appliquer' }),
    task: 'write',
  },
  {
    name: 'Correction',
    route: `/#/demos/${DEMO}/edit`,
    open: async (p) => {
      await bubble(p);
      await p.getByRole('button', { name: 'Assistance IA' }).click();
    },
    go: (p) => p.getByRole('menuitem', { name: 'Pour toutes les étapes' }).click(),
    done: (p) => p.getByRole('button', { name: 'Appliquer tout' }),
    task: 'write_all',
  },
  // A3d : l'assistant classique (« Rendre l’étape plus claire », puis « Appliquer ») est retiré ; l'agent ci-dessous
  // est le panneau « Assistant » de l'éditeur.
  {
    name: 'Agent',
    route: `/#/demos/${DEMO}/edit`,
    open: async (p) => {
      await p.waitForSelector('.canvas-frame img');
      await p.getByRole('button', { name: 'Assistant' }).click();
      await p.getByLabel('Message à l’assistant').fill('Comment publier avec un mot de passe ?');
    },
    go: (p) => p.getByLabel('Message à l’assistant').press('Enter'),
    done: (p) => p.locator('[data-tool-panel="assistant"] .ai-mention'),
    task: null,
  },
  {
    name: 'Jeu de données fictif',
    route: `/#/demos/${DEMO}/edit`,
    before: async (p) => {
      await p.waitForSelector('.canvas-frame img');
      await openTool(p, 'settings');
      await p.getByRole('button', { name: 'Importer un fichier CSV' }).click();
      await p.locator('.ds-dialog').getByRole('button', { name: 'Générer des données fictives' }).waitFor();
    },
    open: async (p) => {
      const dlg = p.locator('.ds-dialog');
      await dlg.getByRole('button', { name: 'Générer des données fictives' }).click();
      await dlg.getByLabel('Décrivez les colonnes').fill('structure, total');
    },
    go: (p) => p.locator('.ds-dialog').getByRole('button', { name: 'Générer', exact: true }).click(),
    done: (p) => p.getByRole('button', { name: 'Utiliser ce jeu de données' }),
    task: 'dataset',
  },
  {
    name: 'Graphique',
    route: `/#/demos/${DEMO}/edit`,
    prepare: withChart,
    open: async (p) => {
      const frame = p.frameLocator('.html-stage iframe');
      await frame.locator('h1').waitFor();
      await p.waitForTimeout(500);
      await frame.getByText('août').click();
      const panel = p.locator('.ch-fields');
      await panel.getByRole('button', { name: 'Décrire le graphique' }).click();
      await panel.getByLabel('Que doit montrer le graphique ?').fill('Suivis par structure');
    },
    go: (p) => p.locator('.ch-fields').getByRole('button', { name: 'Proposer le graphique' }).click(),
    done: (p) => p.locator('.ch-fields').getByRole('button', { name: 'Appliquer' }),
    task: 'chart',
  },
  {
    name: 'Audio (transcription)',
    route: `/#/demos/${DEMO}/edit`,
    prepare: withVoice,
    open: voicePanel,
    go: (p) => p.locator('.voice-sec').getByRole('button', { name: 'Transcrire la voix' }).click(),
    // Le statut connu, la fenêtre demande l'accord avant l'envoi : aucune demande ne part encore
    done: (p) => p.getByRole('dialog', { name: 'Envoyer l’audio pour transcription ?' }),
    task: null,
  },
  {
    name: 'Voix (génération)',
    route: `/#/demos/${DEMO}/edit`,
    prepare: withVoice,
    open: async (p) => {
      await voicePanel(p);
      await p.locator('.voice-sec').getByRole('tab', { name: /^IA/ }).click();
    },
    go: (p) => p.locator('#vo-panel').getByRole('button', { name: 'Générer la voix' }).click(),
    done: (p) => p.getByRole('button', { name: 'Utiliser cette voix' }),
    task: 'voice',
  },
];

/** Mesure dans la page : premier clic ou Entrée après l'armement, puis premier aria-busy="true" visible. */
const arm = (p) =>
  p.evaluate(() => {
    const w = { pre: document.querySelectorAll('[aria-busy="true"]').length, t0: null, t1: null };
    window.__busy = w;
    const at = () => {
      if (w.t0 == null || w.t1 != null) return;
      const el = [...document.querySelectorAll('[aria-busy="true"]')].find((e) => e.getClientRects().length);
      if (el) w.t1 = performance.now();
    };
    if (!window.__busyObs) {
      window.__busyObs = true;
      const start = (e) => {
        const b = window.__busy;
        if (b && b.t0 == null && (e.type === 'click' || e.key === 'Enter')) b.t0 = performance.now();
      };
      document.addEventListener('click', start, true);
      document.addEventListener('keydown', start, true);
      new MutationObserver(() => window.__busyAt?.()).observe(document, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['aria-busy'],
      });
    }
    window.__busyAt = at;
  });

async function runCase(b, c, refused) {
  const ctx = await b.newContext({ viewport: { width: WIDTH, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  const state = seed();
  state.ai = { ...AI };
  state.aiReply = reply;
  c.prepare?.(state);
  await install(p, state);
  let release;
  const gate = new Promise((r) => (release = r));
  let held = 0;
  let holding = !c.before;
  await p.route('**/rpc/ai_status*', async (r) => {
    if (!holding) return r.fallback();
    held++;
    if (FAIL) return r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"échec"}' });
    await gate;
    await r.fallback();
  });
  await p.goto(`${APP}${c.route}`);
  let result;
  try {
    if (c.before) {
      await c.before(p);
      holding = true;
    }
    await c.open(p);
    // Refus du serveur pendant l'échec du statut (7 ter) : l'IA est en fait désactivée
    if (refused) state.ai.enabled = false;
    await arm(p);
    await c.go(p);
    await p.waitForTimeout(300);
    const pending = held > 0;
    const busy = await p.evaluate(() => window.__busy);
    const onPage = () =>
      p.evaluate(() => !document.activeElement || document.activeElement === document.body);
    const lostDuring = await onPage();
    // Refus attendu (7 ter) : le message vient de la réponse du serveur, il peut déjà être là
    const early = !refused && (await p.locator('body').innerText()).includes('Assistance IA désactivée');
    release();
    const target = refused ? p.getByRole('alert').filter({ hasText: 'Assistance IA désactivée' }) : c.done(p);
    const done = await target
      .first()
      .waitFor({ timeout: 15000 })
      .then(
        () => true,
        () => false,
      );
    await p.waitForTimeout(200);
    const lostAfter = await onPage();
    const late = !refused && (await p.locator('body').innerText()).includes('Assistance IA désactivée');
    const calls = c.task ? (state.aiCalls || []).filter((x) => x.task === c.task).length : null;
    result = { pending, busy, early, done, late, calls, lostDuring, lostAfter };
  } catch (e) {
    release();
    result = { error: e.message.split('\n')[0] };
  }
  await ctx.close();
  return result;
}

(async () => {
  const b = await chromium.launch();
  const only = process.env.ONLY;
  const mode = FAIL ? 'statut en échec' : 'statut retenu';
  // L'éditeur ne s'ouvre que sur ordinateur : sur téléphone, seule la génération (page Démos) est vérifiée
  for (const c of CASES.filter(
    (x) => (!only || x.name === only) && (WIDTH >= 1024 || x.route === '/#/demos'),
  )) {
    const r = await runCase(b, c, false);
    const dt = r.busy && r.busy.t0 != null && r.busy.t1 != null ? Math.round(r.busy.t1 - r.busy.t0) : null;
    const label = `${c.name} (${WIDTH} px, ${mode})`;
    if (r.error) {
      ok(false, `${label} : erreur ${r.error}`);
      continue;
    }
    ok(r.pending, `${label} : action lancée avant l’arrivée du statut (cas exercé)`);
    ok(
      r.busy.pre === 0 && dt != null && dt < BUSY_MAX_MS,
      `${label} : état « en cours » (aria-busy) visible en moins de ${BUSY_MAX_MS} ms (${dt != null ? `${dt} ms` : 'jamais'}${
        r.busy.pre ? `, ${r.busy.pre} aria-busy déjà présent` : ''
      })`,
    );
    ok(!r.early && !r.late, `${label} : jamais « Assistance IA désactivée »`);
    ok(r.done, `${label} : l’action aboutit à l’arrivée du statut`);
    ok(
      !r.lostDuring && !r.lostAfter,
      `${label} : focus jamais sur la page${r.lostDuring ? ' (perdu pendant l’état en cours)' : ''}${
        r.lostAfter ? ' (perdu après)' : ''
      }`,
    );
    if (c.task) ok(r.calls === 1, `${label} : une seule demande « ${c.task} » envoyée (${r.calls})`);
  }
  // D23 (r105) : une seule langue. La fenêtre « Traduire » n'est plus proposée : son entrée est vérifiée absente
  if (WIDTH >= 1024 && (!only || only === 'Traduire')) {
    const ctx = await b.newContext({ viewport: { width: WIDTH, height: 900 }, locale: 'fr-FR' });
    const p = await ctx.newPage();
    const state = seed();
    state.ai = { ...AI };
    await install(p, state);
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.getByRole('button', { name: 'Plus d’options' }).click();
    await p.getByRole('menu').waitFor();
    const items = await p.getByRole('menuitem').allInnerTexts();
    ok(
      items.length > 3 && !items.some((x) => /Tradui/.test(x)),
      `Traduire (${WIDTH} px) : « Traduire la démo… » absent de « Plus d’options » (D23)`,
    );
    await ctx.close();
  }
  // 7 ter : statut en échec et IA désactivée côté serveur : le refus est dit en role="alert" (règle 4). Avant D23,
  // sur la fenêtre Traduire ; maintenant sur Suggestions, autre fenêtre IA de l'éditeur
  const t = CASES.find((x) => x.name === (WIDTH >= 1024 ? 'Suggestions' : 'Générer une démo'));
  if (FAIL && (!only || only === t.name)) {
    const r = await runCase(b, t, true);
    ok(
      !r.error && r.pending && r.done && !r.lostDuring && !r.lostAfter,
      `${t.name} (${WIDTH} px, statut en échec) : l’action part et le refus du serveur est dit en alerte (« Assistance IA désactivée… »)${
        r.error ? ` (erreur : ${r.error})` : r.done ? '' : ` (${JSON.stringify(r)})`
      }`,
    );
  }
  await b.close();
  if (failed) process.exit(1);
})();

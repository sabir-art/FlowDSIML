/**
 * Statut de l'IA lent (défaut du 09/12, accord du chef) : une action d'IA lancée avant l'arrivée du statut
 * (rpc ai_status) attend ce statut au lieu de conclure « Assistance IA désactivée ». Pour chaque fenêtre, le
 * statut est retenu, l'action est déclenchée pendant le chargement, puis le statut arrive : l'action doit
 * aboutir. Aucun changement visible : les boutons restent actifs pendant le chargement.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/ia-statut-lent.e2e.cjs ; WIDTH=390 pour le téléphone.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { openTool } = require('./editor-rail.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const HTML_STEP = '0b5c1f0e-0000-4000-8000-0000000000e1';
const WIDTH = Number(process.env.WIDTH || 1440);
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

/**
 * Chaque cas : route, préparation des données, étapes préalables (`before`, statut libre : l'entrée d'une
 * fenêtre d'IA n'est proposée qu'une fois le statut connu), puis ouverture de la fenêtre et action déclenchée
 * pendant le chargement de SON statut (retenu), et le résultat attendu une fois ce statut arrivé.
 */
const CASES = [
  {
    name: 'Suggestions',
    route: `/#/demos/${DEMO}/edit`,
    act: async (p) => {
      await p.getByRole('button', { name: 'Plus d’options' }).click();
      await p.getByRole('menuitem', { name: 'Suggestions' }).click();
      await p.getByRole('button', { name: 'Analyser la démo' }).click();
    },
    done: (p) => p.getByRole('button', { name: 'Analyser à nouveau' }),
  },
  {
    name: 'Traduire',
    route: `/#/demos/${DEMO}/edit`,
    act: async (p) => {
      await p.getByRole('button', { name: 'Plus d’options' }).click();
      await p.getByRole('menuitem', { name: 'Traduire la démo…' }).click();
      await p.getByRole('button', { name: 'Préparer la traduction' }).click();
    },
    done: (p) => p.getByRole('button', { name: 'Créer la copie' }),
  },
  {
    name: 'Générer une démo',
    route: '/#/demos',
    before: async (p) => {
      await p.getByRole('button', { name: 'Nouvelle démo' }).first().click();
      await p.getByRole('button', { name: 'Continuer', exact: true }).click();
      await p.getByRole('button', { name: /Générer avec l’IA/ }).waitFor();
    },
    act: async (p) => {
      await p.getByRole('button', { name: /Générer avec l’IA/ }).click();
      await p.getByLabel('Décrivez la procédure, une étape par ligne').fill('Ouvrir le menu');
      await p.getByRole('button', { name: 'Proposer les étapes' }).click();
    },
    done: (p) => p.getByRole('button', { name: 'Créer la démo' }),
  },
  {
    name: 'Assistant',
    route: `/#/demos/${DEMO}/edit`,
    act: async (p) => {
      await p.getByRole('button', { name: 'Assistant' }).click();
      await p.getByRole('button', { name: 'Rendre l’étape plus claire' }).click();
    },
    done: (p) => p.getByRole('button', { name: 'Appliquer' }),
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
    act: async (p) => {
      const dlg = p.locator('.ds-dialog');
      await dlg.getByRole('button', { name: 'Générer des données fictives' }).click();
      await dlg.getByLabel('Décrivez les colonnes').fill('structure, total');
      await dlg.getByRole('button', { name: 'Générer', exact: true }).click();
    },
    done: (p) => p.getByRole('button', { name: 'Utiliser ce jeu de données' }),
  },
  {
    name: 'Graphique',
    route: `/#/demos/${DEMO}/edit`,
    prepare: withChart,
    act: async (p) => {
      const frame = p.frameLocator('.html-stage iframe');
      await frame.locator('h1').waitFor();
      await p.waitForTimeout(500);
      await frame.getByText('août').click();
      const panel = p.locator('.ch-fields');
      await panel.getByRole('button', { name: 'Décrire le graphique' }).click();
      await panel.getByLabel('Que doit montrer le graphique ?').fill('Suivis par structure');
      await panel.getByRole('button', { name: 'Proposer le graphique' }).click();
    },
    done: (p) => p.locator('.ch-fields').getByRole('button', { name: 'Appliquer' }),
  },
];

(async () => {
  const b = await chromium.launch();
  const only = process.env.ONLY;
  // L'éditeur ne s'ouvre que sur ordinateur : sur téléphone, seule la génération (page Démos) est vérifiée
  for (const c of CASES.filter(
    (x) => (!only || x.name === only) && (WIDTH >= 1024 || x.route === '/#/demos'),
  )) {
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
      if (holding) {
        held++;
        await gate;
      }
      await r.fallback();
    });
    await p.goto(`${APP}${c.route}`);
    let result;
    try {
      if (c.before) {
        await c.before(p);
        holding = true;
      }
      await c.act(p);
      // L'action est partie pendant le chargement ; le statut arrive ensuite
      await p.waitForTimeout(300);
      const pending = held > 0;
      release();
      const done = await c
        .done(p)
        .first()
        .waitFor({ timeout: 15000 })
        .then(
          () => true,
          () => false,
        );
      const disabled = (await p.locator('body').innerText()).includes('Assistance IA désactivée');
      result = { pending, done, disabled };
    } catch (e) {
      release();
      result = { error: e.message.split('\n')[0] };
    }
    ok(
      !result.error && result.pending && result.done && !result.disabled,
      `${c.name} (${WIDTH} px) : action lancée pendant le chargement du statut, puis aboutie${
        result.error
          ? ` (erreur : ${result.error})`
          : !result.pending
            ? ' (statut non retenu : cas non exercé)'
            : result.disabled
              ? ' (« Assistance IA désactivée » affiché)'
              : !result.done
                ? ' (résultat jamais affiché)'
                : ''
      }`,
    );
    await ctx.close();
  }
  await b.close();
  if (failed) process.exit(1);
})();

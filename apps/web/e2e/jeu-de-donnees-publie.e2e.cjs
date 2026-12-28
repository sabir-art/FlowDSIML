/**
 * Jeu de données : le fichier publié ne porte que ce que tout visiteur voit, la ligne d'un visiteur vient du serveur. Publication
 * depuis l'éditeur, puis lecteur : adresse, lien personnalisé, valeur inconnue. Fenêtre Diffuser : SCORM et Hors ligne
 * disent qu'ils ne sont pas personnalisés. Données fictives, faux Supabase. Usage : node e2e/jeu-de-donnees-publie.e2e.cjs
 */
require('./_delai.cjs');
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jusqua } = require('./_calme.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const PLAYER = process.env.PLAYER_URL || 'http://localhost:5174';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** Valeurs du jeu. Les nombres sont cherchés seuls : « 932 » peut apparaître au hasard dans un identifiant ou une heure. */
const VALEURS = /Antenne (?:Nord|Sud)|alice@|bob@|(?<![\w.-])(?:1 248|932)(?![\w-])/;

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const suivi = (p) =>
    p.on('pageerror', (e) => /sandboxed|allow-same-origin/.test(e.message) || errors.push(e.message));
  const state = seed();
  const t = state.tables;
  const demo = t.demos.find((d) => d.id === DEMO);
  const ws = demo.workspace_id;
  const base = t.steps.find((s) => s.demo_id === DEMO && s.kind === 'image');
  t.variables.push({ id: 'var-eq', workspace_id: ws, key: 'equipe', label: 'Équipe', default_value: '' });
  t.steps.push({
    ...base,
    id: 'page-1',
    position: -1,
    kind: 'html',
    title: 'Tableau',
    image_path: null,
    element_meta: {},
    options: {},
    blurs: [],
    html_path: `${ws}/${DEMO}/page.html`,
    html_ops: [],
    html_meta: { url: 'https://app.example.com/', links: [], viewport: { w: 1280, h: 720 } },
  });
  state.storage[`html/${ws}/${DEMO}/page.html`] = {
    data: Buffer.from(
      '<!doctype html><html><head><meta charset="utf-8"></head><body><h1>Tableau</h1><b class="value">valeur de la capture</b></body></html>',
    ),
    type: 'text/html',
  };
  const jeu = {
    id: 'ds-1',
    demo_id: DEMO,
    workspace_id: ws,
    file_name: 'equipes.csv',
    columns: ['equipe', 'rapports', 'contact'],
    rows: [
      ['Antenne Nord', '1 248', 'alice@nord.example'],
      ['Antenne Sud', '932', 'bob@sud.example'],
    ],
    bindings: [
      { column: 'equipe', kind: 'variable', key: 'equipe' },
      { column: 'rapports', kind: 'element', stepId: 'page-1', sel: 'b.value' },
    ],
    row_mode: 'link',
    link_column: 'equipe',
    updated_at: '2026-11-19T10:00:00Z',
  };
  t.demo_datasets = [jeu];
  t.share_links.push(
    {
      id: 'l-1',
      demo_id: DEMO,
      workspace_id: ws,
      token: 'jeton-sud',
      name: 'Sud',
      variables: {},
      is_active: true,
      dataset_row: 1,
    },
    {
      id: 'l-2',
      demo_id: DEMO,
      workspace_id: ws,
      token: 'jeton-nord',
      name: 'Nord',
      variables: { equipe: 'antenne nord' },
      is_active: true,
    },
  );
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  suivi(p);
  await install(p, state);

  const publie = async () => {
    await p.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p.reload();
    await p.locator('.step-item, [data-step-index]').first().waitFor();
    await p
      .locator('.ed-bar')
      .getByRole('button', { name: /^Publier/ })
      .first()
      .click();
    const dlg = p.locator('dialog.gdpr-dialog[open]');
    await dlg.waitFor();
    await dlg.getByLabel(/J’ai relu/).check();
    const n = t.demo_versions.length;
    await dlg.getByRole('button', { name: 'Publier', exact: true }).click();
    await jusqua(() => t.demo_versions.length > n);
    await jusqua(() => t.demos.find((d) => d.id === DEMO).current_version_id === t.demo_versions.at(-1).id);
    await p.waitForFunction(() => /published=1/.test(location.hash));
  };
  const enLigne = () =>
    Object.entries(state.storage)
      .filter(([k]) => k.startsWith(`published/${DEMO}/`))
      .filter(([k, f]) => /\.(json|html)$/.test(k) && VALEURS.test(Buffer.from(f.data).toString()))
      .map(([k]) => k.split('/').pop());
  /** Valeur montrée dans la page de l'étape. */
  const lit = async (adresse) => {
    const c = await themedContext(b, { viewport: { width: 1280, height: 860 }, locale: 'fr-FR' });
    const v = await c.newPage();
    suivi(v);
    await install(v, state);
    await v.goto(`${PLAYER}/${adresse}`);
    const h1 = v.frameLocator('iframe').locator('h1');
    await h1.waitFor();
    await v.waitForTimeout(500);
    const texte = await v.frameLocator('iframe').locator('b.value').textContent();
    await c.close();
    return texte;
  };
  const verifie = async (cas, attendu) => {
    const [nom, adresse] = cas;
    const vu = await lit(adresse);
    ok(vu === attendu, `lecteur, ${nom} : « ${vu} »`);
  };

  // La recherche trouve chaque valeur du jeu, seule ou dans une page, et rien d'autre
  ok(
    jeu.rows.flat().every((v) => VALEURS.test(JSON.stringify({ v })) && VALEURS.test(`<b>${v}</b>`)) &&
      !VALEURS.test(
        '{"versionId":"932b334a-6932-4932-8932-0c96bf724932","publishedAt":"2026-12-28T18:24:16.932Z"}',
      ),
    'recherche : chaque valeur du jeu est trouvée, pas un identifiant ni une heure',
  );

  // ===== Selon le lien =====
  await publie();
  const m = t.demo_versions.at(-1).manifest;
  ok(
    m.dataset.rows.length === 0 && m.dataset.remote === true && !enLigne().length,
    `selon le lien : aucune ligne dans les fichiers publiés (${enLigne().join(', ') || 'aucune'})`,
  );
  await verifie(['sans valeur', `#/d/${DEMO}`], 'valeur de la capture');
  ok(!(state.datasetCalls || []).length, 'sans valeur ni lien : rien n’est demandé au serveur');
  await verifie(['valeur connue', `?equipe=antenne%20sud#/d/${DEMO}`], '932');
  await verifie(['valeur inconnue', `?equipe=Ouest#/d/${DEMO}`], 'valeur de la capture');
  await verifie(['lien, ligne choisie', '#/l/jeton-sud'], '932');
  await verifie(['lien, variable remplie', '#/l/jeton-nord'], '1 248');

  // ===== Débit dépassé : les valeurs de la capture, que la valeur existe ou non =====
  state.datasetMisses = { [DEMO]: 19 };
  await verifie(['20e valeur inconnue', `?equipe=Est#/d/${DEMO}`], 'valeur de la capture');
  const apres = [];
  for (const v of ['antenne%20sud', 'antenne%20nord', 'Ouest'])
    apres.push(await lit(`?equipe=${v}#/d/${DEMO}`));
  ok(
    apres.every((x) => x === 'valeur de la capture'),
    `débit dépassé : même affichage, valeur connue ou non (${[...new Set(apres)].join(' | ')})`,
  );
  await verifie(['débit dépassé, lien avec sa ligne', '#/l/jeton-sud'], '932');
  state.datasetMisses = {};

  // ===== Diffuser =====
  const diffuse = async () => {
    await p.goto(`${APP}/#/demos`);
    await p.reload();
    await p
      .locator('.demo-card, tr', { hasText: demo.title })
      .first()
      .getByRole('button', { name: /^Actions/ })
      .click();
    await p.getByRole('menuitem', { name: 'Diffuser' }).click();
    const dlg = p.locator('dialog.dif-dialog[open]');
    await dlg.waitFor();
    return dlg;
  };
  const onglet = async (dlg, nom) => {
    await dlg.getByRole('tab', { name: nom }).click();
    await dlg.getByRole('tab', { name: nom, selected: true }).waitFor();
  };
  let dlg = await diffuse();
  for (const [nom, debut, id] of [
    ['SCORM', 'Ce paquet montre les valeurs de la capture', 'scorm'],
    ['Hors ligne', 'Cette archive montre les valeurs de la capture', 'hors-ligne'],
  ]) {
    await onglet(dlg, nom);
    ok(
      await dlg.getByText(debut).isVisible(),
      `Diffuser, ${nom} : dit que le fichier n’est pas personnalisé`,
    );
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/jeu-de-donnees-${id}${sfx}.png` });
  }

  // ===== Première ligne =====
  Object.assign(jeu, { row_mode: 'first' });
  await publie();
  const un = t.demo_versions.at(-1).manifest.dataset;
  ok(
    un.rows.length === 1 && un.rows[0][1] === '1 248' && !/Antenne Sud|bob@/.test(JSON.stringify(un)),
    `première ligne : elle seule est publiée (${un.rows.length})`,
  );
  await verifie(['première ligne', `#/d/${DEMO}`], '1 248');
  await verifie(['première ligne, lien avec sa ligne', '#/l/jeton-sud'], '932');
  dlg = await diffuse();
  await onglet(dlg, 'SCORM');
  await dlg.getByText('Un fichier .zip à importer').waitFor();
  ok(
    !(await dlg.locator('.dif-dataset').count()),
    'Diffuser : pas de note quand la démo ne dépend pas du lien',
  );

  ok(!errors.length, `aucune erreur de page (${errors.join(' | ') || 'aucune'})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

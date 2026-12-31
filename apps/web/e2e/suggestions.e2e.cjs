/**
 * Test e2e L30-04 : Suggestions (bouton à côté de l'aide, vérifications locales en tête « Vérification »,
 * Analyser la démo, propositions groupées par étape, Appliquer avec Annuler, Ignorer, liste vide,
 * jamais recalculée sans action). Données fictives, aucun appel au fournisseur.
 * Usage : SHOTS_DIR=… [THEME=dark] node e2e/suggestions.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { fromMore } = require('./editor-rail.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const shot = async (name) => {
    for (const x of await page.locator('.toast button[aria-label]').all()) await x.click().catch(() => {});
    await page.waitForTimeout(250);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}${sfx}.png` });
  };
  const state = seed();
  state.tables.hotspots[0].body = `${'Cliquez ici pour ouvrir le formulaire de création. '.repeat(6)}`.trim();
  state.ai = {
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
    used: 3,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    workspaceQuotaReached: false,
    userQuotaReached: false,
    renewsOn: '2026-12-01',
    canEdit: true,
    canManage: true,
  };
  state.aiReply = (task, input) => ({
    suggestions: [
      {
        id: 'h:h1:body',
        type: 'length',
        message: 'Le texte répète la même consigne.',
        proposal: 'Cliquez sur « + Nouvelle opportunité » pour ouvrir le formulaire.',
      },
      {
        id: 's:s2:title',
        type: 'consistency',
        message: 'Les titres d’étapes ne suivent pas le même modèle.',
        proposal: 'Ouvrir le rapport',
      },
      { id: 'inconnu', type: 'clarity', message: 'Ignorée', proposal: 'x' },
    ].filter((s) => input.items.some((i) => i.id === s.id)),
  });
  // Recette 277f878 §1 : deux titres techniques laissés par la capture, signalés chacun avec son champ
  state.tables.steps.find((x) => x.id === 's3').title = 'div:has(> #search-input) > button.btn-primary';
  state.tables.hotspots.find((h) => h.id === 'h1').title = 'Generate speechText to SpeechOpen';
  await install(page, state);
  const hs = (id) => state.tables.hotspots.find((h) => h.id === id);
  const st = (id) => state.tables.steps.find((s) => s.id === id);

  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  // L48-E §6 : « Suggestions » est dans le menu « Plus d’options » de la barre
  await fromMore(page, 'Suggestions');
  const panel = page.getByRole('dialog', { name: 'Suggestions' });
  await panel.waitFor();
  // Revue L3-01 : Suggestions reste dans la colonne de droite. Le rail, le canevas et les commentaires (fermés ou
  // ouverts) ne sont jamais couverts, avec ou sans panneau d'outil
  {
    const colonne = async (etat) => {
      await page.waitForTimeout(300);
      const p = await panel.boundingBox();
      const rail = await page.locator('.ed-rail').boundingBox();
      const dock = await page.locator('.cm-dock').boundingBox();
      const scene = await page.locator('.stage-main').boundingBox();
      ok(
        p.x >= dock.x + dock.width && p.x >= scene.x + scene.width && p.x + p.width <= rail.x,
        `L3-01 : ${etat} : panneau entre ${Math.round(dock.x + dock.width)} (commentaires et canevas) et ${Math.round(rail.x)} (rail) (${Math.round(p.x)} à ${Math.round(p.x + p.width)})`,
      );
    };
    await colonne('commentaires fermés');
    await page.locator('.cm-dock__toggle').first().click();
    await page.locator('.cm-dock.is-open').waitFor();
    await colonne('commentaires ouverts');
    await shot('l3-01-commentaires-ouverts');
    await page.locator('.cm-dock__toggle').first().click();
    await page.locator('.ed-rail [data-tool="design"]').click();
    await page.locator('[data-tool-panel="design"]').waitFor();
    ok((await panel.count()) === 1, 'L3-01 : un outil du rail s’ouvre sans fermer Suggestions');
    // Le même bouton referme l'outil : la colonne reste réservée
    await page.locator('.ed-rail [data-tool="design"]').click();
    await page.locator('[data-tool-panel]').waitFor({ state: 'detached' });
    await colonne('aucun outil ouvert');
    await shot('l3-01-sans-outil');
    await page.locator('.ed-rail [data-tool="step"]').click();
  }
  const checks = panel.locator('.ai-sg-badge.is-local');
  ok(
    (await checks.count()) >= 2,
    `Vérifications locales (texte alternatif, longueur) : ${await checks.count()}`,
  );
  ok((await checks.first().textContent()) === 'Vérification', 'Libellé « Vérification », sans mention IA');
  ok((await panel.getByText('Généré par IA, à vérifier').count()) === 0, 'Pas de mention IA avant l’analyse');
  ok(!(state.aiCalls || []).length, 'Rien n’est envoyé à l’ouverture');
  {
    const txt = await panel.innerText();
    ok(
      txt.includes('Titre de la bulle\u00a0: «\u202fGenerate speechText to S…\u202f»') &&
        txt.includes('Titre de l’étape\u00a0: «\u202fdiv:has(> #search-input)…\u202f»'),
      'Titres techniques : chaque signalement cite son champ et le début du texte',
    );
  }
  await shot('l30-04-verifications');
  await panel.getByRole('button', { name: 'Analyser la démo' }).click();
  await panel.getByRole('button', { name: 'Analyser à nouveau' }).waitFor();
  await panel.locator('.ai-sg-badge:not(.is-local)').first().waitFor();
  const call = state.aiCalls.at(-1);
  ok(
    call.task === 'suggest' && call.items === undefined && call.input.items.length >= 3,
    'Demande : titres et textes',
  );
  ok(!/image|alt_text|data:/.test(JSON.stringify(call)), 'Aucune image envoyée');
  ok(
    (await panel.locator('.ai-sg-badge:not(.is-local)').count()) === 2,
    'Deux propositions (id inconnu écarté)',
  );
  ok((await panel.getByText('Généré par IA, à vérifier').count()) === 1, 'Mention de la règle 2 en tête');
  ok((await panel.getByRole('heading', { level: 3, name: 'Étape 1' }).count()) === 1, 'Groupées par étape');
  ok(
    (await panel.getByText('Cohérence').count()) === 1 && (await panel.getByText('Longueur').count()) >= 1,
    'Types libellés',
  );
  await shot('l30-04-suggestions');
  const n = state.aiCalls.length;
  const item = panel.locator('li', { hasText: 'Les titres d’étapes' });
  await item.getByRole('button', { name: 'Appliquer' }).click();
  await page.getByText('Texte appliqué.').waitFor();
  await page.waitForTimeout(900);
  ok(st('s2').title === 'Ouvrir le rapport', 'Appliquer : titre d’étape modifié');
  ok(
    (await panel.locator('li', { hasText: 'Les titres d’étapes' }).count()) === 0,
    'Suggestion appliquée retirée',
  );
  await page.locator('.toast').getByRole('button', { name: 'Annuler' }).click();
  await page.waitForTimeout(900);
  ok(st('s2').title !== 'Ouvrir le rapport', 'Annuler : titre d’origine');
  const body = hs('h1').body;
  await panel.locator('li', { hasText: 'répète' }).getByRole('button', { name: 'Ignorer' }).click();
  ok(hs('h1').body === body, 'Ignorer : rien n’est modifié');
  ok(state.aiCalls.length === n, 'Jamais recalculée sans action');
  // Vérification locale : ouvrir l'étape
  await panel
    .locator('li', { hasText: 'texte alternatif' })
    .first()
    .getByRole('button', { name: 'Ouvrir l’étape' })
    .click();
  ok((await page.locator('#st-alt').count()) === 1, 'Vérification : l’étape s’ouvre sur le champ concerné');
  // Liste vide
  while ((await panel.locator('li').count()) > 0)
    await panel.locator('li').first().getByRole('button', { name: 'Ignorer' }).click();
  state.aiReply = () => ({ suggestions: [] });
  await panel.getByRole('button', { name: 'Analyser à nouveau' }).click();
  await panel.getByText('Aucune suggestion pour cette démo.').waitFor();
  ok(true, 'Liste vide : « Aucune suggestion pour cette démo. »');
  await page.keyboard.press('Escape');
  ok((await panel.count()) === 0, 'Échap ferme le panneau');

  // Recette 277f878 §3 : au-delà de 100 textes, le panneau dit que l'analyse est limitée et d'où
  {
    const st2 = seed();
    st2.ai = state.ai;
    st2.aiReply = () => ({ suggestions: [] });
    const h0 = st2.tables.hotspots[0];
    for (let i = 0; i < 60; i++)
      st2.tables.hotspots.push({
        ...h0,
        id: `hx${i}`,
        step_id: 's2',
        position: i,
        title: `Bulle ${i + 1}`,
        body: `Texte de la bulle ${i + 1}.`,
      });
    const p2 = await ctx.newPage();
    p2.on('pageerror', (e) => errors.push(e.message));
    await install(p2, st2);
    await p2.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p2.waitForSelector('.canvas-frame img');
    await fromMore(p2, 'Suggestions');
    const panel2 = p2.getByRole('dialog', { name: 'Suggestions' });
    await panel2.getByRole('button', { name: 'Analyser la démo' }).click();
    await panel2.getByRole('button', { name: 'Analyser à nouveau' }).waitFor();
    const sent = st2.aiCalls.at(-1);
    const limit = panel2.locator('.ai-sg-limit');
    const txt = (await limit.count()) ? await limit.innerText() : '';
    ok(
      JSON.stringify(sent).split('"id":').length - 1 === 100 &&
        /^Analyse limitée aux 100 premiers textes sur\s12\d\s: .* à partir de l’étape 2/.test(txt),
      `Limite de 100 textes : dite dans le panneau (« ${txt} »)`,
    );
    if (SHOTS) await p2.screenshot({ path: `${SHOTS}/l30-04-limite${sfx}.png` });
    await p2.close();
  }

  // Statut de l'IA encore en chargement (réseau lent) : l'analyse attend ce statut, au lieu de conclure
  // « Assistance IA désactivée » (cause de l'échec intermittent de controles-natifs sur main, 09/12). Le bouton
  // reste actif : l'action attend le statut (useAiStatus().ready), sans changement visible ; voir ia-statut-lent
  {
    const st3 = seed();
    st3.ai = state.ai;
    st3.aiReply = () => ({ suggestions: [] });
    const p3 = await ctx.newPage();
    p3.on('pageerror', (e) => errors.push(e.message));
    await install(p3, st3);
    let release;
    const gate = new Promise((r) => (release = r));
    await p3.route('**/rpc/ai_status*', async (r) => {
      await gate;
      await r.fallback();
    });
    await p3.goto(`${APP}/#/demos/${DEMO}/edit`);
    await p3.waitForSelector('.canvas-frame img');
    await fromMore(p3, 'Suggestions');
    const panel3 = p3.getByRole('dialog', { name: 'Suggestions' });
    const analyse = panel3.getByRole('button', { name: 'Analyser la démo' });
    ok(await analyse.isEnabled(), 'Statut de l’IA en chargement : « Analyser la démo » reste actif');
    // Clic pendant le chargement, statut rendu ensuite : l'analyse doit avoir lieu
    const clicked = analyse.click();
    await p3.waitForTimeout(500);
    release();
    await clicked;
    await panel3
      .locator('.ai-after[role="alert"]')
      .or(panel3.getByRole('button', { name: 'Analyser à nouveau' }))
      .first()
      .waitFor();
    ok(
      (await panel3.getByRole('button', { name: 'Analyser à nouveau' }).count()) === 1 &&
        !(await panel3.innerText()).includes('désactivée'),
      'Clic pendant le chargement : l’analyse a lieu, sans « Assistance IA désactivée »',
    );
    await p3.close();
  }

  ok(errors.length === 0, `aucune erreur de page (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

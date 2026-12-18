/**
 * Outils « plus tard », fenêtres C (AGENT-01 confirmations §1 quinquies), sur le faux fournisseur :
 *  - delete_cta : titre, libellé et domaine seul (jamais l'adresse complète), focus sur « Annuler », rien avant le
 *    clic ; Échap → « Annulée par vous », rien de supprimé ; clic → bouton retiré, ligne « Bouton d’action supprimé »,
 *    clic rendu au serveur ; « Tout annuler » → bouton remis ; axe ;
 *  - delete_image_layer : titre avec le nom coupé au milieu (extension gardée), « la capture ne change pas » ; clic →
 *    image retirée de l'étape seule, ligne « Image supprimée · Étape 2 » ; « Tout annuler » → même rang de calque ;
 *  - delete_form : titre, 3 champs, leads toujours dits (2), « Annuler » ; clic → formulaire supprimé, étape 2
 *    débranchée, leads gardés, ligne « Formulaire supprimé » ; « Tout annuler » → formulaire et branchement remis ;
 *  - set_variable (§1 quater) d'une variable utilisée ailleurs : fenêtre « dans tout l’espace », titres lisibles et
 *    démo non visible sans titre, lignes avant → après ; clic → modifiée ; « Tout annuler » → remise ;
 *  - delete_variable : inutilisée → fenêtre réduite, clic → supprimée, « Tout annuler » → remise ; utilisée → refus ;
 *  - clair et sombre (THEME=dark).
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const plain = (x) => String(x ?? '').replace(/[\u00a0\u202f]/g, ' ');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const usage = { input: 10, output: 5 };
// `confirm` : jeton de l'action C, émis par le serveur avec l'entrée de l'outil (§3.2)
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r9', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, confirm }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
let turn = 0;
function script(body) {
  const last = body.messages[body.messages.length - 1];
  // Faux fournisseur honnête (recette UX 5c15a75b) : après une erreur ou un refus, jamais « C’est fait »
  const result = last.content.find((b) => b.type === 'tool_result');
  if (result) {
    const declined = /"confirmed":\s*false/.test(String(result.content));
    return endTurn(result.is_error || declined ? 'Rien n’a été fait.' : 'C’est fait.');
  }
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/bouton d’action/i.test(text))
    return toolTurn(
      body,
      { id: `tu_cta${++turn}`, name: 'delete_cta', input: { step: 1 } },
      `jeton-c-${turn}`,
    );
  if (/renomme l’entreprise/i.test(text))
    return toolTurn(
      body,
      { id: `tu_setvar${++turn}`, name: 'set_variable', input: { key: 'company', label: 'Structure' } },
      `jeton-c-${turn}`,
    );
  if (/supprime la variable (\w+)/i.test(text))
    return toolTurn(
      body,
      {
        id: `tu_delvar${++turn}`,
        name: 'delete_variable',
        input: { key: /produit/i.test(text) ? 'product' : 'company' },
      },
      `jeton-c-${turn}`,
    );
  if (/formulaire/i.test(text))
    return toolTurn(body, { id: `tu_form${++turn}`, name: 'delete_form', input: {} }, `jeton-c-${turn}`);
  if (/image/i.test(text))
    return toolTurn(
      body,
      { id: `tu_img${++turn}`, name: 'delete_image_layer', input: { layer: 'L1' } },
      `jeton-c-${turn}`,
    );
  return endTurn('Je ne sais pas.');
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const state = seed();
  state.ai = {
    enabled: true,
    features: { write: true, translate: true, assistant: true },
    used: 0,
    quota: 500,
    userToday: 0,
    userDailyRequests: 30,
    canEdit: true,
    canManage: true,
  };
  state.agentScript = script;
  const steps = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position);
  const CTA = { label: 'Essayer gratuitement', url: 'https://www.acme.example/essai?source=demo' };
  steps[0].cta = { ...CTA };
  const s1 = () => state.tables.steps.find((s) => s.id === steps[0].id);
  const s2 = () => state.tables.steps.find((s) => s.id === steps[1].id);
  const LONG = 'capture-ecran-tableau-de-bord-version-finale-final.png';
  const LAYERS = [
    { id: 'L1', path: 'ws/l1.png', name: LONG, rect: { x: 10, y: 10, w: 20, h: 10 } },
    { id: 'L2', path: 'ws/l2.png', name: 'fleche.png', rect: { x: 50, y: 50, w: 10, h: 10 } },
  ];
  steps[1].options = { ...(steps[1].options || {}), images: LAYERS.map((l) => ({ ...l })) };
  const FORM = {
    id: '0b5c1f0e-0000-4000-8000-0000000000f1',
    demo_id: DEMO,
    workspace_id: steps[0].workspace_id,
    title: 'Accédez à la démo',
    description: '',
    fields: [
      { key: 'email', label: 'Email professionnel', type: 'email', required: true },
      { key: 'nom', label: 'Nom', type: 'text', required: false },
      { key: 'societe', label: 'Société', type: 'text', required: false },
    ],
    consent_text: '',
    created_at: new Date().toISOString(),
  };
  state.tables.forms.push({ ...FORM });
  steps[1].gate_form_id = FORM.id;
  for (const n of [1, 2])
    state.tables.leads.push({
      id: `lead-c-${n}`,
      workspace_id: steps[0].workspace_id,
      demo_id: DEMO,
      email: `prospect${n}@acme.example`,
      fields: {},
      consent: true,
      created_at: new Date().toISOString(),
    });
  // Variables : {{company}} sert ici, dans « Onboarding » et dans une démo que la personne ne voit pas ; « Produit » nulle part
  const ws0 = steps[0].workspace_id;
  steps[2].title = 'Merci, {{company}}';
  const onb = state.tables.demos.find((d) => d.id === '0b5c1f0e-0000-4000-8000-000000000002');
  state.tables.steps.push({
    ...steps[0],
    id: 's-onb-var',
    demo_id: onb.id,
    title: 'Bienvenue chez {{company}}',
    cta: null,
  });
  state.tables.demos.push({
    ...state.tables.demos.find((d) => d.id === DEMO),
    id: '0b5c1f0e-0000-4000-8000-0000000000c9',
    title: 'Démo RH confidentielle',
    invisible: true,
  });
  state.tables.steps.push({
    ...steps[0],
    id: 's-rh-var',
    demo_id: '0b5c1f0e-0000-4000-8000-0000000000c9',
    title: 'Chez {{company}}',
    cta: null,
  });
  state.tables.variables.push({
    id: 'var-produit',
    workspace_id: ws0,
    key: 'product',
    label: 'Produit',
    default_value: 'notre outil',
  });
  const vr = (k) => state.tables.variables.find((v) => v.key === k);
  const leadsN = () => state.tables.leads.filter((l) => l.demo_id === DEMO).length;
  const formRow = () => state.tables.forms.find((f) => f.id === FORM.id);
  const ids = () => (s2().options?.images || []).map((l) => l.id).join(',');
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const lastRow = async () =>
    plain((await panel.locator('.ai-ag-act').last().innerText()).replace(/\s+/g, ' '));
  const TITLE = /^Supprimer le bouton d’action de l’étape 1\s?\?$/;

  // ===== delete_cta : Échap n'enlève rien =====
  await field.fill('Supprime le bouton d’action de l’étape 1');
  await field.press('Enter');
  const dlg = page.getByRole('dialog', { name: TITLE });
  await dlg.waitFor();
  await sleep(200);
  const body = plain(await dlg.innerText());
  const focus = await page.evaluate(() => document.activeElement?.textContent?.trim());
  ok(
    body.includes(
      'Le bouton « Essayer gratuitement », qui mène vers acme.example, sera retiré de cette étape.',
    ) &&
      body.includes('Vous pourrez le rétablir avec « Annuler » tant que cette conversation est ouverte.') &&
      !body.includes('essai?source') &&
      (await dlg.getByRole('button', { name: 'Supprimer le bouton', exact: true }).count()) === 1 &&
      focus === 'Annuler' &&
      JSON.stringify(s1().cta) === JSON.stringify(CTA),
    `fenêtre : libellé et domaine seul, focus sur « Annuler », rien avant le clic (${body.slice(0, 160)})`,
  );
  const axe = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(axe.violations.length === 0, `axe, fenêtre (${axe.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-bouton-action${sfx}.png` });
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'detached' });
  await sleep(500);
  ok(
    /Annulée par vous Étape 1 · Supprimer le bouton d’action/.test(await lastRow()) &&
      JSON.stringify(s1().cta) === JSON.stringify(CTA),
    `Échap : « Annulée par vous », bouton gardé (${(await lastRow()).slice(0, 90)})`,
  );

  // ===== delete_cta : clic, puis « Tout annuler » =====
  await field.fill('Supprime le bouton d’action de l’étape 1, cette fois');
  await field.press('Enter');
  const dlg2 = page.getByRole('dialog', { name: TITLE });
  await dlg2.waitFor();
  const calls = state.agentCalls.length;
  await dlg2.getByRole('button', { name: 'Supprimer le bouton', exact: true }).click();
  await dlg2.waitFor({ state: 'detached' });
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /Faite/.test(rows[rows.length - 1]?.textContent || '');
  });
  await sleep(400);
  const next = state.agentCalls[calls];
  ok(
    s1().cta === null &&
      /Faite Étape 1 · Bouton d’action supprimé/.test(await lastRow()) &&
      plain(next?.confirms?.[0]?.label) === 'Supprimer le bouton',
    `clic : bouton retiré, ligne « Bouton d’action supprimé », clic rendu au serveur (${(await lastRow()).slice(0, 90)})`,
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(
    JSON.stringify(s1().cta) === JSON.stringify(CTA),
    `Tout annuler : bouton remis (${JSON.stringify(s1().cta)})`,
  );

  // ===== delete_image_layer : fenêtre, clic, puis « Tout annuler » (même rang de calque) =====
  await field.fill('Supprime l’image de l’étape 2');
  await field.press('Enter');
  const dlg3 = page.getByRole('dialog', {
    name: /^Supprimer l’image « capture-ecran-tableau.*….*final\.png » de l’étape 2\s?\?$/,
  });
  await dlg3.waitFor();
  await sleep(200);
  const body3 = plain(await dlg3.innerText());
  const focus3 = await page.evaluate(() => document.activeElement?.textContent?.trim());
  ok(
    body3.includes('Elle est retirée de cette étape seulement : la capture ne change pas.') &&
      body3.includes('Vous pourrez la rétablir avec « Annuler » tant que cette conversation est ouverte.') &&
      !body3.includes(LONG) &&
      focus3 === 'Annuler' &&
      ids() === 'L1,L2',
    `fenêtre image : nom coupé, focus sur « Annuler », rien avant le clic (${body3.slice(0, 160)})`,
  );
  const axe3 = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(axe3.violations.length === 0, `axe, fenêtre image (${axe3.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-image${sfx}.png` });
  await dlg3.getByRole('button', { name: 'Supprimer l’image', exact: true }).click();
  await dlg3.waitFor({ state: 'detached' });
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /Faite/.test(rows[rows.length - 1]?.textContent || '');
  });
  await sleep(400);
  ok(
    ids() === 'L2' && /Faite Étape 2 · Image supprimée/.test(await lastRow()),
    `clic : image retirée, l’autre gardée, ligne « Image supprimée » (${ids()} / ${(await lastRow()).slice(0, 90)})`,
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(
    JSON.stringify(s2().options?.images) === JSON.stringify(LAYERS),
    `Tout annuler : image remise au même rang, même place (${ids()})`,
  );

  // ===== delete_form : fenêtre, clic, puis « Tout annuler » (formulaire et branchement remis) =====
  await field.fill('Supprime le formulaire');
  await field.press('Enter');
  const dlg4 = page.getByRole('dialog', { name: /^Supprimer le formulaire « Accédez à la démo »\s?\?$/ });
  await dlg4.waitFor();
  await dlg4.getByText(/leads? déjà reçus? reste/).waitFor();
  const body4 = plain(await dlg4.innerText());
  const focus4 = await page.evaluate(() => document.activeElement?.textContent?.trim());
  ok(
    body4.includes(
      'Ses 3 champs seront supprimés. Les visiteurs ne seront plus invités à laisser leurs coordonnées.',
    ) &&
      body4.includes('Les 2 leads déjà reçus restent dans Leads.') &&
      body4.includes('Vous pourrez le rétablir avec « Annuler » tant que cette conversation est ouverte.') &&
      focus4 === 'Annuler' &&
      !!formRow(),
    `fenêtre formulaire : champs, leads, focus sur « Annuler », rien avant le clic (${body4.slice(0, 200)})`,
  );
  const axe4 = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axe4.violations.length === 0,
    `axe, fenêtre formulaire (${axe4.violations.map((v) => v.id).join(', ')})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-formulaire${sfx}.png` });
  await dlg4.getByRole('button', { name: 'Supprimer le formulaire', exact: true }).click();
  await dlg4.waitFor({ state: 'detached' });
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /Faite/.test(rows[rows.length - 1]?.textContent || '');
  });
  await sleep(600);
  ok(
    !formRow() &&
      s2().gate_form_id === null &&
      leadsN() === 2 &&
      /Faite Formulaire supprimé/.test(await lastRow()),
    `clic : formulaire supprimé, étape 2 débranchée, leads gardés (${leadsN()}), ligne (${(await lastRow()).slice(0, 90)})`,
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(1000);
  ok(
    !!formRow() && formRow().title === FORM.title && s2().gate_form_id === FORM.id,
    `Tout annuler : formulaire et branchement remis (${s2().gate_form_id})`,
  );

  // ===== set_variable utilisée ailleurs : fenêtre « dans tout l’espace », clic, puis « Tout annuler » =====
  await field.fill('Renomme l’entreprise en Structure');
  await field.press('Enter');
  const dlg5 = page.getByRole('dialog', {
    name: /^Modifier la variable « Entreprise » dans tout l’espace\s?\?$/,
  });
  await dlg5.waitFor();
  await sleep(200);
  const body5 = plain(await dlg5.innerText());
  const focus5 = await page.evaluate(() => document.activeElement?.textContent?.trim());
  ok(
    body5.includes(
      'Elle est aussi utilisée dans 1 autre démo : Onboarding, et dans 1 démo que vous ne voyez pas. Le changement s’applique à toutes.',
    ) &&
      body5.includes('Libellé : Entreprise → Structure') &&
      !body5.includes('Valeur par défaut') &&
      !body5.includes('confidentielle') &&
      body5.includes(
        'Vous pourrez revenir en arrière avec « Annuler » tant que cette conversation est ouverte.',
      ) &&
      (await dlg5.getByRole('button', { name: 'Modifier la variable', exact: true }).count()) === 1 &&
      focus5 === 'Annuler' &&
      vr('company').label === 'Entreprise',
    `fenêtre variable : autre démo, démo non visible sans titre, ligne avant → après, rien avant le clic (${body5.slice(0, 220)})`,
  );
  const axe5 = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(axe5.violations.length === 0, `axe, fenêtre variable (${axe5.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-variable${sfx}.png` });
  await dlg5.getByRole('button', { name: 'Modifier la variable', exact: true }).click();
  await dlg5.waitFor({ state: 'detached' });
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /Faite/.test(rows[rows.length - 1]?.textContent || '');
  });
  await sleep(500);
  ok(
    vr('company').label === 'Structure' && /Faite .*Variable modifiée/.test(await lastRow()),
    `clic : variable renommée dans l’espace (${vr('company').label} / ${(await lastRow()).slice(0, 90)})`,
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(vr('company').label === 'Entreprise', `Tout annuler : libellé remis (${vr('company').label})`);

  // ===== delete_variable : inutilisée → fenêtre réduite ; utilisée → refus =====
  await field.fill('Supprime la variable produit');
  await field.press('Enter');
  const dlg6 = page.getByRole('dialog', { name: /^Supprimer la variable « Produit »\s?\?$/ });
  await dlg6.waitFor();
  const body6 = plain(await dlg6.innerText());
  ok(
    body6.includes('Elle n’est utilisée nulle part.') &&
      body6.includes('Vous pourrez la rétablir avec « Annuler » tant que cette conversation est ouverte.') &&
      !!vr('product'),
    `fenêtre réduite : variable utilisée nulle part (${body6.slice(0, 160)})`,
  );
  const axe6 = await new AxeBuilder({ page }).include('dialog[open]').analyze();
  ok(
    axe6.violations.length === 0,
    `axe, fenêtre suppression de variable (${axe6.violations.map((v) => v.id).join(', ')})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-c-variable-supprimee${sfx}.png` });
  await dlg6.getByRole('button', { name: 'Supprimer la variable', exact: true }).click();
  await dlg6.waitFor({ state: 'detached' });
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /Faite/.test(rows[rows.length - 1]?.textContent || '');
  });
  await sleep(500);
  ok(
    !vr('product') && /Variable supprimée/.test(await lastRow()),
    `clic : variable supprimée (${(await lastRow()).slice(0, 90)})`,
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(vr('product')?.label === 'Produit', `Tout annuler : variable remise (${JSON.stringify(vr('product'))})`);
  await field.fill('Supprime la variable entreprise');
  await field.press('Enter');
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('.ai-ag-act');
    return /pour l’instant/.test(rows[rows.length - 1]?.textContent || '');
  });
  ok(
    !!vr('company') &&
      (await page.getByRole('dialog').count()) === 0 &&
      /Échouée Supprimer la variable/.test(await lastRow()) &&
      !/Variable supprimée/.test(await lastRow()),
    `variable utilisée : refus, aucune fenêtre, ligne à l’infinitif (règle C3) (${(await lastRow()).slice(0, 120)})`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

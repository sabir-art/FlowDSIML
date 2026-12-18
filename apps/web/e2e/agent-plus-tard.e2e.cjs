/**
 * AGENT-01 · derniers outils « plus tard » (docs/ux/specs/agent-01-outils-plus-tard.md), sur le faux fournisseur :
 *  - add_image_layer : aperçu « Image ajoutée : … » et texte alternatif, rien avant « Appliquer », puis image posée
 *    (fichier copié dans les captures, texte alternatif gardé) ; « Ajouter une image » → « Image ajoutée » ;
 *  - set_image_layer : position en zones, taille ; seul « masquée » : « Masquer l’image » → « Image masquée » ;
 *  - refus en mots : étape sans capture, image introuvable ; « Annuler » retire l’image ;
 *  - set_next_rules : règle en mots (variable en puce, jamais {{…}}), « Sinon », appliquée ; étape devenue injoignable :
 *    encart attention ; liste vide : « Retirer les règles » → « Règles retirées » ; refus « Est inférieur à » ;
 *  - champs du formulaire : « Nouveau champ : Téléphone (téléphone, facultatif) », ligne sans étape ; libellé et
 *    obligatoire, « Champ « Téléphone » modifié » ; « Annuler » ; refus « l’e-mail reste obligatoire » ;
 *  - clair et sombre (THEME=dark).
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
const plain = (x) =>
  String(x ?? '')
    .replace(/(Avant|Après)\s:\s/g, '')
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const usage = { input: 10, output: 5 };
const toolTurn = (body, u) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r7', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
let turn = 0;
let layerId = '';
function script(body) {
  const last = body.messages[body.messages.length - 1];
  // Faux fournisseur honnête (recette UX 5c15a75b) : après une erreur ou un refus, jamais « C’est fait »
  const result = last.content.find((b) => b.type === 'tool_result');
  if (result) {
    const declined = /"confirmed":\s*false/.test(String(result.content));
    return endTurn(result.is_error || declined ? 'Rien n’a été fait.' : 'C’est fait.');
  }
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  const call = (name, input) => toolTurn(body, { id: `tu_${name}${++turn}`, name, input });
  if (/logo à l’étape 1/i.test(text))
    return call('add_image_layer', { step: 1, media: 'm1', alt: 'Logo Acme' });
  if (/étape 3/i.test(text)) return call('add_image_layer', { step: 3, media: 'm1' });
  if (/introuvable/i.test(text)) return call('add_image_layer', { step: 1, media: 'm9' });
  if (/en haut à gauche/i.test(text)) return call('set_image_layer', { layer: layerId, x: 20, y: 20, w: 40 });
  if (/masque/i.test(text)) return call('set_image_layer', { layer: layerId, hidden: true });
  if (/règle entreprise/i.test(text))
    return call('set_next_rules', {
      step: 1,
      rules: [{ source: 'var', key: 'company', op: 'is', value: 'Acme', goto: 3 }],
    });
  if (/retour au début/i.test(text))
    return call('set_next_rules', {
      step: 2,
      rules: [{ source: 'score', op: 'lt', value: '50', goto: 1 }],
    });
  if (/retire les règles/i.test(text)) return call('set_next_rules', { step: 1, rules: [] });
  if (/inférieur/i.test(text))
    return call('set_next_rules', {
      step: 1,
      rules: [{ source: 'var', key: 'company', op: 'lt', value: '3', goto: 3 }],
    });
  if (/champ téléphone/i.test(text)) return call('add_form_field', { label: 'Téléphone', type: 'tel' });
  if (/renomme le téléphone/i.test(text))
    return call('set_form_field', { field: 'telephone', label: 'Numéro de téléphone', required: true });
  if (/e-mail facultatif/i.test(text)) return call('set_form_field', { field: 'email', required: false });
  return endTurn('Je ne sais pas.');
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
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
  const s1 = () =>
    state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position)[0];
  const demoSteps = () =>
    state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position);
  // L'étape 2 renvoie déjà au début quand aucune règle ne s'applique (« Sinon » réglé dans l'éditeur)
  demoSteps()[1].options = {
    ...(demoSteps()[1].options || {}),
    rulesElse: { type: 'goto', stepId: demoSteps()[0].id },
  };
  const EMAIL = { key: 'email', label: 'E-mail professionnel', type: 'email', required: true };
  state.tables.forms.push({
    id: '0b5c1f0e-0000-4000-8000-0000000000f7',
    demo_id: DEMO,
    workspace_id: state.tables.workspaces[0].id,
    title: 'Accédez à la démo',
    description: '',
    fields: [EMAIL],
    consent_text: '',
    created_at: new Date().toISOString(),
  });
  const formFields = () => state.tables.forms.find((f) => f.demo_id === DEMO).fields;
  const condRules = (i) => ((demoSteps()[i].options || {}).rules || []).filter((r) => r.when && r.when.cond);
  const images = () => (s1().options && s1().options.images) || [];
  const wsId = state.tables.workspaces[0].id;
  state.tables.media_files = [
    {
      id: 'm1',
      workspace_id: wsId,
      kind: 'image',
      name: 'logo-acme.png',
      path: `${wsId}/m1`,
      mime: 'image/png',
      size_bytes: 1000,
      width: 800,
      height: 800,
      created_at: '2026-12-03T10:00:00Z',
    },
  ];
  state.storage[`media/${wsId}/m1`] = {
    data: require('fs').readFileSync(require('path').join(__dirname, 'fixture-carre.png')),
    type: 'image/png',
  };
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const lastCard = () => panel.locator('.ai-ag-act').last();
  const rowText = async () => plain(await lastCard().locator('.ai-ag-act__row').first().innerText());
  const ask = async (text) => {
    await field.fill(text);
    await field.press('Enter');
    await lastCard().locator('.ai-ag-act__row').first().waitFor();
    await sleep(300);
  };
  const applyLast = async () => {
    await lastCard().getByRole('button', { name: 'Appliquer', exact: true }).click();
    await page.waitForFunction(() => {
      const cards = document.querySelectorAll('.ai-ag-act');
      return /Faite|Échouée/.test(cards[cards.length - 1]?.textContent || '');
    });
    await sleep(500);
  };

  // ===== add_image_layer : aperçu, rien avant « Appliquer », puis image posée =====
  await ask('Ajoute le logo à l’étape 1');
  await lastCard().getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  await lastCard().getByRole('button', { name: 'Détails' }).click();
  await sleep(300);
  const addText = plain(await lastCard().innerText());
  ok(
    /En attente Étape 1 · Ajouter une image/.test(addText) &&
      addText.includes('Image ajoutée : logo-acme.png') &&
      addText.includes('Texte alternatif : « Logo Acme »') &&
      images().length === 0,
    `aperçu : image et texte alternatif, rien avant « Appliquer » (${addText.slice(0, 200)})`,
  );
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, carte (${axe.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-image-ajoutee${sfx}.png` });
  await applyLast();
  const added = images()[0] || {};
  layerId = added.id || '';
  ok(
    images().length === 1 &&
      added.alt === 'Logo Acme' &&
      !added.decorative &&
      /^ws-1\/.+\/img-.+\.png$/.test(added.path || '') &&
      Math.abs(added.w - 0.3) < 0.01 &&
      Math.abs(added.x + added.w / 2 - 0.5) < 0.01 &&
      /Faite Étape 1 · Image ajoutée/.test(await rowText()),
    `image posée au centre, à 30 %, fichier copié dans les captures (${JSON.stringify(added)})`,
  );

  // ===== set_image_layer : position en zones et taille =====
  await ask('Mets l’image en haut à gauche, à 40 % de la largeur');
  await lastCard().getByRole('button', { name: 'Détails' }).click();
  await sleep(300);
  const setText = plain(await lastCard().innerText());
  ok(
    /En attente Étape 1 · Modifier l’image/.test(setText) &&
      setText.includes('Position : au centre → en haut à gauche') &&
      setText.includes('Taille : 30 % → 40 % de la largeur'),
    `aperçu : position en zones, taille (${setText.slice(0, 220)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-image-modifiee${sfx}.png` });
  await applyLast();
  const moved = images()[0] || {};
  ok(
    Math.abs(moved.w - 0.4) < 0.001 &&
      Math.abs(moved.x + moved.w / 2 - 0.2) < 0.001 &&
      // Image carrée, plus haute que 40 % : gardée dans la capture, en haut
      moved.y === 0 &&
      /Faite Étape 1 · Image modifiée/.test(await rowText()),
    `image déplacée et agrandie (${JSON.stringify(moved)})`,
  );

  // ===== seul « masquée » : libellé propre =====
  await ask('Masque cette image');
  const hideTodo = await rowText();
  await applyLast();
  ok(
    /Masquer l’image/.test(hideTodo) &&
      images()[0].hidden === true &&
      /Faite Étape 1 · Image masquée/.test(await rowText()),
    `« Masquer l’image » → « Image masquée » (${hideTodo} / ${await rowText()})`,
  );
  await lastCard().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(images()[0] && !images()[0].hidden, 'Annuler : image de nouveau affichée');

  // ===== refus en mots =====
  await ask('Ajoute une image à l’étape 3');
  await page.waitForFunction(
    () => /Échouée/.test(document.querySelector('.ai-ag-act:last-of-type')?.textContent || '') || true,
  );
  await sleep(600);
  const noCap = plain(await lastCard().innerText());
  ok(
    noCap.includes('Cette étape n’a pas de capture où poser une image.') && /Ajouter une image/.test(noCap),
    `étape sans capture : refus en mots, à l’infinitif (${noCap.slice(0, 160)})`,
  );
  await ask('Ajoute l’image introuvable à l’étape 1');
  await sleep(600);
  const noMedia = plain(await lastCard().innerText());
  ok(
    noMedia.includes('Je ne trouve pas cette image dans la médiathèque.'),
    `image introuvable : refus en mots (${noMedia.slice(0, 160)})`,
  );

  // ===== « Annuler » de la modification puis de l’ajout (dans l’ordre inverse) : l’image part =====
  await panel.locator('.ai-ag-act').nth(1).getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  await panel.locator('.ai-ag-act').first().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(images().length === 0, `Annuler l’ajout : l’image est retirée (${images().length})`);

  // ===== Étape devenue injoignable : encart attention, sans fenêtre =====
  await ask('Fais un retour au début depuis l’étape 2');
  const warn = plain(await lastCard().locator('.ai-ag-act__warn').innerText());
  ok(
    warn === 'L’étape 3 ne sera plus jamais montrée.' && (await page.getByRole('dialog').count()) === 0,
    `encart : étape injoignable nommée, aucune fenêtre (« ${warn} »)`,
  );
  const axe2 = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe2.violations.length === 0, `axe, carte avec encart (${axe2.violations.map((v) => v.id).join(', ')})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-suite-injoignable${sfx}.png` });
  await lastCard().getByRole('button', { name: 'Ignorer' }).click();
  await sleep(400);
  ok(condRules(1).length === 0, 'ignorée : la règle de l’étape 2 n’est pas posée');

  // ===== set_next_rules : règle en mots, « Sinon », appliquée =====
  await ask('Ajoute une règle entreprise sur l’étape 1');
  await lastCard().getByRole('button', { name: 'Détails' }).click();
  await sleep(300);
  const ruleText = plain(await lastCard().innerText());
  const t3 = demoSteps()[2].title;
  ok(
    /En attente Étape 1 · Modifier la suite/.test(ruleText) &&
      ruleText.includes(`Si Entreprise est « Acme » → Étape 3 · ${plain(t3)}`) &&
      ruleText.includes('Sinon → étape suivante') &&
      !ruleText.includes('{{') &&
      (await lastCard().locator('.var-chip, [data-var]').count()) >= 1 &&
      condRules(0).length === 0,
    `aperçu : règle en mots, variable en puce, « Sinon », rien avant « Appliquer » (${ruleText.slice(0, 220)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-suite${sfx}.png` });
  await applyLast();
  ok(
    condRules(0).length === 1 &&
      condRules(0)[0].when.cond.key === 'company' &&
      condRules(0)[0].goto.stepId === demoSteps()[2].id &&
      /Faite Étape 1 · Suite modifiée/.test(await rowText()),
    `règle appliquée (${JSON.stringify(condRules(0))})`,
  );

  // ===== Liste vide : « Retirer les règles » → « Règles retirées » ; refus en mots =====
  await ask('Retire les règles de l’étape 1');
  const clearTodo = await rowText();
  await applyLast();
  ok(
    /Retirer les règles/.test(clearTodo) &&
      condRules(0).length === 0 &&
      /Faite Étape 1 · Règles retirées/.test(await rowText()),
    `« Retirer les règles » → « Règles retirées » (${clearTodo} / ${await rowText()})`,
  );
  await ask('Une règle inférieur à 3');
  await sleep(500);
  const opText = plain(await lastCard().innerText());
  await page.waitForFunction(() =>
    /Rien n’a été fait|C’est fait/.test(
      document.querySelector('[data-tool-panel="assistant"]')?.textContent?.split('Est inférieur').pop() ||
        '',
    ),
  );
  const after =
    plain(await panel.innerText())
      .split('Est inférieur')
      .pop() || '';
  ok(
    after.includes('Rien n’a été fait.') && !after.includes('C’est fait'),
    `après une ligne échouée, la réponse ne dit pas « C’est fait » (${after.slice(0, 120)})`,
  );
  ok(
    opText.includes('« Est inférieur à » ne s’applique qu’au score du quiz.') &&
      /Échouée Étape|Échouée Modifier la suite/.test(opText),
    `refus « Est inférieur à » hors score (${opText.slice(0, 160)})`,
  );

  // ===== Champs du formulaire : ajout, modification, « Annuler », refus =====
  await ask('Ajoute un champ téléphone au formulaire');
  await lastCard().getByRole('button', { name: 'Détails' }).click();
  await sleep(300);
  const addField = plain(await lastCard().innerText());
  ok(
    /En attente Ajouter un champ au formulaire/.test(addField) &&
      !/Étape \d · Ajouter un champ/.test(addField) &&
      addField.includes('Nouveau champ : Téléphone (téléphone, facultatif)') &&
      formFields().length === 1,
    `aperçu : nouveau champ, ligne sans étape, rien avant « Appliquer » (${addField.slice(0, 200)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-champ-ajoute${sfx}.png` });
  await applyLast();
  ok(
    JSON.stringify(formFields()) ===
      JSON.stringify([EMAIL, { key: 'telephone', label: 'Téléphone', type: 'tel', required: false }]) &&
      /Faite Champ ajouté au formulaire/.test(await rowText()),
    `champ ajouté en dernier (${JSON.stringify(formFields())})`,
  );
  await ask('Renomme le téléphone et rends-le obligatoire');
  await lastCard().getByRole('button', { name: 'Détails' }).click();
  await sleep(300);
  const setField = plain(await lastCard().innerText());
  ok(
    /En attente Modifier le champ « Téléphone »/.test(setField) &&
      setField.includes('Libellé : Téléphone → Numéro de téléphone') &&
      setField.includes('Obligatoire : non → oui'),
    `aperçu : libellé et obligatoire (${setField.slice(0, 220)})`,
  );
  await applyLast();
  ok(
    formFields()[1].label === 'Numéro de téléphone' &&
      formFields()[1].required === true &&
      /Faite Champ « Téléphone » modifié/.test(await rowText()),
    `champ modifié (${JSON.stringify(formFields()[1])} / ${await rowText()})`,
  );
  await lastCard().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(
    formFields()[1].label === 'Téléphone' && formFields()[1].required === false,
    `Annuler : champ remis (${JSON.stringify(formFields()[1])})`,
  );
  await ask('Rends l’e-mail facultatif');
  await sleep(500);
  const emailRefusal = plain(await lastCard().innerText());
  ok(
    emailRefusal.includes('Le champ e-mail sert à recevoir les leads : il reste obligatoire.') &&
      emailRefusal.includes('Échouée Modifier le champ « E-mail professionnel »') &&
      !emailRefusal.includes('{{') &&
      formFields()[0].required === true,
    `refus : l’e-mail reste obligatoire (${emailRefusal.slice(0, 160)})`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

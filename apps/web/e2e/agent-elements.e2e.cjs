/**
 * AGENT-01 (b) · bulle sur n'importe quel élément visible d'une capture image (docs/ux/specs/agent-01-elements.md) :
 *  - §1 élément relevé autre que l'élément cliqué : « Sur : bouton « Exporter » », « En haut à droite de l’écran »,
 *    alt de la vignette, bulle posée sur la boîte de l'élément ;
 *  - §2 deux homonymes : « Il y a 2 boutons « Modifier »… Lequel ? », 2 choix rapides avec leur position, focus sur
 *    le premier, le choix ouvre la carte du bon élément ; 4 homonymes : « Précisez… », sans choix ;
 *  - §3 introuvable : « Je ne trouve pas … Les éléments que je vois : … », jamais l'élément flouté ;
 *  - §4 ancienne capture : la phrase fixe, sans carte.
 * Faux Supabase et fausse tâche agent (SSE scripté), données fictives. Usage : [THEME=dark] [SHOTS_DIR=…] node …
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
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const usage = { input: 10, output: 5 };
const RUN = 'jeton-fictif-e2e';
const start = (body) =>
  body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r9', mode: body.mode, level: 'balanced' }]];
const toolTurn = (body, u) => [
  ...start(body),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: RUN }],
];
const ask = (body, targets) => [
  ...start(body),
  ['question', { text: '', step: 1, targets }],
  [
    'done',
    {
      stopReason: 'tool_use',
      usage,
      content: [
        { type: 'tool_use', id: 'tu_q', name: 'ask_user', input: { question: '', step: 1, targets } },
      ],
      run: RUN,
    },
  ],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
const hotspot = (body, id, target) =>
  toolTurn(body, { id, name: 'add_hotspot', input: { step: 1, target, body: 'Cliquez ici.' } });

/** Ce que l'app a rendu au modèle pour la question « Lequel ? » (réponse et identifiant de l'élément). */
let answered = null;
function script(body) {
  const last = body.messages[body.messages.length - 1];
  const result = last.content.find((b) => b.type === 'tool_result');
  if (result) {
    let r = null;
    try {
      r = JSON.parse(result.content);
    } catch {
      r = null;
    }
    if (r && r.target) {
      answered = r;
      return hotspot(body, 'tu_m', r.target);
    }
    return endTurn('C’est noté.');
  }
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/étape 2/i.test(text))
    return toolTurn(body, {
      id: 'tu_o',
      name: 'decline',
      input: { kind: 'old_capture', step: 2, query: 'Exporter' },
    });
  if (/exporter/i.test(text)) return hotspot(body, 'tu_e', 't1');
  if (/modifier/i.test(text)) return ask(body, ['t2', 't3']);
  if (/supprimer/i.test(text)) return ask(body, ['t4', 't5', 't6', 't7']);
  if (/jean/i.test(text))
    return toolTurn(body, {
      id: 'tu_n',
      name: 'decline',
      input: { kind: 'not_found', step: 1, query: 'Jean Martin' },
    });
  return endTurn('Je ne sais pas.');
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('fd.agent', '1'));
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
  const [s1, s2] = state.tables.steps
    .filter((s) => s.demo_id === DEMO)
    .sort((x, y) => x.position - y.position);
  const h1 = state.tables.hotspots.find((h) => h.step_id === s1.id);
  const VW = 1280;
  const VH = 800;
  const clicked = {
    tag: 'BUTTON',
    label: '+ Nouvelle opportunité',
    element: { left: h1.x * VW, top: h1.y * VH, width: h1.w * VW, height: h1.h * VH },
    viewport: { width: VW, height: VH },
  };
  const T = (id, x, y, label, role = 'button') => ({ id, rect: { x, y, w: 0.1, h: 0.04 }, label, role });
  // Éléments relevés à la capture (fictifs) ; « Jean Martin » est sous un flou ajouté dans l'éditeur
  s1.element_meta = {
    ...clicked,
    targets: [
      T('t1', 0.82, 0.04, 'Exporter'),
      T('t2', 0.7, 0.4, 'Modifier'),
      T('t3', 0.1, 0.7, 'Modifier'),
      ...[0.1, 0.3, 0.5, 0.7].map((x, i) => T(`t${i + 4}`, x, 0.86, 'Supprimer')),
      T('t8', 0.05, 0.3, 'Jean Martin', 'link'),
    ],
  };
  s1.blurs = [{ x: 0, y: 0.28, w: 0.2, h: 0.08 }];
  // Étape 2 : ancienne capture, l'élément cliqué seulement
  s2.element_meta = clicked;
  const bubbles = () => state.tables.hotspots.filter((h) => h.step_id === s1.id);
  const before = bubbles().length;
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const send = async (text) => {
    await field.fill(text);
    await field.press('Enter');
  };
  const axe = async (label) => {
    const r = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
    ok(r.violations.length === 0, `axe, ${label} (${r.violations.map((v) => v.id).join(', ')})`);
  };

  // ===== 1. Élément relevé, autre que l'élément cliqué : carte, position, vignette, bulle posée =====
  await send('Ajoute une bulle sur Exporter');
  let card = panel.locator('.ai-ag-act').last();
  await card.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  await card.getByRole('button', { name: 'Détails' }).click();
  await sleep(200);
  let details = (await card.locator('.ai-ag-act__detail').allInnerTexts()).map(plain);
  ok(
    JSON.stringify(details) ===
      JSON.stringify(['Sur : bouton « Exporter »', 'En haut à droite de l’écran', 'Texte : Cliquez ici.']),
    `carte : « Sur : bouton « Exporter » » et la position en mots (${JSON.stringify(details)})`,
  );
  ok(
    plain(await card.locator('.ai-spot img').getAttribute('alt')) ===
      'Étape 1, bulle posée sur le bouton « Exporter », en haut à droite de l’écran',
    'vignette : l’alt nomme l’étape, l’élément et sa position',
  );
  const img = await card.locator('.ai-spot img').boundingBox();
  const el = await card.locator('.ai-spot__el').boundingBox();
  ok(
    Math.abs(el.x - (img.x + 0.82 * img.width)) <= 2 &&
      Math.abs(el.y - (img.y + 0.04 * img.height)) <= 2 &&
      Math.abs(el.width - 0.1 * img.width) <= 2,
    `vignette : l’élément entouré à ±2 px (${Math.round(el.x - img.x)}, ${Math.round(el.y - img.y)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-elements-carte${sfx}.png` });
  await card.getByRole('button', { name: 'Appliquer', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(400);
  const added = bubbles().find((h) => h.body === 'Cliquez ici.');
  ok(
    bubbles().length === before + 1 &&
      !!added &&
      Math.abs(added.x - 0.82) < 0.001 &&
      Math.abs(added.y - 0.04) < 0.001,
    `bulle posée sur « Exporter » (${added && JSON.stringify([added.x, added.y])})`,
  );
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(bubbles().length === before, 'Tout annuler : la bulle est retirée');

  // ===== 2. Deux boutons « Modifier » : question, 2 choix rapides, focus sur le premier =====
  await send('Mets une bulle sur Modifier');
  const choices = panel.locator('.ai-ag-choices').last();
  await choices.waitFor();
  const question = plain(
    await panel.locator('.ai-as-msg.is-assistant').last().locator('.ai-as-text').innerText(),
  );
  const labels = (await choices.getByRole('button').allInnerTexts()).map(plain);
  ok(
    question === 'Il y a 2 boutons « Modifier » sur cette capture. Lequel ?',
    `question construite par l’app (« ${question} »)`,
  );
  ok(
    JSON.stringify(labels) ===
      JSON.stringify(['Modifier · au milieu à droite', 'Modifier · en bas à gauche']),
    `2 choix rapides avec leur position (${JSON.stringify(labels)})`,
  );
  const focused = plain(
    await page.evaluate(() => document.activeElement && document.activeElement.textContent),
  );
  ok(focused === 'Modifier · au milieu à droite', `focus sur le premier choix (« ${focused} »)`);
  ok(
    (await panel.locator('.ai-ag-act').count()) === 1,
    'question sans carte d’action (seule la carte de « Exporter » est au journal)',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-elements-lequel${sfx}.png` });
  await axe('question « Lequel ? »');
  await page.keyboard.press('Enter');
  card = panel.locator('.ai-ag-act').last();
  await card.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  await card.getByRole('button', { name: 'Détails' }).click();
  await sleep(200);
  details = (await card.locator('.ai-ag-act__detail').allInnerTexts()).map(plain);
  ok(
    answered && answered.target === 't2' && answered.answer === 'Modifier · au milieu à droite',
    `le choix rend au modèle l’identifiant de l’élément (${JSON.stringify(answered)})`,
  );
  ok(
    details[0] === 'Sur : bouton « Modifier »' && details[1] === 'Au milieu à droite de l’écran',
    `le choix ouvre la carte du bon élément (${JSON.stringify(details)})`,
  );
  await card.getByRole('button', { name: 'Ignorer', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(300);

  // ===== 3. Introuvable : la liste des éléments vus, jamais l'élément flouté =====
  await send('Une bulle sur Jean');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 3);
  await sleep(300);
  const notFound = plain(await panel.locator('.ai-ag-nt b').last().innerText());
  ok(
    notFound ===
      'Je ne trouve pas « Jean Martin » sur cette capture. Les éléments que je vois : + Nouvelle opportunité, Exporter, Modifier, Supprimer.',
    `introuvable : phrase fixe et éléments vus, sans l’élément flouté (« ${notFound} »)`,
  );
  ok(bubbles().length === before, 'introuvable : rien de posé');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-elements-introuvable${sfx}.png` });
  await axe('note « introuvable »');

  // ===== 4. Ancienne capture : la phrase fixe =====
  await send('Une bulle sur Exporter à l’étape 2');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 4);
  await sleep(300);
  const old = plain(await panel.locator('.ai-ag-nt b').last().innerText());
  ok(
    old ===
      'Cette capture a été faite avant que TutoClick relève les éléments de la page : je ne peux viser que l’élément cliqué. Recapturez l’étape pour viser un autre élément, ou placez la bulle vous-même.',
    `ancienne capture : phrase fixe, sans carte (« ${old.slice(0, 60)}… »)`,
  );

  // ===== 5. Quatre homonymes : « Précisez où il se trouve sur l’écran. », sans choix rapides =====
  const groups = await panel.locator('.ai-ag-choices').count();
  const msgs = await panel.locator('.ai-as-msg.is-assistant').count();
  await send('Une bulle sur Supprimer');
  await page.waitForFunction(
    (n) => document.querySelectorAll('[data-tool-panel="assistant"] .ai-as-msg.is-assistant').length > n,
    msgs,
  );
  await sleep(300);
  const many = plain(await panel.locator('.ai-as-msg.is-assistant').last().innerText());
  ok(
    many ===
      'Il y a 4 boutons « Supprimer » sur cette capture. Lequel ? Précisez où il se trouve sur l’écran.' &&
      (await panel.locator('.ai-ag-choices').count()) === groups,
    `4 homonymes : « Précisez… », sans choix rapides (« ${many} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-elements-precisez${sfx}.png` });

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

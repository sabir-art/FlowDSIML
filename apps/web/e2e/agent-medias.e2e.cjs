/**
 * AGENT-01 A3c (docs/tech/assistant-agent.md §1.5, §1.6) : zoom, recadrage et liens des bulles par l'agent.
 *  - mode « Me demander » : aperçu du zoom (« ×2 », sans coordonnées) avant « Appliquer » ;
 *  - mode « Appliquer » : recadrage non destructif (bulle ramenée dans le cadre), bulle reliée à l'étape 3
 *    (« Étape suivante → Aller à l'étape 3 »), puis déliée ;
 *  - zone floutée ajoutée à une étape (outils « plus tard », groupe 2) ;
 *  - « Tout annuler » de l'en-tête : zoom, cadre, bulle, action et flous reviennent comme avant ; même étape sélectionnée.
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const usage = { input: 10, output: 5 };
const toolTurn = (body, u) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r3', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];

function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est fait.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/zoom/i.test(text))
    return toolTurn(body, { id: 'tu_z', name: 'set_zoom', input: { step: 1, x: 25, y: 40, scale: 2 } });
  if (/recadre/i.test(text))
    return toolTurn(body, { id: 'tu_c', name: 'set_crop', input: { step: 1, x: 10, y: 10, w: 80, h: 80 } });
  if (/médiathèque/i.test(text)) return toolTurn(body, { id: 'tu_m', name: 'list_media', input: {} });
  // Outils « plus tard », groupe 2 : zone floutée ajoutée à l'étape 1
  if (/floute/i.test(text))
    return toolTurn(body, {
      id: 'tu_b',
      name: 'add_blur_zones',
      input: { step: 1, zones: [{ x: 60, y: 5, w: 30, h: 8 }] },
    });
  if (/délie/i.test(text)) return toolTurn(body, { id: 'tu_u', name: 'unlink', input: { zones: ['h1'] } });
  if (/relie/i.test(text))
    return toolTurn(body, { id: 'tu_l', name: 'set_link', input: { zone: 'h1', step: 3 } });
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
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const state = stateOf();
  // Médiathèque fictive de l'espace : une image, un logo, une police (jamais listée)
  const wsId = state.tables.workspaces[0].id;
  state.tables.media_files = [
    ['m1', 'image', 'Écran CRM.png', 'image/png', 1280, 800],
    ['m2', 'logo', 'Logo Acme.svg', 'image/svg+xml', 120, 40],
    ['m3', 'font', 'Acme Sans.woff2', 'font/woff2', null, null],
  ].map(([id, kind, name, mime, width, height]) => ({
    id,
    workspace_id: wsId,
    kind,
    name,
    path: `${wsId}/${id}`,
    mime,
    size_bytes: 1000,
    width,
    height,
    created_at: new Date().toISOString(),
  }));
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  let replies = 0;
  const ask = async (text) => {
    await field.fill(text);
    await field.press('Enter');
  };
  const done = async () => {
    replies++;
    await panel
      .locator('.ai-mention')
      .nth(replies - 1)
      .waitFor();
    await sleep(300);
  };
  const s1 = () => state.tables.steps.find((s) => s.id === 's1');
  const h1 = () => state.tables.hotspots.find((h) => h.id === 'h1');
  const before = {
    zoom: s1().zoom ?? null,
    options: JSON.stringify(s1().options ?? {}),
    box: [h1().x, h1().y],
    blurs: JSON.stringify(s1().blurs ?? []),
  };
  const selName = async () =>
    (
      await page
        .locator('.step-item.is-selected, [aria-current="step"]')
        .first()
        .innerText()
        .catch(() => '')
    ).replace(/\s+/g, ' ');
  const sel = await selName();

  // ===== 1. Mode « Me demander » : aperçu du zoom, puis Appliquer =====
  await ask('Mets un zoom sur le bouton');
  const card = panel.locator('.ai-ag-act').last();
  await card.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  await card.getByRole('button', { name: 'Détails' }).click();
  const detail = (await card.locator('.ai-ag-act__detail').innerText()).replace(/\s+/g, ' ');
  ok(
    (await card.locator('.ai-ag-act__lab').innerText()).startsWith('Étape 1 · Zoom') &&
      detail.includes('Sans zoom') &&
      detail.includes('×2, centré sur la bulle « Créez une opportunité »') &&
      !detail.includes('25') &&
      !s1().zoom,
    `aperçu du zoom (« ${detail} »), rien d’écrit avant « Appliquer »`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-zoom-apercu${sfx}.png` });
  await card.getByRole('button', { name: 'Appliquer', exact: true }).click();
  await done();
  ok(
    s1().zoom && s1().zoom.scale === 2 && s1().zoom.x === 0.25 && s1().zoom.y === 0.4,
    'zoom appliqué en base (×2, centre 25 %, 40 %)',
  );

  // ===== 2. Mode « Appliquer » : recadrage, liaison, déliaison =====
  await panel.getByRole('button', { name: 'Mode : Me demander avant chaque modification' }).click();
  await page.getByRole('menuitemradio', { name: /Appliquer et me laisser annuler/ }).click();
  await ask('Recadre la capture');
  await done();
  const crop = (s1().options || {}).crop;
  ok(
    crop && crop.x === 0.1 && crop.w === 0.8 && h1().x !== before.box[0],
    `recadrage non destructif en base, bulle ramenée dans le cadre (${JSON.stringify(crop)})`,
  );
  await ask('Relie la bulle à l’étape 3');
  await done();
  const link = panel.locator('.ai-ag-act').last();
  await link.getByRole('button', { name: 'Détails' }).click();
  const linkText = (await link.locator('.ai-ag-act__detail').innerText()).replace(/\s+/g, ' ');
  ok(
    h1().action &&
      h1().action.type === 'goto' &&
      h1().action.stepId === 's3' &&
      linkText.includes('Aller à l’étape 3'),
    `bulle reliée à l’étape 3 (« ${linkText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-lien${sfx}.png` });
  await ask('Délie la bulle');
  await done();
  ok(h1().action && h1().action.type === 'next', 'bulle déliée : action « Étape suivante »');
  const nBlurs = JSON.parse(before.blurs).length;
  await ask('Floute l’adresse e-mail en haut de la capture');
  await done();
  const added = (s1().blurs || []).at(-1) || {};
  const blurCard = panel.locator('.ai-ag-act').last();
  await blurCard.getByRole('button', { name: 'Détails' }).click();
  const blurText = (await blurCard.locator('.ai-ag-act__detail').innerText()).replace(/[\s\u00a0]+/g, ' ');
  const blurLab = (await blurCard.locator('.ai-ag-act__lab').innerText()).replace(/\s+/g, ' ');
  ok(
    (s1().blurs || []).length === nBlurs + 1 &&
      added.x === 0.6 &&
      added.w === 0.3 &&
      added.intensity === 12 &&
      blurLab.startsWith('Étape 1') &&
      blurLab.includes('Zones floutées ajoutées') &&
      blurText.includes('Zones floutées') &&
      blurText.includes(nBlurs ? `${nBlurs + 1} zones` : '1 zone'),
    `zone floutée ajoutée à l’étape 1 (« ${blurLab} » ; « ${blurText} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-flou${sfx}.png` });
  ok((await selName()) === sel, `même étape sélectionnée (${await selName()})`);
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, panneau (${axe.violations.map((v) => v.id).join(', ')})`);

  // ===== Médiathèque (list_media) : lecture seule, sans chemin ni adresse, polices exclues =====
  const callsM = state.agentCalls.length;
  await ask('Quelles images y a-t-il dans la médiathèque ?');
  await done();
  const resM = state.agentCalls[callsM + 1]?.messages
    .at(-1)
    .content.find((c) => c.type === 'tool_result' && c.tool_use_id === 'tu_m');
  const imgs = resM ? JSON.parse(resM.content).images : null;
  ok(
    Array.isArray(imgs) &&
      imgs
        .map((x) => x.name)
        .sort()
        .join('|') === 'Logo Acme.svg|Écran CRM.png' &&
      !resM.content.includes(wsId) &&
      !resM.content.includes('path'),
    `list_media : images et logos de l’espace, sans chemin ni police (${resM && resM.content})`,
  );

  // ===== 3. Tout annuler : tout revient comme avant =====
  await page.locator('#ed-tool-menu').getByRole('button', { name: 'Tout annuler' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  ok((await dialog.innerText()).includes('5 modifications'), 'fenêtre : 5 modifications annoncées');
  await dialog.getByRole('button', { name: 'Tout annuler' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-ag-st.is-cancelled').length >= 5, null, {
    timeout: 8000,
  });
  await sleep(500);
  ok(
    (s1().zoom ?? null) === before.zoom &&
      JSON.stringify(s1().options ?? {}) === before.options &&
      h1().x === before.box[0] &&
      h1().y === before.box[1] &&
      h1().action.type === 'next' &&
      JSON.stringify(s1().blurs ?? []) === before.blurs,
    'Tout annuler : zoom, cadre, place de la bulle, action et flous reviennent comme avant',
  );
  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

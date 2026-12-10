/**
 * AGENT-01 · outils reportés, lot 1 : add_hotspot (docs/ux/specs/agent-01-outils-reportes.md §1).
 *  - mode « Me demander » : carte « Ajouter une bulle » puis, une fois appliquée, « Bulle ajoutée · Étape 1 · Bulle 2 » ;
 *  - détails : « Sur : l’élément cliqué à la capture », « Texte : … », vignette de 240 px avec l'élément entouré ;
 *  - rien n'est surligné sur le canevas, rien n'est créé avant « Appliquer » ; « Annuler » retire la bulle ;
 *  - position devinée (coordonnées) : jamais posée, la ligne le dit.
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
const plain = (x) =>
  String(x ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const usage = { input: 10, output: 5 };
const toolTurn = (body, u) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r8', mode: body.mode, level: 'balanced' }]]),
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
  if (last.content.some((b) => b.type === 'tool_result')) return endTurn('C’est prêt.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/au milieu/i.test(text))
    return toolTurn(body, {
      id: 'tu_g',
      name: 'add_hotspot',
      input: { step: 1, target: '0.5,0.5', body: 'Ici' },
    });
  if (/bulle/i.test(text))
    return toolTurn(body, {
      id: 'tu_h',
      name: 'add_hotspot',
      input: { step: 1, target: 'clicked', body: 'Cliquez ici pour créer une opportunité.' },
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
  const s1 = state.tables.steps.filter((s) => s.demo_id === DEMO).sort((x, y) => x.position - y.position)[0];
  // Élément cliqué à la capture (fictif) : le bouton « + Nouvelle opportunité »
  // La boîte vient de la bulle déjà posée sur ce bouton dans la démo fictive : même élément, même échelle
  const h1 = state.tables.hotspots.find((h) => h.step_id === s1.id);
  const VW = 1280;
  const VH = 800;
  s1.element_meta = {
    tag: 'BUTTON',
    label: '+ Nouvelle opportunité',
    element: { left: h1.x * VW, top: h1.y * VH, width: h1.w * VW, height: h1.h * VH },
    viewport: { width: VW, height: VH },
  };
  const bubbles = () => state.tables.hotspots.filter((h) => h.step_id === s1.id);
  const before = bubbles().length;
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const canvasSpots = () => page.locator('.canvas-frame .hotspot, .canvas-frame [data-hotspot]').count();
  const spotsBefore = await canvasSpots();

  // ===== 1. Aperçu avant « Appliquer » : libellé, détails, vignette ; rien de créé ni de surligné =====
  await field.fill('Ajoute une bulle sur le bouton de création');
  await field.press('Enter');
  const card = panel.locator('.ai-ag-act').last();
  await card.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  await card.getByRole('button', { name: 'Détails' }).click();
  await sleep(200);
  const row = plain(await card.locator('.ai-ag-act__row').first().innerText());
  const details = (await card.locator('.ai-ag-act__detail').allInnerTexts()).map(plain);
  const thumb = card.locator('.ai-spot');
  const box = await thumb.boundingBox();
  ok(
    /^En attente Étape 1 · Bulle 2 · Ajouter une bulle/.test(row) &&
      JSON.stringify(details) ===
        JSON.stringify([
          'Sur : l’élément cliqué à la capture',
          // AGENT-01 (b) §1 : position en mots sous la cible, pour qui ne voit pas la vignette
          'Au centre de l’écran',
          'Texte : Cliquez ici pour créer une opportunité.',
        ]),
    `carte : cible et détails (« ${row} » ; ${JSON.stringify(details)})`,
  );
  ok(
    !!box &&
      Math.round(box.width) === 240 &&
      (await thumb.locator('.ai-spot__el').count()) === 1 &&
      // AGENT-01 (b) §1 : l'alt nomme l'étape, l'élément et sa position
      plain(await thumb.locator('img').getAttribute('alt')) ===
        'Étape 1, bulle posée sur l’élément cliqué à la capture, au centre de l’écran',
    `vignette de 240 px, élément entouré (${box && Math.round(box.width)} px)`,
  );
  // Le cadre recouvre la boîte de l'élément, à l'échelle de la vignette (centre à ±2 px)
  const img = await thumb.locator('img').boundingBox();
  const el = await thumb.locator('.ai-spot__el').boundingBox();
  const want = { x: img.x + (h1.x + h1.w / 2) * img.width, y: img.y + (h1.y + h1.h / 2) * img.height };
  const got = { x: el.x + el.width / 2, y: el.y + el.height / 2 };
  ok(
    Math.abs(want.x - got.x) <= 2 &&
      Math.abs(want.y - got.y) <= 2 &&
      Math.abs(el.width - h1.w * img.width) <= 2 &&
      Math.abs(el.height - h1.h * img.height) <= 2,
    `cadre sur l’élément, à l’échelle de la vignette (écart ${Math.round(got.x - want.x)}, ${Math.round(got.y - want.y)} px)`,
  );
  ok(
    bubbles().length === before && (await canvasSpots()) === spotsBefore,
    'avant « Appliquer » : aucune bulle créée, rien de surligné sur le canevas',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-bulle-apercu${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, carte avec vignette (${axe.violations.map((v) => v.id).join(', ')})`);

  // ===== 2. Appliquer : la bulle est posée sur l'élément cliqué =====
  await card.getByRole('button', { name: 'Appliquer', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(400);
  const added = bubbles().find((h) => h.body === 'Cliquez ici pour créer une opportunité.');
  ok(
    bubbles().length === before + 1 &&
      !!added &&
      Math.abs(added.x - h1.x) < 0.001 &&
      Math.abs(added.y - h1.y) < 0.001 &&
      Math.abs(added.w - h1.w) < 0.001 &&
      Math.abs(added.h - h1.h) < 0.001,
    `bulle posée sur la boîte de l’élément cliqué (${added && JSON.stringify([added.x, added.y, added.w, added.h])})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-bulle-faite${sfx}.png` });

  // ===== 3. Annuler : la bulle est retirée =====
  await panel.locator('.ai-ag-act').last().getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(bubbles().length === before, `Tout annuler : la bulle ajoutée est retirée (${bubbles().length})`);

  // ===== 4. Position devinée : jamais posée =====
  await field.fill('Mets une bulle au milieu de l’écran');
  await field.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(300);
  const refused = plain(await panel.locator('.ai-ag-act').last().innerText());
  ok(
    bubbles().length === before &&
      refused.includes(
        'Je ne peux poser une bulle que sur un élément connu de la page, pas à une position devinée.',
      ),
    `coordonnées : rien de posé, la ligne dit pourquoi (« ${refused.slice(0, 160)} »)`,
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

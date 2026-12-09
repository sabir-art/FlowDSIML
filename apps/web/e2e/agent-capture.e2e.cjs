/**
 * AGENT-01 · outils reportés, lot 2 : replace_capture (docs/ux/specs/agent-01-outils-reportes.md §2).
 *  - carte « Remplacer la capture » puis « Capture remplacée », cible « Étape 1 » ;
 *  - détails : deux vignettes de 120 px alignées en haut, avant → après, nom (une ligne) et date sous l'après ;
 *  - autre cadrage : note attention qui compte bulles, zones floutées et zoom, tous gardés ;
 *  - rien n'est remplacé avant « Appliquer » ; « Tout annuler » remet l'ancienne capture.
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
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000r9', mode: body.mode, level: 'balanced' }]]),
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
  if (last.content.some((b) => b.type === 'tool_result'))
    return endTurn('C’est fait avec ecran-carre.png, importée le 3 déc. 2026.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/carr/i.test(text))
    return toolTurn(body, { id: 'tu_c', name: 'replace_capture', input: { step: 1, media: 'm2' } });
  if (/export/i.test(text))
    return toolTurn(body, { id: 'tu_e', name: 'replace_capture', input: { step: 1, media: 'm1' } });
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
  s1.blurs = [{ id: 'b1', x: 0.1, y: 0.1, w: 0.2, h: 0.05 }];
  s1.zoom = null;
  const oldPath = s1.image_path;
  // Médiathèque fictive : même cadrage que la capture (1100 × 750, servie en 2200 × 1500) et vraie image carrée
  // (800 × 800, fixture-carre.png), pour que l'après de la carte et le canevas montrent le vrai cas
  const wsId = state.tables.workspaces[0].id;
  state.tables.media_files = [
    ['m1', 'ecran-export.png', 2200, 1500],
    ['m2', 'ecran-carre.png', 800, 800],
  ].map(([id, name, width, height]) => ({
    id,
    workspace_id: wsId,
    kind: 'image',
    name,
    path: `${wsId}/${id}`,
    mime: 'image/png',
    size_bytes: 1000,
    width,
    height,
    created_at: '2026-12-03T10:00:00Z',
  }));
  state.storage[`media/${wsId}/m2`] = {
    data: require('fs').readFileSync(require('path').join(__dirname, 'fixture-carre.png')),
    type: 'image/png',
  };
  const spots = () =>
    JSON.stringify(state.tables.hotspots.filter((h) => h.step_id === s1.id).map((h) => [h.x, h.y, h.w, h.h]));
  const nSpots = state.tables.hotspots.filter((h) => h.step_id === s1.id).length;
  const spotsBefore = spots();
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');
  const canvasShot = () => page.locator('.canvas-frame').screenshot({ animations: 'disabled' });
  const canvasStart = await canvasShot();

  // ===== 1. Aperçu avant « Appliquer » : libellé, note attention, avant → après ; rien de remplacé =====
  await field.fill('Remplace la capture de l’étape 1 par l’image carrée');
  await field.press('Enter');
  const card = panel.locator('.ai-ag-act').last();
  await card.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  await card.getByRole('button', { name: 'Détails' }).click();
  await sleep(300);
  const row = plain(await card.locator('.ai-ag-act__row').first().innerText());
  const note = plain(await card.locator('.ai-ag-act__warn').innerText());
  const want = `${nSpots} bulle${nSpots > 1 ? 's' : ''} et 1 zone floutée ne correspondent peut-être plus à la nouvelle image. Vérifiez l’étape 1.`;
  ok(
    /^En attente Étape 1 · Remplacer la capture/.test(row),
    `libellé à l’infinitif, cible « Étape 1 » (« ${row} »)`,
  );
  ok(note === want, `note attention : ce qui peut ne plus correspondre (« ${note} »)`);
  const imgs = card.locator('.ai-cap__img');
  const w = await imgs.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  const cap = plain(await card.locator('.ai-cap__file').innerText());
  ok(
    JSON.stringify(w) === '[120,120]' &&
      (await card.locator('.ai-cap__arrow').count()) === 1 &&
      (await card.locator('.ai-cap img').count()) === 2 &&
      cap === 'ecran-carre.png importée le 3 déc. 2026',
    `deux vignettes de 120 px, flèche, nom et date sous l’après (${JSON.stringify(w)} ; « ${cap} »)`,
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.ai-cap img')].every((i) => i.complete && i.naturalWidth > 0),
  );
  // Retouches UX : vignettes alignées en haut, flèche centrée sur leur hauteur ; l'après est bien carré
  const geo = await card.locator('.ai-cap').evaluate((el) => {
    const [a, b] = [...el.querySelectorAll('img')].map((i) => i.getBoundingClientRect());
    const arrow = el.querySelector('.ai-cap__arrow').getBoundingClientRect();
    const after = el.querySelectorAll('img')[1];
    const name = el.querySelector('.ai-cap__name');
    const row = Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top);
    return {
      tops: Math.abs(a.top - b.top),
      arrow: Math.abs(arrow.top + arrow.height / 2 - (Math.min(a.top, b.top) + row / 2)),
      square: after.naturalWidth === after.naturalHeight && Math.abs(b.width - b.height) <= 1,
      oneLine:
        getComputedStyle(name).whiteSpace === 'nowrap' && getComputedStyle(name).textOverflow === 'ellipsis',
      title: name.getAttribute('title'),
    };
  });
  ok(
    geo.tops <= 1 && geo.arrow <= 1 && geo.square,
    `vignettes alignées en haut, flèche centrée, après carré (${JSON.stringify(geo)})`,
  );
  ok(
    geo.oneLine && geo.title === 'ecran-carre.png',
    'nom sur une ligne, coupé par « … », complet en infobulle',
  );
  ok(
    s1.image_path === oldPath && Buffer.compare(await canvasShot(), canvasStart) === 0,
    'avant « Appliquer » : la capture et le canevas n’ont pas changé',
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-capture-apercu${sfx}.png` });
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, carte avant / après (${axe.violations.map((v) => v.id).join(', ')})`);

  // ===== 2. Appliquer : nouvelle capture, bulles, flous et zoom gardés =====
  await card.getByRole('button', { name: 'Appliquer', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(500);
  const done = plain(await card.locator('.ai-ag-act__row').first().innerText());
  ok(
    s1.image_path !== oldPath &&
      s1.image_width === 800 &&
      s1.image_height === 800 &&
      /^Faite Étape 1 · Capture remplacée/.test(done),
    `capture remplacée (${s1.image_path} ; « ${done} »)`,
  );
  ok(
    spots() === spotsBefore && s1.blurs.length === 1,
    'bulles et zone floutée gardées à leur place, jamais retirées',
  );
  const reply = plain(await panel.innerText());
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-capture-faite${sfx}.png` });

  // ===== 3. Tout annuler : l'ancienne capture revient =====
  await card.getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(900);
  ok(
    s1.image_path === oldPath &&
      s1.image_width === 1100 &&
      s1.image_height === 750 &&
      spots() === spotsBefore,
    `Tout annuler : l’ancienne capture revient (${s1.image_path})`,
  );

  // ===== 4. Même cadrage : pas de note =====
  await field.fill('Mets plutôt l’écran d’export');
  await field.press('Enter');
  const card2 = panel.locator('.ai-ag-act').last();
  await card2.getByRole('button', { name: 'Appliquer', exact: true }).waitFor();
  ok((await card2.locator('.ai-ag-act__warn').count()) === 0, 'même cadrage : aucune note attention');
  ok(
    reply.includes('ecran-carre.png, importée le 3 déc. 2026') && !/https?:|\/storage\//.test(reply),
    'image nommée par son nom et sa date, jamais par un lien',
  );

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

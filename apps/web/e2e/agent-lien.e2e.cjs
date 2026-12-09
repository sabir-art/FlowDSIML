/**
 * AGENT-01 · outils reportés, lot 4 : create_share_link (docs/ux/specs/agent-01-outils-reportes.md §4).
 *  - fenêtre « Créer un lien de partage ? » (tuile lien, accès actuel, « Créer le lien ») ; rien avant le clic ;
 *  - le lien n'apparaît que dans la carte (champ en lecture seule, mono 13 px), jamais rendu au modèle ni au journal ;
 *  - « Copier » → « Copié » pendant 2 s, annonce « Lien copié. » ; fenêtre annulée : aucun lien.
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
const plain = (x) =>
  String(x ?? '')
    .replace(/[  ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const toolTurn = (body, u, confirm) => [
  ...(body.run
    ? []
    : [['start', { runId: '0b5c1f0e-0000-4000-8000-0000000000rb', mode: body.mode, level: 'balanced' }]]),
  ['card', { cardId: u.id, tool: u.name }],
  ['tool_input', { cardId: u.id, input: u.input, ...(confirm ? { confirm } : {}) }],
  ['done', { stopReason: 'tool_use', usage, content: [{ type: 'tool_use', ...u }], run: 'jeton-fictif-e2e' }],
];
const endTurn = (text) => [
  ['delta', { text }],
  ['done', { stopReason: 'end_turn', usage, content: [{ type: 'text', text }] }],
];
function script(body) {
  const last = body.messages[body.messages.length - 1];
  if (last.content.some((b) => b.type === 'tool_result'))
    return endTurn('Le lien est dans la carte ci-dessus.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/lien/i.test(text))
    return toolTurn(
      body,
      { id: `tu_l${body.messages.length}`, name: 'create_share_link', input: { label: 'Équipe vente' } },
      'conf-link',
    );
  return endTurn('Je ne sais pas.');
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: APP });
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
  state.tables.demo_agent_log = [];
  const links = () => state.tables.share_links.filter((l) => l.demo_id === DEMO);
  const n0 = links().length;
  await install(page, state);
  await page.goto(`${APP}/#/demos/${DEMO}/edit`);
  await page.waitForSelector('.canvas-frame img');
  await page.getByRole('button', { name: 'Assistant' }).click();
  const panel = page.locator('[data-tool-panel="assistant"]');
  await panel.waitFor();
  const field = panel.getByLabel('Message à l’assistant');

  // ===== 1. Refus : « Annuler » dans la fenêtre, aucun lien créé =====
  await field.fill('Crée un lien de partage pour l’équipe vente');
  await field.press('Enter');
  let dlg = page.getByRole('dialog', { name: 'Créer un lien de partage ?' });
  await dlg.waitFor();
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 1);
  await sleep(300);
  const refused = plain(await panel.locator('.ai-ag-act').last().innerText());
  ok(
    links().length === n0 &&
      refused.includes('Créer un lien de partage') &&
      refused.includes('Aucun lien n’a été créé.'),
    `fenêtre annulée : aucun lien, la ligne le dit (« ${refused.slice(0, 120)} »)`,
  );

  // ===== 2. Fenêtre : tuile lien, titre, corps avec l'accès actuel, bouton « Créer le lien » =====
  await field.fill('Crée quand même le lien');
  await field.press('Enter');
  dlg = page.getByRole('dialog', { name: 'Créer un lien de partage ?' });
  await dlg.waitFor();
  const body = plain(await dlg.innerText());
  const row = plain(await panel.locator('.ai-ag-act').last().locator('.ai-ag-act__row').first().innerText());
  ok(
    body.includes(
      'Toute personne qui a ce lien pourra voir la démo, selon l’accès actuel (« Toute personne avec le lien »). Vous pourrez le révoquer à tout moment.',
    ) &&
      (await dlg.getByRole('button', { name: 'Créer le lien' }).count()) === 1 &&
      row.startsWith('À confirmer Partage · Créer un lien de partage') &&
      links().length === n0,
    `fenêtre : corps, bouton, ligne « ${row} », rien avant le clic`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-lien-fenetre${sfx}.png` });
  await dlg.getByRole('button', { name: 'Créer le lien' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ai-mention').length >= 2);
  await sleep(400);

  // ===== 3. Le lien n'apparaît que dans la carte ; jamais rendu au modèle ni écrit au journal =====
  const made = links().find((l) => l.name === 'Équipe vente');
  const card = panel.locator('.ai-ag-act').last();
  const url = await card.locator('.ai-link__url').inputValue();
  const done = plain(await card.locator('.ai-ag-act__row').first().innerText());
  const first = plain(
    await panel.locator('.ai-ag-act').first().locator('.ai-ag-act__row').first().innerText(),
  );
  ok(
    first.startsWith('Annulée par vous') &&
      (await panel.locator('.ai-ag-act').first().locator('.ai-link').count()) === 0,
    `la première carte reste annulée, sans lien (« ${first} »)`,
  );
  ok(
    links().length === n0 + 1 &&
      !!made &&
      url.endsWith(`/#/l/${made.token}`) &&
      /^Faite Partage · Lien de partage créé/.test(done),
    `lien créé, adresse dans la carte (« ${done} » ; ${url})`,
  );
  const font = await card.locator('.ai-link__url').evaluate((el) => getComputedStyle(el).fontSize);
  ok(
    (await card.locator('.ai-link__url').getAttribute('readonly')) !== null && font === '13px',
    `champ en lecture seule, 13 px (${font})`,
  );
  const sent = JSON.stringify(state.agentCalls);
  const logged = JSON.stringify(state.tables.demo_agent_log);
  const reply = plain(await panel.innerText());
  ok(
    !!made &&
      !sent.includes(made.token) &&
      !logged.includes(made.token) &&
      reply.includes('Le lien est dans la carte ci-dessus.'),
    'le jeton n’est ni renvoyé au modèle ni écrit au journal ; l’agent renvoie à la carte',
  );

  // ===== 4. Copier : « Copié » avec la coche pendant 2 s, annonce « Lien copié. » =====
  const btn = card.locator('.ai-link').getByRole('button');
  await btn.click();
  await sleep(200);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  const live = plain(await card.locator('.ai-link [role="status"]').innerText());
  ok(
    clip === url && plain(await btn.innerText()) === 'Copié' && live === 'Lien copié.',
    `Copier : presse-papiers, « Copié », annonce (« ${live} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-lien-cree${sfx}.png` });
  await sleep(2100);
  ok(plain(await btn.innerText()) === 'Copier', 'après 2 s : « Copier » revient');
  const axe = await new AxeBuilder({ page }).include('[data-tool-panel="assistant"]').analyze();
  ok(axe.violations.length === 0, `axe, carte du lien (${axe.violations.map((v) => v.id).join(', ')})`);

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

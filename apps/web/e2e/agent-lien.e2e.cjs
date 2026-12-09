/**
 * AGENT-01 · outils reportés, lot 4 : create_share_link (docs/ux/specs/agent-01-outils-reportes.md §4).
 *  - fenêtre « Créer un lien de partage ? » (tuile lien, accès actuel, « Créer le lien ») ; rien avant le clic ;
 *  - le lien n'apparaît que dans la carte (champ en lecture seule, mono 13 px), jamais rendu au modèle ni au journal ;
 *  - « Copier » → « Copié » pendant 2 s, annonce « Lien copié. » ; fenêtre annulée : aucun lien ;
 *  - list_share_links : fin du jeton seulement ; revoke_share_link désactive (fenêtre neutre), jamais ne supprime ;
 *  - « Tout annuler » réactive un lien désactivé, et désactive un lien créé après la même fenêtre.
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
/** Fenêtre ouverte et fondu terminé (opacité 1) : pour une capture nette (recette UX). */
const settled = (dlg) =>
  dlg.evaluate(async (el) => {
    await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
    for (let i = 0; i < 60 && getComputedStyle(el).opacity !== '1'; i++)
      await new Promise((r) => setTimeout(r, 50));
  });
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
/** Lien fictif déjà là : créé le 3 déc. 2026, se termine par « k3f9 ». */
const OLD = '0b5c1f0e-0000-4000-8000-0000000007l1';
const OLD_TOKEN = 'fictif0000000000000k3f9';
function script(body) {
  const last = body.messages[body.messages.length - 1];
  // Après list_share_links : la réponse que la consigne demande (nom ou date, 4 derniers caractères, jamais l'adresse)
  const listed = last.content.find(
    (b) => b.type === 'tool_result' && String(b.tool_use_id).startsWith('tu_q'),
  );
  if (listed) {
    const ls = JSON.parse(listed.content).links.filter((l) => l.active);
    const day = (d) =>
      new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
    const one = (l) => (l.name ? `« ${l.name} » (…${l.tail})` : `le lien du ${day(l.created)} (…${l.tail})`);
    return endTurn(`${ls.length} liens actifs : ${ls.map(one).join(' et ')}.`);
  }
  if (last.content.some((b) => b.type === 'tool_result'))
    return endTurn('Le lien est dans la carte ci-dessus.');
  const text = (last.content.find((b) => b.type === 'text') || {}).text || '';
  if (/quels liens/i.test(text))
    return toolTurn(body, { id: `tu_q${body.messages.length}`, name: 'list_share_links', input: {} });
  if (/désactive/i.test(text))
    return toolTurn(
      body,
      { id: `tu_o${body.messages.length}`, name: 'revoke_share_link', input: { link: OLD } },
      'conf-off',
    );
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
  const wsId = state.tables.workspaces[0].id;
  state.tables.share_links.push({
    id: OLD,
    demo_id: DEMO,
    workspace_id: wsId,
    token: OLD_TOKEN,
    name: '',
    variables: {},
    expires_at: null,
    is_active: true,
    cohort: '',
    created_at: '2026-12-03T10:00:00Z',
  });
  const old = () => state.tables.share_links.find((l) => l.id === OLD);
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
      'Toute personne qui a ce lien pourra voir la démo, selon l’accès actuel (« Toute personne avec le lien »). Vous pourrez le désactiver à tout moment dans Partager.',
    ) &&
      (await dlg.getByRole('button', { name: 'Créer le lien' }).count()) === 1 &&
      row.startsWith('À confirmer Partage · Créer un lien de partage') &&
      links().length === n0,
    `fenêtre : corps, bouton, ligne « ${row} », rien avant le clic`,
  );
  await settled(dlg);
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
  const nameLine = plain(await card.locator('.ai-link + .ai-ag-act__detail').innerText());
  ok(nameLine === 'Nom : Équipe vente', `nom du lien sous le champ (« ${nameLine} »)`);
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

  // ===== 5. list_share_links : nom, date, 4 derniers caractères ; jamais l'adresse ni le jeton =====
  const calls0 = state.agentCalls.length;
  await field.fill('Quels liens de partage existent ?');
  await field.press('Enter');
  await page.waitForFunction((n) => document.querySelectorAll('.ai-mention').length >= n, 3);
  const res = state.agentCalls
    .slice(calls0)
    .flatMap((c) => c.messages.at(-1).content)
    .find((c) => c.type === 'tool_result' && String(c.tool_use_id).startsWith('tu_q'));
  const listed = res ? JSON.parse(res.content).links : [];
  ok(
    listed.some((l) => l.id === OLD && l.tail === 'k3f9' && l.created === '2026-12-03' && l.active) &&
      !res.content.includes(OLD_TOKEN) &&
      !res.content.includes(made.token) &&
      !res.content.includes('/#/l/'),
    `list_share_links : fin du jeton seulement (${res && res.content.slice(0, 160)})`,
  );

  const said = plain(await panel.locator('.ai-as-msg').last().innerText());
  const reading = plain(await panel.locator('.ai-ag-card').last().innerText());
  ok(reading.startsWith('Lecture des liens de partage'), `ligne de lecture (« ${reading} »)`);
  ok(
    said.includes(`« Équipe vente » (…${made.token.slice(-4)})`) &&
      said.includes('le lien du 3 déc. 2026 (…k3f9)'),
    `réponse de l’agent : nom ou date et 4 derniers caractères (« ${said.slice(0, 140)} »)`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-lien-liste${sfx}.png` });

  // ===== 6. Désactiver : fenêtre neutre, lien nommé par sa date et sa fin ; « Tout annuler » le réactive =====
  await field.fill('Désactive le lien du 3 décembre');
  await field.press('Enter');
  const off = page.getByRole('dialog', { name: 'Désactiver ce lien ?' });
  await off.waitFor();
  const offBody = plain(await off.innerText());
  ok(
    offBody.includes(
      'Lien du 3 déc. 2026 (…k3f9). Les personnes qui l’utilisent ne pourront plus ouvrir la démo. Les autres liens continuent de marcher. Vous pourrez le réactiver dans Partager, sans perdre ses statistiques.',
    ) &&
      (await off.getByRole('button', { name: 'Désactiver le lien' }).count()) === 1 &&
      (await off.locator('.btn-danger, .fd-btn--danger').count()) === 0 &&
      old().is_active,
    `fenêtre « Désactiver ce lien ? » neutre, rien avant le clic (« ${offBody.slice(0, 120)} »)`,
  );
  await settled(off);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/agent-lien-desactiver${sfx}.png` });
  await off.getByRole('button', { name: 'Désactiver le lien' }).click();
  await page.waitForFunction((n) => document.querySelectorAll('.ai-mention').length >= n, 4);
  await sleep(400);
  const offCard = panel.locator('.ai-ag-act').last();
  const offRow = plain(await offCard.locator('.ai-ag-act__row').first().innerText());
  ok(
    !old().is_active &&
      state.tables.share_links.some((l) => l.id === OLD) &&
      /^Faite Partage · Lien désactivé/.test(offRow),
    `lien désactivé, jamais supprimé (« ${offRow} »)`,
  );
  await offCard.getByRole('button', { name: 'Tout annuler' }).click();
  await sleep(800);
  ok(old().is_active, 'Tout annuler : le lien est réactivé');

  // ===== 7. « Tout annuler » d'un lien créé : la même fenêtre, puis le lien est désactivé =====
  // La carte de création est la deuxième carte d'actions (la première a été annulée dans la fenêtre)
  const createCard = panel.locator('.ai-ag-act').nth(1);
  await createCard.getByRole('button', { name: 'Tout annuler' }).click();
  const off2 = page.getByRole('dialog', { name: 'Désactiver ce lien ?' });
  await off2.waitFor();
  const off2Body = plain(await off2.innerText());
  ok(
    off2Body.includes(`Lien « Équipe vente » (…${made.token.slice(-4)})`) && made.is_active,
    `Tout annuler d’un lien créé : fenêtre d’abord (« ${off2Body.slice(0, 80)} »)`,
  );
  await off2.getByRole('button', { name: 'Désactiver le lien' }).click();
  await sleep(800);
  const madeRow = plain(await createCard.locator('.ai-ag-act__row').first().innerText());
  ok(!made.is_active && /^Annulée/.test(madeRow), `lien créé désactivé, carte annulée (« ${madeRow} »)`);

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

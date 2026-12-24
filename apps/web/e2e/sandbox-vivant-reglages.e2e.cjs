/**
 * Sandbox vivant dans l'app (D16 : toute page qui a son enregistrement est vivante, sans réglage). Données
 * fictives.
 *  - Éditeur › Réglages du Sandbox : plus d'interrupteur « Sandbox vivant » ; « Clic sur un élément non relié »
 *    grisé avec son aide (la page réagit elle-même) ; aucun « live » à enregistrer dans demos.sandbox ;
 *  - Aperçu de l'éditeur : la page est rejouée avec ses scripts (un compteur réagit), sans réglage ;
 *  - Paramètres › Sécurité : plus de carte « Sandbox vivant ».
 * Usage : [THEME=dark] [SHOTS_DIR=…] node e2e/sandbox-vivant-reglages.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const ID = (n) => `0b5c1f0e-0000-4000-8000-0000000003f${n}`;
const U = 'https://crm.exemple.test';

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};

function prepare(state) {
  const ws = state.tables.workspaces[0].id;
  const base = state.tables.steps.find((s) => s.demo_id === DEMO);
  const demo = state.tables.demos.find((d) => d.id === DEMO);
  demo.kind = 'sandbox';
  demo.sandbox = { start: ID(1), autoLink: true, unlinked: 'toast', guide: false, keyPages: [] };
  state.htmlPages = {};
  state.livePages = {};
  state.tables.steps = state.tables.steps.filter((s) => s.demo_id !== DEMO);
  for (const n of [1, 2]) {
    const path = `${ws}/${DEMO}/${ID(n)}.html`;
    const live = `${ws}/${DEMO}/${ID(n)}.json`;
    state.htmlPages[path] =
      `<!doctype html><html><body><h1>Compteur ${n}</h1><p id="v">0</p><button>Ajouter</button></body></html>`;
    state.livePages[live] = {
      url: `${U}/compteur/${n}`,
      html: `<!doctype html><html><body><h1>Compteur ${n}</h1><p id="v">0</p><button id="b">Ajouter</button><script data-fd-script="s1"></script></body></html>`,
      scripts: [
        {
          id: 's1',
          keep: true,
          category: 'page',
          source: 'page',
          code: `let n = 0; document.getElementById('b').onclick = () => (document.getElementById('v').textContent = String(++n));`,
        },
      ],
      responses: [],
    };
    state.tables.steps.push({
      ...base,
      id: ID(n),
      position: n - 1,
      kind: 'html',
      title: `Compteur ${n}`,
      image_path: null,
      html_path: path,
      html_live_path: live,
      html_ops: [],
      html_meta: {
        title: `Compteur ${n}`,
        url: `${U}/compteur/${n}`,
        viewport: { w: 1280, h: 720 },
        links: [],
        live: { scripts: [{ id: 's1', source: 'page', category: 'page', keep: true }], responses: 0 },
      },
    });
  }
  return { ws, demo };
}

(async () => {
  const b = await chromium.launch();
  const ctx = await themedContext(b, { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => {
    if (!/lacks the 'allow-same-origin' flag/.test(e.message)) errors.push(e.message);
  });
  const state = seed();
  const { ws, demo } = prepare(state);
  await install(p, state);

  // ===== Éditeur : réglage de la démo =====
  await p.goto(`${APP}/#/demos/${DEMO}/edit`);
  await p.frameLocator('.html-stage iframe').locator('h1').waitFor();
  // Réglages du Sandbox : vue « Plan »
  await p
    .getByRole('radiogroup', { name: 'Affichage du canevas' })
    .getByRole('radio', { name: 'Plan' })
    .click();
  const unlinked = p.locator('#sb-unlinked');
  await unlinked.waitFor();
  ok(
    (await p.getByLabel('Sandbox vivant', { exact: true }).count()) === 0 &&
      (await p.locator('#sb-live').count()) === 0,
    'D16 : plus d’interrupteur « Sandbox vivant »',
  );
  // Recette UX de l'étape 3 : « Clic sur un élément non relié » grisé, avec son aide
  ok(
    (await unlinked.isDisabled()) &&
      (await p.locator('#sb-unlinked-h').innerText()) ===
        // Espace insécable avant « : » (microcopy, lot des espaces typographiques)
        'Sans effet sur une page vivante\u00a0: elle réagit elle-même.' &&
      (await unlinked.getAttribute('aria-describedby')) === 'sb-unlinked-h',
    'vivant : « Clic sur un élément non relié » grisé, aide « Sans effet sur une page vivante »',
  );
  ok(!('live' in (demo.sandbox ?? {})), 'aucun réglage « live » dans la démo');
  if (SHOTS) {
    await unlinked.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${SHOTS}/sandbox-vivant-reglage${sfx}.png` });
  }

  // ===== Aperçu : page rejouée avec son script =====
  await p.getByRole('radio', { name: 'Aperçu' }).click();
  // Lot A (24/12) : la page vivante est dans une coque, un cadre plus bas
  const f = p
    .frameLocator('iframe.preview-frame')
    .frameLocator('.p-html-frame iframe:not([data-fd-probe])')
    .frameLocator('iframe');
  // r076 (P2) : la copie fixe s'affiche d'abord ; on attend que la page vivante ait pris sa place
  await p
    .frameLocator('iframe.preview-frame')
    .locator('.p-html-frame iframe')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => undefined);
  await p
    .frameLocator('iframe.preview-frame')
    .locator('.p-html-frame iframe[data-fd-probe]')
    .waitFor({ state: 'detached', timeout: 5000 })
    .catch(() => undefined);
  const vivant = await f
    .getByRole('button', { name: 'Ajouter' })
    .waitFor({ timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  if (vivant) {
    await f.getByRole('button', { name: 'Ajouter' }).click();
    await f.getByRole('button', { name: 'Ajouter' }).click();
  }
  const v = vivant ? await f.locator('#v').innerText() : '';
  ok(v === '2', `aperçu : la page est rejouée, son script réagit (compteur ${v || 'absent'})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/sandbox-vivant-apercu${sfx}.png` });

  // ===== Paramètres › Sécurité : plus de garde-fou =====
  await p.goto(`${APP}/#/settings/security`);
  await p.getByRole('heading', { level: 1 }).first().waitFor();
  await p.waitForTimeout(600);
  ok(
    (await p.getByRole('region', { name: 'Sandbox vivant' }).count()) === 0 &&
      !(await p.locator('main').innerText()).includes('Sandbox vivant'),
    'Sécurité : plus de carte « Sandbox vivant »',
  );
  void ws;

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

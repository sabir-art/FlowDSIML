/**
 * ERR-01 lot 2 (docs/ux/specs/err-01-erreurs-chargement.md, n°s 4 à 8) :
 *  - Utilisation (n° 4) : « Chargement… » ne dure jamais plus de 10 s ; au-delà, ou en échec, LoadError.
 *  - Apprenants (n° 5) : en échec, LoadError avec « Réessayer », sans les onglets.
 *  - Éditeur à 390 px (n° 7) : une démo en échec montre LoadError, jamais l'avis « sur ordinateur ».
 *  - Webhook (n° 8) : un test en échec affiche la ligne de conseil qui correspond au statut.
 *  - Jamais le texte brut du serveur à l'écran.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/erreurs-chargement-2.e2e.cjs ; WIDTH=390, THEME=dark.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { learnersFixture } = require('./learners-data.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const WIDTH = Number(process.env.WIDTH || 1440);
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const RAW = 'internal server error';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
let failed = 0;
const ok = (c, l, w = WIDTH) => {
  if (!c) failed++;
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l} (${w} px, ${THEME})`);
};

/** Lectures visées. */
const READS = {
  usage: /\/rest\/v1\/rpc\/workspace_usage/,
  learners: /\/rest\/v1\/rpc\/learners_progress/,
  editor: /\/rest\/v1\/rpc\/editor_load/,
};

/** Page neuve avec des lectures en échec (`fail`) ou retenues (`hold`), modifiables en cours de test. */
async function open(b, route, { fail = [], hold = [], prepare, width = WIDTH } = {}) {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, locale: 'fr-FR', colorScheme: THEME });
  const p = await ctx.newPage();
  const s = seed();
  prepare?.(s);
  await install(p, s);
  const ctl = { fail: new Set(fail), hold: new Set(hold), release: () => {}, state: s };
  const gate = new Promise((r) => (ctl.release = r));
  for (const [key, re] of Object.entries(READS))
    await p.route(re, async (r) => {
      if (ctl.hold.has(key)) await gate;
      if (ctl.fail.has(key))
        return r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ message: RAW }),
        });
      return r.fallback();
    });
  await p.goto(`${APP}/#${route}`);
  return { ctx, p, ctl };
}

/** LoadError affiché : role="alert", titre attendu, focus sur son titre, jamais le texte brut. */
async function loadError(p, title) {
  const box = p.locator('.load-error[role="alert"]');
  await box.waitFor({ timeout: 15000 });
  const head = (await box.locator('.load-error__title').textContent()).trim();
  const focused = await p.evaluate(() => document.activeElement?.classList.contains('load-error__title'));
  const raw = (await p.locator('body').innerText()).toLowerCase().includes(RAW);
  return { box, ok: head === title && focused && !raw, head, focused, raw };
}

(async () => {
  const b = await chromium.launch();

  // ===== n° 4 : Utilisation, lecture retenue 11 s =====
  {
    const { ctx, p, ctl } = await open(b, '/settings/usage', { hold: ['usage'] });
    const t0 = Date.now();
    await p.getByRole('status').filter({ hasText: 'Chargement' }).first().waitFor();
    const e = await loadError(p, 'Impossible de charger cette page');
    const after = Date.now() - t0;
    // La lecture est encore retenue : LoadError arrive à 10 s, sans attendre la réponse
    ok(e.ok && after >= 9000, `Utilisation : lecture retenue, LoadError après ${Math.round(after / 1000)} s`);
    ok(
      (await p.getByRole('heading', { name: 'Paramètres' }).count()) + (await p.locator('nav').count()) > 0,
      'Utilisation : titre de la page et navigation restent affichés',
    );
    ctl.hold.clear();
    ctl.release();
    await p.locator('#us-title').waitFor();
    ok((await p.locator('.load-error').count()) === 0, 'Utilisation : la réponse tardive remplace LoadError');
    await ctx.close();
  }

  // ===== n° 4 : Utilisation en échec, puis « Réessayer » =====
  {
    const { ctx, p, ctl } = await open(b, '/settings/usage', { fail: ['usage'] });
    const e = await loadError(p, 'Impossible de charger cette page');
    ok(e.ok, `Utilisation en échec : LoadError, focus sur son titre (${e.head}, focus ${e.focused})`);
    ok(
      (await p.locator('#us-title').count()) === 0,
      'Utilisation en échec : aucune ligne de quota (jamais « 0 »)',
    );
    ctl.fail.clear();
    await e.box.getByRole('button', { name: 'Réessayer' }).click();
    await p.locator('#us-title').waitFor();
    ok((await p.locator('.us-row').count()) >= 6, 'Utilisation : « Réessayer » affiche les quotas');
    await ctx.close();
  }

  // ===== n° 4 : statut IA en échec (quotas du mois) =====
  {
    const { ctx, p } = await open(b, '/settings/usage');
    await p.route(/\/rest\/v1\/rpc\/ai_status/, (r) =>
      r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: RAW }) }),
    );
    await p.reload();
    const e = await loadError(p, 'Impossible de charger cette page');
    ok(e.ok, 'Utilisation : statut IA non lu, LoadError (jamais « 0 requête »)');
    await ctx.close();
  }

  // ===== n° 5 : Apprenants en échec =====
  {
    const { ctx, p, ctl } = await open(b, '/learners', {
      fail: ['learners'],
      prepare: (s) => {
        s.learners = learnersFixture().progress;
      },
    });
    const e = await loadError(p, 'Impossible de charger le suivi des apprenants');
    ok(e.ok, `Apprenants en échec : LoadError, focus sur son titre (${e.head}, focus ${e.focused})`);
    ok((await p.getByRole('tab').count()) === 0, 'Apprenants en échec : onglets non affichés');
    ok(
      (await e.box.textContent()).includes('Vérifiez votre connexion, puis réessayez.'),
      'Apprenants en échec : corps loading.errorBody',
    );
    ctl.fail.clear();
    await e.box.getByRole('button', { name: 'Réessayer' }).click();
    await p.getByRole('tab', { name: 'Tous les apprenants' }).waitFor();
    ok(
      (await p.locator('.load-error').count()) === 0,
      'Apprenants : « Réessayer » affiche le suivi et ses onglets',
    );
    await ctx.close();
  }

  // ===== n° 7 : Éditeur à 390 px en échec (Partager y redirige) =====
  for (const route of [`/demos/${DEMO}/edit`, `/demos/${DEMO}/share`]) {
    const { ctx, p, ctl } = await open(b, route, { fail: ['editor'], width: 390 });
    const e = await loadError(p, 'Impossible de charger l’éditeur');
    ok(e.ok, `${route} à 390 px en échec : LoadError (${e.head}, focus ${e.focused})`, 390);
    ok(
      (await p.getByRole('heading', { name: 'L’éditeur s’utilise sur ordinateur' }).count()) === 0,
      `${route} à 390 px en échec : pas d'avis « sur ordinateur »`,
      390,
    );
    ctl.fail.clear();
    await e.box.getByRole('button', { name: 'Réessayer' }).click();
    await p.getByRole('heading', { name: 'L’éditeur s’utilise sur ordinateur' }).waitFor();
    ok(true, `${route} à 390 px : « Réessayer » charge la démo, puis l'avis s'affiche`, 390);
    await ctx.close();
  }

  // ===== n° 8 : test de webhook, ligne de conseil selon le statut =====
  {
    const now = new Date().toISOString();
    const { ctx, p, ctl } = await open(b, '/settings/integrations/webhooks', {
      prepare: (s) => {
        s.tables.webhooks = [
          {
            id: 'wh-1',
            workspace_id: 'ws-1',
            url: 'https://hooks.acme.example/tutoclick',
            name: 'CRM interne',
            events: ['lead.created'],
            state: 'active',
            failures: 0,
            secret_hint: '3f9a',
            created_by: s.user.id,
            created_at: now,
            updated_at: now,
          },
        ];
        s.tables.webhook_deliveries = [];
      },
    });
    const CASES = [
      [{ status: 404, duration_ms: 210, error: 'HTTP 404' }, 'L’adresse ne répond pas.'],
      [{ status: 401, duration_ms: 120, error: 'HTTP 401' }, 'Votre outil refuse l’envoi.'],
      [{ status: 500, duration_ms: 90, error: 'HTTP 500' }, 'Votre outil a rencontré une erreur.'],
      [{ status: 0, duration_ms: 10000, error: 'Délai de 10 s dépassé' }, 'Pas de réponse en 10 s.'],
    ];
    for (const [result, advice] of CASES) {
      ctl.state.dispatchResult = result;
      await p.getByRole('button', { name: /Actions pour hooks\.acme\.example/ }).click();
      await p.getByRole('menuitem', { name: 'Envoyer un test' }).click();
      const toast = p
        .locator('.toast')
        .filter({ hasText: `HTTP ${result.status || '—'}` })
        .last();
      await toast.waitFor();
      const detail = (
        (await toast
          .locator('.toast-detail')
          .textContent()
          .catch(() => '')) || ''
      )
        .replace(/[\u00a0\u202f]/g, ' ')
        .trim();
      ok(
        detail.startsWith(advice),
        `Webhook : test ${result.status || 'sans réponse'}, conseil « ${detail} » sous le code`,
      );
      for (const x of await p.locator('.toast-close').all()) await x.click().catch(() => {});
      await p.waitForFunction(() => !document.querySelector('.toast'));
    }
    ctl.state.dispatchResult = null;
    await p.getByRole('button', { name: /Actions pour hooks\.acme\.example/ }).click();
    await p.getByRole('menuitem', { name: 'Envoyer un test' }).click();
    const good = p.locator('.toast').filter({ hasText: 'HTTP 200' });
    await good.waitFor();
    ok((await good.locator('.toast-detail').count()) === 0, 'Webhook : test réussi, aucune ligne de conseil');
    await ctx.close();
  }

  await b.close();
  console.log(failed ? `${failed} échec(s)` : 'tout est vert');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * Dates de l'app (docs/ux/specs/dates-en-gb.md, puis D5 du 12/12 : l'outil est en français seul). Navigateur
 * réglé en en-US (le pire cas), fuseau Europe/Paris. Même avec une préférence anglaise (`fd.locale=en`,
 * `profiles.locale=en`), l'app reste en français : « 1 décembre 2026 », « 17 nov., 14:32 » (24 h), champ de date
 * « 15 janv. 2027 », jamais de format américain. Les dates en-GB des démos en anglais sont vérifiées côté lecteur.
 * Usage : serveurs lancés (e2e/README.md), puis node e2e/dates-en-gb.e2e.cjs ; THEME=dark.
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jour } = require('./_dates.cjs');

const APP = process.env.APP_URL || 'http://localhost:5173';
const THEME = process.env.THEME === 'dark' ? 'dark' : 'light';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const US = /\b[A-Z][a-z]{2,8} \d{1,2}, \d{4}\b|\b\d{1,2}:\d{2}\s?(AM|PM)\b/;
let failed = 0;
const ok = (c, l) => {
  if (!c) failed++;
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l} (${THEME})`);
};
const norm = (s) => (s || '').replace(/[  ]/g, ' ');

// D5 : une préférence anglaise n'a plus d'effet, l'app affiche toujours les dates françaises.
/** Livraison du webhook : 14:32 à Paris. */
const LIVRAISON = '2026-11-17T13:32:00Z';
const E = {
  renew: '1er décembre 2026',
  log: `${jour(LIVRAISON)}, 14:32`,
  field: '15 janv. 2027',
  exp: 'Date d’expiration',
};

/** Page neuve, préférence de langue (profil et app) réglée sur `lang`, navigateur en en-US pour l'anglais. */
async function open(b, lang, route, prepare) {
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 900 },
    locale: lang === 'en' ? 'en-US' : 'fr-FR',
    timezoneId: 'Europe/Paris',
    colorScheme: THEME,
  });
  await ctx.addInitScript((l) => {
    try {
      localStorage.setItem('fd.locale', l);
    } catch {}
  }, lang);
  const p = await ctx.newPage();
  const s = seed();
  for (const rows of Object.values(s.tables))
    if (Array.isArray(rows)) for (const row of rows) if (row && 'locale' in row) row.locale = lang;
  prepare?.(s);
  await install(p, s);
  await p.goto(`${APP}/#${route}`);
  return { ctx, p, s };
}

(async () => {
  const b = await chromium.launch();
  for (const lang of ['en', 'fr']) {
    // ===== Paramètres › Assistance IA : renouvellement du quota =====
    {
      const { ctx, p } = await open(b, lang, '/settings/ai', (s) => {
        s.ai = { enabled: true };
      });
      const help = p.locator('.stg-help').filter({ hasText: E.renew });
      await help
        .first()
        .waitFor({ timeout: 15000 })
        .catch(() => {});
      const body = norm(await p.locator('main').innerText());
      ok(body.includes(E.renew) && !US.test(body), `${lang} · Assistance IA : renouvellement « ${E.renew} »`);
      await ctx.close();
    }

    // ===== Intégrations › détail du webhook : journal en 24 h =====
    {
      const at = LIVRAISON;
      const { ctx, p } = await open(b, lang, '/settings/integrations/wh-1', (s) => {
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
            created_at: at,
            updated_at: at,
          },
        ];
        s.tables.webhook_deliveries = [
          {
            id: 'd-1',
            workspace_id: 'ws-1',
            webhook_id: 'wh-1',
            event_id: 'e-1',
            event_type: 'lead.created',
            payload: { id: 'e-1', type: 'lead.created', created_at: at, data: {} },
            status: 'success',
            attempt: 1,
            next_attempt_at: at,
            response_status: 200,
            response_body: 'ok',
            duration_ms: 180,
            error: null,
            replay_of: null,
            created_at: at,
            finished_at: at,
          },
        ];
      });
      await p.locator('.l23-log tbody tr').first().waitFor({ timeout: 15000 });
      const body = norm(await p.locator('main').innerText());
      ok(body.includes(E.log) && !US.test(body), `${lang} · journal du webhook : « ${E.log} », jamais AM/PM`);
      await ctx.close();
    }

    // ===== Partager › Accès : champ de date (DateField) =====
    {
      const { ctx, p } = await open(b, lang, `/demos/${DEMO}/edit?share=acces`);
      // SH-01 : démo jamais publiée, l'expiration est repliée
      await p.locator('.shb-more').click();
      const toggle = p.getByLabel(E.exp, { exact: true });
      await toggle.waitFor({ timeout: 15000 });
      await toggle.check();
      await p.fill('#acc-exp-d', '15/01/2027');
      await p.keyboard.press('Tab');
      await p
        .waitForFunction(
          (want) => (document.querySelector('#acc-exp-d')?.value || '').replace(/[  ]/g, ' ') === want,
          E.field,
          { timeout: 5000 },
        )
        .catch(() => {});
      const v = norm(await p.inputValue('#acc-exp-d'));
      ok(v === E.field, `${lang} · Partager › Accès : champ de date « ${v} » (attendu « ${E.field} »)`);
      await ctx.close();
    }
  }
  await b.close();
  console.log(failed ? `${failed} échec(s)` : 'tout est vert');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

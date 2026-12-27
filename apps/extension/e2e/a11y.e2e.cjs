/**
 * Accessibilité de l'extension (spec ext-038, recette §8) : axe-core sans violation sérieuse ni critique, en clair
 * et en sombre, contre le faux Supabase :
 *  - popup : connexion, modes, vue de chaque mode, avertissement HTML, Réglages (liste « Cadre par défaut »
 *    ouverte), menu ⋯, Destination (Nouvelle démo, Ajouter à une démo), capture en cours et en pause,
 *    confirmation d'annulation, capture non envoyée et capture d'un autre compte, avec leur confirmation ;
 *  - barres de capture (captures d'écran, HTML, Sandbox, vidéo) : seule l'interface de l'extension est
 *    analysée, pas la page capturée ;
 *  - « Vérifier les données avant l'envoi » des captures d'écran, à 1 440 et 390 px.
 * Les vérifications HTML et vidéo ont déjà leur contrôle axe (html-verification, video-revue).
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { AxeBuilder } = require(
  require.resolve('@axe-core/playwright', { paths: [path.resolve(__dirname, '../../web')] }),
);

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
// Compte rendu par le faux serveur (partagé : remis au compte de départ à la fin)
const COMPTE_A = { id: '00000000-0000-0000-0000-0000000000aa', email: 'a@b.c' };
const compte = (u) => fetch('http://localhost:54400/__user', { method: 'POST', body: JSON.stringify(u) });

/** Violations sérieuses ou critiques, en une ligne lisible. */
async function axe(page, where, only) {
  let b = new AxeBuilder({ page });
  if (only) b = b.include(only);
  const r = await b.analyze();
  const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  ok(
    bad.length === 0,
    `${where} : axe sans violation sérieuse (${bad
      .map(
        (v) =>
          `${v.id} ${v.nodes
            .slice(0, 2)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
      )
      .join(' ; ')})`,
  );
}

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  for (const theme of ['light', 'dark']) {
    const t = theme === 'dark' ? 'sombre' : 'clair';
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      colorScheme: theme,
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const send = (p, m) => p.evaluate((m) => chrome.runtime.sendMessage(m), m);

    // ===== Popup =====
    const popup = await ctx.newPage();
    await popup.setViewportSize({ width: 360, height: 600 });
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await popup.waitForSelector('#login:not([hidden])');
    await axe(popup, `${t} · popup, connexion`);
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForSelector('#error:not([hidden])');
    await axe(popup, `${t} · popup, page impossible à capturer`);
    const page = await ctx.newPage();
    await page.goto('http://localhost:54400/page');
    await page.bringToFront();
    await popup.reload();
    await popup.waitForSelector('#modes .mode');
    await popup.waitForTimeout(300);
    await axe(popup, `${t} · popup, modes`);
    for (const m of ['clicks', 'html', 'video', 'sandbox']) {
      await popup.click(`#modes [data-mode="${m}"]`);
      await popup.waitForSelector('#mv-start');
      await popup.waitForTimeout(200);
      await axe(popup, `${t} · popup, vue du mode ${m}`);
      await popup.keyboard.press('Escape');
      await popup.waitForSelector('#modes .mode');
    }
    // Avertissement HTML : au premier « Démarrer » d'une capture HTML
    await popup.click('#modes [data-mode="html"]');
    await popup.click('#mv-start');
    await popup.waitForSelector('#notice:not([hidden])');
    await axe(popup, `${t} · popup, avertissement HTML`);
    await popup.keyboard.press('Escape');
    await popup.waitForSelector('#modes .mode');
    await popup.click('#settings-btn');
    await popup.waitForSelector('#settings:not([hidden])');
    await axe(popup, `${t} · popup, Réglages`);
    await popup.click('#settings-btn');
    // Recette UX 0.4.3 (EXT-043-06) : « Cadre par défaut » se règle dans la vue Captures d'écran
    await popup.click('#modes [data-mode="clicks"]');
    await popup.waitForSelector('#mv-prefs #frame');
    await axe(popup, `${t} · popup, vue Captures d’écran`);
    await popup.click('#frame');
    await popup.waitForTimeout(200);
    await axe(popup, `${t} · popup, vue Captures d’écran, liste « Cadre par défaut » ouverte`);
    await popup.keyboard.press('Escape');
    await popup.click('#mv-back');
    await popup.waitForSelector('#modes .mode');
    await popup.click('#more');
    await popup.waitForSelector('#more-menu:not([hidden])');
    await axe(popup, `${t} · popup, menu ⋯`);
    await popup.keyboard.press('Escape');
    await popup.click('#dest-change');
    await popup.waitForSelector('#dest:not([hidden])');
    await popup.waitForTimeout(300);
    await axe(popup, `${t} · popup, Destination`);
    await popup.click('#dest-kind [data-value=append]');
    await popup.waitForTimeout(400);
    await axe(popup, `${t} · popup, Destination, « Ajouter à une démo »`);

    // ===== Barres : une capture par mode, lancée par message (le popup ouvert en onglet n'a pas d'onglet actif) =====
    const CASES = [
      { key: 'captures d’écran', start: { mode: 'clicks' } },
      { key: 'HTML', start: { mode: 'html' }, kind: 'guided' },
      { key: 'Sandbox', start: { mode: 'html' }, kind: 'sandbox' },
      { key: 'vidéo', start: { mode: 'video', streamId: 'fd-e2e-faux-flux' } },
    ];
    for (const c of CASES) {
      const pg = await ctx.newPage();
      await pg.goto('http://localhost:54400/page');
      const tabId = await popup.evaluate(
        async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' })).at(-1).id,
      );
      await popup.evaluate(
        async (a) => {
          await chrome.storage.local.set({ 'fd.htmlKind': a.kind ?? null, 'fd.htmlNoticeOk': true });
          return chrome.runtime.sendMessage({
            type: 'fd:start',
            workspaceId: a.WS,
            title: 'Axe',
            tabId: a.tabId,
            ...a.start,
          });
        },
        { WS, tabId, start: c.start, kind: c.kind },
      );
      await pg.bringToFront();
      const found = await pg
        .waitForFunction(
          () =>
            [...document.querySelectorAll('[data-fd-ui]')].some((h) => h.shadowRoot?.querySelector('.bar')),
          null,
          { timeout: 20000 },
        )
        .then(
          () => true,
          () => false,
        );
      ok(found, `${t} · barre ${c.key} : affichée`);
      if (found) {
        await pg.waitForTimeout(c.kind ? 5000 : 1200);
        await axe(pg, `${t} · barre ${c.key}`, '[data-fd-ui]');
        if (c.start.mode === 'clicks') {
          // Une étape, puis le popup pendant la capture, en pause, et la confirmation d'annulation
          await pg.click('#go');
          await pg.waitForTimeout(2500);
          await axe(pg, `${t} · barre ${c.key}, carte « Étape capturée »`, '[data-fd-ui]');
          await popup.bringToFront();
          await popup.reload();
          await popup.waitForSelector('#recording:not([hidden])');
          await axe(popup, `${t} · popup, capture en cours`);
          await popup.click('#pause');
          await popup.waitForTimeout(400);
          await axe(popup, `${t} · popup, capture en pause`);
          await popup.click('#cancel');
          await popup.waitForSelector('#cancel-ask:not([hidden])');
          await axe(popup, `${t} · popup, « Annuler la capture ? »`);
          await popup.click('#cancel-no');
          await pg.bringToFront();
          await pg.waitForTimeout(300);
          await axe(pg, `${t} · barre ${c.key}, en pause`, '[data-fd-ui]');
          // Terminer : « Vérifier les données avant l'envoi »
          const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
          await send(popup, { type: 'fd:stop' });
          const review = await reviewP;
          await review.waitForSelector('#send:not([disabled])', { timeout: 30000 }).catch(() => {});
          for (const w of [1440, 390]) {
            await review.setViewportSize({ width: w, height: 900 });
            await review.waitForTimeout(400);
            await axe(review, `${t} · vérification des captures, ${w} px`);
          }
          await review.close();
          // 0.4.6 (C5) : la capture gardée, sa confirmation, puis la même vue par un autre compte
          await popup.bringToFront();
          await popup.reload();
          await popup.waitForSelector('#unsent:not([hidden])');
          await axe(popup, `${t} · popup, capture non envoyée`);
          await popup.click('#unsent-delete');
          await popup.waitForSelector('#unsent-ask:not([hidden])');
          await axe(popup, `${t} · popup, capture non envoyée, « Supprimer cette capture ? »`);
          await popup.click('#unsent-keep');
          await popup.click('#more');
          await popup.click('#logout');
          await popup.waitForSelector('#login:not([hidden])');
          await compte({ id: '99999999-9999-4999-8999-999999999999', email: 'b@acme.example' });
          await popup
            .locator('#login-other:visible')
            .click({ timeout: 3000 })
            .catch(() => undefined);
          await popup.fill('#email', 'b@acme.example');
          await popup.fill('#password', 'x');
          await popup.click('button[form=login]');
          await popup.waitForSelector('#unsent-switch:not([hidden])');
          await axe(popup, `${t} · popup, capture d’un autre compte`);
          await popup.click('#unsent-delete');
          await popup.waitForSelector('#unsent-ask:not([hidden])');
          await axe(popup, `${t} · popup, capture d’un autre compte, « Supprimer cette capture ? »`);
          await popup.click('#unsent-keep');
          // Retour au compte de départ par « Changer de compte », puis la capture est supprimée
          await popup.click('#unsent-switch');
          await popup.waitForSelector('#login:not([hidden])');
          await compte(COMPTE_A);
          await popup
            .locator('#login-other:visible')
            .click({ timeout: 3000 })
            .catch(() => undefined);
          await popup.fill('#email', 'a@b.c');
          await popup.fill('#password', 'x');
          await popup.click('button[form=login]');
          await popup.waitForSelector('#unsent-resume:not([hidden])');
          await popup.click('#unsent-delete');
          await popup.click('#unsent-yes');
          await popup.waitForSelector('#unsent', { state: 'hidden' });
        }
      }
      await send(popup, { type: 'fd:cancel' });
      await pg.close();
      await popup.waitForTimeout(500);
    }
    await ctx.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() =>
    compte(COMPTE_A)
      .catch(() => undefined)
      .then(() => process.exit(process.exitCode ?? 0)),
  );

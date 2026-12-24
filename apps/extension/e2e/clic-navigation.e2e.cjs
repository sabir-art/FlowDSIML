/**
 * Captures d'écran : un clic sur un lien qui change de page ne se perd jamais en silence (r109, constat 1),
 * contre le faux Supabase.
 *  1. Appui normal (120 ms) sur le lien : l'étape est capturée avant le changement de page, avec l'image et
 *     l'adresse de la page de départ ; aucun avertissement sur la page suivante.
 *  2. Appui instantané (0 ms : script, « tap » très bref) : la page part avant la capture. Soit l'étape est
 *     quand même capturée, soit la barre de la page suivante le dit : « La dernière étape n'a pas été
 *     capturée », « Refaites le clic. », annoncé (role=status). Jamais ni l'un ni l'autre.
 *     La carte porte l'icône circle-alert et reste jusqu'à « Compris » (ou la prochaine étape capturée).
 *  3. Le signalement ne s'affiche qu'une fois : il a disparu après un rechargement.
 *  4. Un clic sans changement de page reste capturé, sans avertissement.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const SHOTS = process.env.SHOTS_DIR;
const WS = '11111111-1111-1111-1111-111111111111';
const MISSED = 'La dernière étape n’a pas été capturée';

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const open = async () => {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto('http://localhost:54400/page');
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    const tabId = await popup.evaluate(
      async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
    );
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Clic', tabId: a.tabId }),
      { WS, tabId },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]');
    await page.waitForTimeout(800);
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    /** Captures gardées dans le navigateur (adresse et libellé de chacune). */
    const kept = () =>
      popup.evaluate(async () => {
        const out = [];
        for (const d of await indexedDB.databases()) {
          const db = await new Promise((r) => {
            const q = indexedDB.open(d.name);
            q.onsuccess = () => r(q.result);
          });
          for (const name of db.objectStoreNames) {
            const rows = await new Promise((r) => {
              const q = db.transaction(name).objectStore(name).getAll();
              q.onsuccess = () => r(q.result);
            });
            for (const row of rows) if (row?.image) out.push({ url: row.url, label: row.label });
          }
        }
        return out;
      });
    /** Carte de la barre (titre, ligne, rôle), ou null si elle n'est pas affichée. */
    const card = () =>
      page.evaluate(() => {
        const root = [...document.querySelectorAll('[data-fd-ui]')]
          .map((h) => h.shadowRoot)
          .find((r) => r?.querySelector('.bar'));
        const c = root?.querySelector('.card');
        if (!c || c.hidden) return null;
        return {
          title: c.querySelector('b').textContent.trim(),
          sub: c.querySelector('small').textContent.trim(),
          role: c.getAttribute('role'),
          // Recette UX du lot 8 : un raté porte l'icône circle-alert, en couleur d'avertissement
          alertIcon: !!c.querySelector('.th.warn svg.lucide-circle-alert'),
          button: c.querySelector('button')?.textContent.trim(),
        };
      });
    /** Appui de `hold` ms sur le lien « Suivant », puis arrivée sur la page 2 et délai de vérification. */
    const pressLink = async (hold) => {
      const b = await page.locator('a[href="/page2"]').boundingBox();
      await page.mouse.move(b.x + 5, b.y + 5);
      await page.mouse.down();
      if (hold) await page.waitForTimeout(hold);
      await page.mouse.up();
      await page.waitForURL('**/page2');
      await page.waitForSelector('[data-fd-ui]');
      await page.waitForTimeout(2600);
    };
    return { ctx, page, status, kept, card, pressLink };
  };

  // 1. Appui normal
  let t = await open();
  await t.pressLink(120);
  let st = await t.status();
  let caps = await t.kept();
  let c = await t.card();
  ok(
    st.steps === 1 && caps.length === 1 && caps[0].url.endsWith('/page') && caps[0].label === 'Suivant',
    `appui de 120 ms sur un lien : étape capturée sur la page de départ (${st.steps} étape, ${JSON.stringify(caps)})`,
  );
  ok(
    c?.title !== MISSED && !st.missed,
    `appui de 120 ms : aucun avertissement sur la page suivante (${JSON.stringify(c)})`,
  );
  await t.ctx.close();

  // 2. Appui instantané
  t = await open();
  await t.pressLink(0);
  st = await t.status();
  caps = await t.kept();
  c = await t.card();
  const captured = st.steps === 1 && caps.length === 1 && caps[0].url.endsWith('/page');
  const told =
    st.steps === 0 && c?.title === MISSED && c?.sub === 'Refaites le clic.' && c?.role === 'status';
  ok(
    captured !== told,
    `appui de 0 ms : étape capturée, ou signalée sur la page suivante, jamais perdue en silence (${captured ? 'capturée' : told ? 'signalée' : 'PERDUE'} ; ${st.steps} étape ; carte ${JSON.stringify(c)})`,
  );
  if (SHOTS) await t.page.screenshot({ path: `${SHOTS}/etape-non-capturee.png` });
  ok(!st.missed, `appui de 0 ms : le signalement est effacé une fois affiché (${JSON.stringify(st.missed)})`);
  if (told) {
    ok(
      c.alertIcon && c.button === 'Compris',
      `carte « étape non capturée » : icône circle-alert d’avertissement, bouton « Compris » (${JSON.stringify(c)})`,
    );
    // Un raté ne disparaît pas tout seul : encore là après 9 s (elle partait à 8 s), puis « Compris » la ferme
    await t.page.waitForTimeout(9000);
    const still = await t.card();
    await t.page.locator('.card button.undo').click();
    await t.page.waitForTimeout(300);
    ok(
      still?.title === MISSED && (await t.card()) === null,
      `carte « étape non capturée » : encore affichée après 9 s, fermée par « Compris » (${JSON.stringify(still)})`,
    );
  }

  // 3. Une seule fois
  await t.page.reload();
  await t.page.waitForSelector('[data-fd-ui]');
  await t.page.waitForTimeout(2600);
  c = await t.card();
  ok(c?.title !== MISSED, `après rechargement : le signalement ne revient pas (${JSON.stringify(c)})`);

  // 4. Clic sans changement de page
  await t.page.goto('http://localhost:54400/page');
  await t.page.waitForSelector('[data-fd-ui]');
  await t.page.waitForTimeout(800);
  const before = (await t.status()).steps;
  await t.page.click('#go');
  await t.page.waitForTimeout(2600);
  st = await t.status();
  c = await t.card();
  ok(
    st.steps === before + 1 && c?.title !== MISSED && !st.missed,
    `clic sans changement de page : étape capturée, aucun avertissement (${st.steps} étapes, ${JSON.stringify(c)})`,
  );
  await t.ctx.close();
})();

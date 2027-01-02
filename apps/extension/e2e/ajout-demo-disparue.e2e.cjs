/**
 * Ajout à une démo qui a disparu entre-temps (mesuré par le dev sur une vraie base) :
 *  - démo dans la corbeille : la base ACCEPTE l'étape sans erreur, la personne croirait son ajout réussi ;
 *  - démo effacée : la base répond P0001 « introuvable », et le stockage accepte quand même les images.
 * L'extension lit donc la démo avant l'envoi. Attendu, dans les deux cas :
 *  1. « Cette démo n'existe plus… vos captures restent dans ce navigateur », pas « Réessayez » ;
 *  2. rien n'est déposé : ni image, ni étape, ni page ;
 *  3. les captures sont toujours là ;
 *  4. la démo revenue, le même bouton envoie.
 * Captures d'écran et copie HTML. Contre le faux Supabase. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const MOCK = 'http://localhost:54400';
const WS = '11111111-1111-1111-1111-111111111111';
const DEMO = { id: '55555555-5555-4555-8555-555555555555', title: 'Créer une facture' };
const GONE =
  /^Cette démo n’existe plus, ou vous ne pouvez plus la modifier\. Rien n’a été envoyé\u00a0: vos captures restent dans ce navigateur\.$/;
const etat = (state) => fetch(`${MOCK}/__demo-state`, { method: 'POST', body: JSON.stringify({ state }) });
const journal = async () => (await fetch(`${MOCK}/__log`)).json();
/** Écritures parties vers le serveur : images, pages, étapes, bulles. */
const ecritures = (log) =>
  log.filter(
    (r) =>
      r.m !== 'GET' &&
      r.m !== 'OPTIONS' &&
      /\/storage\/v1\/object|\/rest\/v1\/(steps|hotspots|demos)|\/functions\/v1\/html-ingest/.test(r.u),
  );

async function ouvrir() {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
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
  await page.goto(`${MOCK}/page`);
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, MOCK);
  return { ctx, page, popup, tabId };
}

(async () => {
  // ===== Captures d'écran =====
  for (const state of ['trashed', 'gone']) {
    const nom = state === 'trashed' ? 'démo dans la corbeille' : 'démo effacée';
    await etat(null);
    const { ctx, page, popup, tabId } = await ouvrir();
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Page test',
          tabId: a.tabId,
          appendDemo: a.DEMO,
        }),
      { WS, tabId, DEMO },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]');
    await page.waitForTimeout(800);
    await page.click('#go');
    await page.waitForTimeout(2500);
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#state.is-done');
    // La démo disparaît pendant la vérification
    await etat(state);
    const debut = (await journal()).length;
    await review.click('#send');
    await review.waitForSelector('#send-err:not([hidden])', { timeout: 20000 }).catch(() => undefined);
    const dit = (
      await review
        .locator('#send-err > span')
        .innerText()
        .catch(() => '')
    ).trim();
    ok(
      GONE.test(dit),
      `captures · ${nom} : « Cette démo n’existe plus… vos captures restent dans ce navigateur » (${dit || review.url()})`,
    );
    const parti = ecritures((await journal()).slice(debut));
    ok(
      parti.length === 0,
      `captures · ${nom} : rien n’est déposé, ni image ni étape (${parti.map((r) => `${r.m} ${r.u.slice(0, 40)}`).join(', ') || 'aucune écriture'})`,
    );
    const gardees = await popup.evaluate(
      () =>
        new Promise((res) => {
          const open = indexedDB.open('fd-pending');
          open.onsuccess = () => {
            const db = open.result;
            const name = [...db.objectStoreNames][0];
            const q = db.transaction(name).objectStore(name).count();
            q.onsuccess = () => res(q.result);
          };
          open.onerror = () => res(-1);
        }),
    );
    ok(gardees === 1, `captures · ${nom} : la capture est toujours là (${gardees})`);
    if (state === 'gone') {
      // La démo revenue (corbeille vidée par erreur, droits rendus) : le même bouton envoie
      await etat(null);
      const nav = review.waitForURL(/\/demos\//, { timeout: 30000 }).catch(() => undefined);
      await review.click('#send');
      await nav;
      const fait = ecritures((await journal()).slice(debut));
      ok(
        fait.some((r) => /\/rest\/v1\/steps/.test(r.u)) && /\/demos\//.test(review.url()),
        `captures · démo revenue : « Envoyer » reprend et l’étape part (${fait.length} écritures)`,
      );
    }
    await ctx.close();
  }

  // ===== Copie HTML =====
  {
    await etat(null);
    const { ctx, page, popup, tabId } = await ouvrir();
    await popup.evaluate(
      async (a) => {
        await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
        return chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Page test',
          tabId: a.tabId,
          mode: 'html',
          appendDemo: a.DEMO,
        });
      },
      { WS, tabId, DEMO },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]');
    await page.waitForTimeout(5000);
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#send:not([disabled])');
    await etat('trashed');
    const debut = (await journal()).length;
    await review.click('#send');
    await review
      .waitForFunction(() => /n’existe plus|échoué/.test(document.body.innerText), null, { timeout: 20000 })
      .catch(() => undefined);
    const corps = (
      await review
        .locator('body')
        .innerText()
        .catch(() => '')
    ).replace(/\s+/g, ' ');
    ok(
      /Cette démo n’existe plus, ou vous ne pouvez plus la modifier\. Rien n’a été envoyé : vos captures restent dans ce navigateur\./.test(
        corps,
      ) && !/L’envoi a échoué/.test(corps),
      `HTML · démo dans la corbeille : « Cette démo n’existe plus… », pas « L’envoi a échoué. Réessayez. » (${/\/demos\//.test(review.url()) ? 'ouvre la démo' : (corps.match(/(Cette démo n’existe plus|L’envoi a échoué)[^.]*\./)?.[0] ?? 'aucun message')})`,
    );
    const parti = ecritures((await journal()).slice(debut));
    ok(
      parti.length === 0,
      `HTML · démo dans la corbeille : rien n’est déposé, ni page ni étape (${parti.map((r) => `${r.m} ${r.u.slice(0, 40)}`).join(', ') || 'aucune écriture'})`,
    );
    await ctx.close();
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  // Le faux serveur est partagé : la démo y existe de nouveau
  .finally(() =>
    etat(null)
      .catch(() => undefined)
      .then(() => process.exit(process.exitCode ?? 0)),
  );

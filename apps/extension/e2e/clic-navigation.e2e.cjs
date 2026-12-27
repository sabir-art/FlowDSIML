/**
 * Captures d'écran : un clic sur un lien qui change de page ne se perd jamais en silence (r109, constat 1),
 * contre le faux Supabase.
 *  1. Appui normal (120 ms) sur le lien : l'étape est capturée avant le changement de page, avec l'image et
 *     l'adresse de la page de départ ; aucun avertissement sur la page suivante.
 *  2. Appui instantané (0 ms : script, « tap » très bref) : la page part avant la capture. Soit l'étape est
 *     quand même capturée, soit la barre de la page suivante le dit : « La dernière étape n'a pas été
 *     capturée », « La page a changé avant l'image. Revenez à la page précédente et refaites le clic. », l'adresse
 *     de la page quittée, annoncé (role=status). Jamais ni l'un ni l'autre.
 *     La carte porte l'icône circle-alert et reste jusqu'à « Compris » (ou la prochaine étape capturée).
 *  3. Le signalement ne s'affiche qu'une fois : il a disparu après un rechargement.
 *  4. Un clic sans changement de page reste capturé, sans avertissement.
 *  5. Série d'appuis brefs sur des liens (site à deux pages de couleurs différentes) : une étape gardée porte
 *     toujours l'image de la page où le clic a eu lieu, jamais celle de la page suivante ; une capture prise trop
 *     tard est abandonnée et signalée.
 *  6. Un clic sur un bouton puis, aussitôt, sur un lien : deux étapes (la seconde n'attend plus son tour).
 *  7. Application à page unique : un lien qui change l'adresse sans recharger la page garde son étape, même sur
 *     une page plus haute que la fenêtre (régression de la 0.4.7).
 * Dans les cas 5 et 7, aucun clic n'est perdu en silence : une étape, ou la carte « non capturée ».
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
  const open = async (depart = 'http://localhost:54400/page') => {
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
    await page.goto(depart);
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
    const tabId = await popup.evaluate(
      async (o) => (await chrome.tabs.query({ url: `${o}/*` }))[0].id,
      new URL(depart).origin,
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
          // A1 : adresse de la page quittée, sous le texte
          note: c.querySelector('.nt')?.textContent.trim() ?? '',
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
    /** Captures gardées : page du clic et page visible sur l'image (fond rouge : A, bleu : B). */
    const images = () =>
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
            for (const row of rows) {
              if (!row?.image) continue;
              const bmp = await createImageBitmap(row.image);
              const c = new OffscreenCanvas(4, 4);
              const g = c.getContext('2d');
              g.drawImage(bmp, 0, 0, 20, 20, 0, 0, 4, 4);
              const p = g.getImageData(1, 1, 1, 1).data;
              out.push({
                n: row.order,
                page: new URL(row.url).pathname === '/b' ? 'B' : 'A',
                image: p[0] > 200 ? 'A' : p[2] > 200 ? 'B' : '?',
              });
            }
          }
        }
        return out.sort((a, b) => a.n - b.n);
      });
    return { ctx, page, status, kept, card, pressLink, images };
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
    st.steps === 0 &&
    c?.title === MISSED &&
    // A1 : la page a changé avant l'image, la carte dit où revenir
    c?.sub === 'La page a changé avant l’image. Revenez à la page précédente et refaites le clic.' &&
    c?.note === 'localhost:54400/page' &&
    c?.role === 'status';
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

  // 5. Appuis brefs en série : jamais l'image d'une autre page
  const pg = (nom, couleur, vers) =>
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${nom}</title></head><body style="margin:0;padding:24px;background:${couleur}"><h1>${nom}</h1><a id="l" href="${vers}">Suivant</a></body></html>`;
  const site = require('http').createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(new URL(q.url, 'http://x').pathname === '/b' ? pg('B', '#0000ff', '/a') : pg('A', '#ff0000', '/b'));
  });
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  t = await open(`${SITE}/a`);
  // Pour chaque clic : l'étape est gardée, ou la carte « non capturée » le dit sur la page d'arrivée
  const suivi = [];
  for (const appui of [0, 30, 60, 90, 60, 30, 0, 90]) {
    const depart = t.page.url();
    const avant = (await t.status()).steps;
    await t.page.click('#l', { delay: appui });
    await t.page.waitForURL((u) => u.href !== depart);
    await t.page.waitForSelector('[data-fd-ui]');
    await t.page.waitForTimeout(2600);
    suivi.push({
      appui,
      prise: (await t.status()).steps > avant,
      dite: (await t.card())?.title === MISSED,
    });
  }
  ok(
    suivi.every((x) => x.prise || x.dite),
    `appuis brefs en série : aucun clic perdu en silence, chaque clic donne une étape ou la carte « non capturée » (${suivi.map((x) => `${x.appui} ms : ${x.prise ? 'étape' : x.dite ? 'carte' : 'RIEN'}`).join(' ; ')})`,
  );
  // Les captures en attente ont fini (ou ont été abandonnées)
  await t.page.waitForTimeout(9000);
  const images = await t.images();
  st = await t.status();
  ok(
    images.length === st.steps && images.every((i) => i.page === i.image),
    `appuis brefs en série : chaque étape gardée porte l’image de sa page (${st.steps} étapes sur 8 clics : ${images.map((i) => `${i.page}→${i.image}`).join(' ')})`,
  );
  await t.ctx.close();
  site.close();

  // 6. Un bouton puis, aussitôt, un lien : deux étapes, chacune sur sa page
  t = await open();
  await t.page.click('#go', { delay: 90 });
  await t.page.waitForTimeout(120);
  await t.pressLink(110);
  st = await t.status();
  caps = await t.kept();
  ok(
    st.steps === 2 && caps.length === 2 && caps.every((k) => k.url.endsWith('/page')) && !st.missed,
    `un bouton puis un lien 0,2 s après : deux étapes, prises sur la page de départ (${st.steps} étapes, ${JSON.stringify(caps.map((k) => k.label))})`,
  );
  await t.ctx.close();

  // 7. Application à page unique : le lien change l'adresse sans recharger la page (history.pushState). L'image
  // est prise sur la vue de départ, pendant l'appui : l'étape est gardée, comme pour tout autre clic. La page est
  // longue : l'image de la page entière, prise après le relâchement, peut manquer, jamais l'étape (régression du
  // 25/12 : sur une page longue, l'étape était abandonnée parce que l'adresse avait changé pendant cette seconde image)
  const spa = require('http').createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Appli</title></head>
      <body style="margin:0;padding:24px;background:#ff0000"><h1 id="vue">Accueil</h1>
      <a id="l" href="/taches">Tâches</a> <a id="m" href="/clients">Clients</a>
      ${Array.from({ length: 300 }, (_, i) => `<p>Ligne ${i} <button>Action ${i}</button></p>`).join('')}
      <script>
        for (const a of document.querySelectorAll('a')) a.addEventListener('click', (e) => {
          e.preventDefault();
          history.pushState({}, '', a.getAttribute('href'));
          document.getElementById('vue').textContent = a.textContent;
          document.body.style.background = '#0000ff';
        });
      </script></body></html>`);
  });
  await new Promise((r) => spa.listen(0, r));
  const APPLI = `http://localhost:${spa.address().port}`;
  t = await open(`${APPLI}/`);
  await t.page.click('#l', { delay: 120 });
  await t.page.waitForURL('**/taches');
  await t.page.waitForTimeout(2600);
  st = await t.status();
  let vues = await t.images();
  c = await t.card();
  ok(
    st.steps === 1 && vues.length === 1 && vues[0].image === 'A' && c?.title !== MISSED,
    `application à page unique, lien de menu (appui de 120 ms) : étape gardée, image de la vue de départ, aucun avertissement (${st.steps} étape, ${JSON.stringify(vues)}, carte ${JSON.stringify(c?.title ?? null)})`,
  );
  await t.page.click('#m', { delay: 120 });
  await t.page.waitForURL('**/clients');
  await t.page.waitForTimeout(2600);
  st = await t.status();
  ok(st.steps === 2, `second lien de menu, depuis la vue suivante : étape gardée aussi (${st.steps} étapes)`);
  // Appui instantané sur un lien de menu : l'image peut arriver trop tard. Étape gardée ou carte, jamais rien
  await t.page.click('#l', { delay: 0 });
  await t.page.waitForURL('**/taches');
  await t.page.waitForTimeout(2600);
  st = await t.status();
  c = await t.card();
  vues = await t.images();
  ok(
    (st.steps === 3 || c?.title === MISSED) && vues.every((v) => v.image !== '?'),
    `application à page unique, appui instantané : étape gardée ou carte « non capturée », jamais perdu en silence (${st.steps} étapes, carte ${JSON.stringify(c?.title ?? null)})`,
  );
  await t.ctx.close();
  spa.close();
})();

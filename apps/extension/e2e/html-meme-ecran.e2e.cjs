/**
 * Lot 15 (spec UX P2) : en HTML et en Sandbox, une étape est un écran copié, pas un clic. Sur une
 * documentation à onglets, cinq clics ne donnaient qu'une page, sans que la barre dise pourquoi.
 *  1. La note de la barre dit « Chaque nouvel écran devient une étape ».
 *  2. Au premier clic qui change la page sans créer d'étape, une bulle l'explique (icône info, « Même écran :
 *     rien de nouveau à copier. », « Utilisez « Ajouter cette page » pour garder cet état. »), 6 s.
 *  3. Aux clics suivants, la bulle ne revient pas : une seule fois par capture. Le compteur reste à « 1 page ».
 *  4. À la capture suivante, elle peut revenir.
 * Le test sert lui-même son site (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
const SHOTS = process.env.SHOTS_DIR;
/** Site fictif : des « onglets » sans rôle, qui changent une ligne de la page. */
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Installation</title></head>
<body style="font-family:sans-serif;padding:24px"><h1>Installation</h1>
<p>${Array.from({ length: 30 }, () => 'Texte de la documentation.').join(' ')}</p>
<p>${['npm', 'pnpm', 'yarn', 'bun', 'deno'].map((n) => `<button class="o" data-n="${n}" style="font-size:16px;padding:8px">${n}</button>`).join(' ')}</p>
<pre id="cmd" style="padding:8px;background:#eee">npm install outil</pre>
<script>
  for (const b of document.querySelectorAll('.o'))
    b.addEventListener('click', () => (document.getElementById('cmd').textContent = b.dataset.n + ' install outil'));
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE);
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/doc`);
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
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  const start = () =>
    popup.evaluate(
      async (a) => {
        await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
        return chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Installation',
          tabId: a.tabId,
          mode: 'html',
        });
      },
      { WS, tabId },
    );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  /** Barre HTML : note, compteur, bulle affichée (texte, icône, rôle). */
  const vue = () =>
    page.evaluate(() => {
      const h = [...document.querySelectorAll('[data-fd-ui]')].find((x) =>
        x.shadowRoot?.querySelector('.bar'),
      );
      const r = h?.shadowRoot;
      const t = r?.querySelector('.toast');
      return {
        note: r?.querySelector('.mnote')?.textContent.trim() ?? '',
        compte: r?.querySelector('.pill')?.textContent.trim() ?? '',
        bulle: t && !t.hidden ? t.textContent.replace(/\s+/g, ' ').trim() : '',
        icone: !!t?.querySelector('svg'),
        role: t?.getAttribute('role') ?? '',
        carte: (() => {
          const c = r?.querySelector('.card');
          return c && !c.hidden ? c.textContent.replace(/\s+/g, ' ').trim() : '';
        })(),
      };
    });
  const MEME = /Même écran\s: rien de nouveau à copier\./;
  const demarrer = async () => {
    await start();
    await page.bringToFront();
    await until(async () => ((await status()).steps ?? 0) >= 1, 15000);
    // « Prête » s'efface avant le premier clic
    await until(async () => (await vue()).bulle === '', 8000);
  };
  await demarrer();
  let v = await vue();
  ok(
    v.note === 'Chaque nouvel écran devient une étape' && v.compte === '1 page',
    `la note de la barre dit « Chaque nouvel écran devient une étape » (« ${v.note} », « ${v.compte} »)`,
  );
  const boutons = page.locator('.o');
  await boutons.nth(1).click({ delay: 120 });
  const vu = await until(async () => MEME.test((await vue()).bulle), 6000);
  v = await vue();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/html-meme-ecran.png` });
  ok(
    vu &&
      /Utilisez « Ajouter cette page » pour garder cet état\./.test(v.bulle) &&
      v.icone &&
      v.role === 'status',
    `premier clic sans nouvelle page : la bulle l’explique, icône info, annonce polie (« ${v.bulle} »)`,
  );
  ok(!/n’a rien changé/.test(v.carte), `pas de carte « Ce clic n’a rien changé » en plus (« ${v.carte} »)`);
  const parti = await until(async () => !MEME.test((await vue()).bulle), 8000);
  ok(parti, 'la bulle s’efface seule (6 s)');
  let revue = false;
  for (const i of [2, 3, 4, 0]) {
    await boutons.nth(i).click({ delay: 120 });
    if (await until(async () => MEME.test((await vue()).bulle), 2500)) revue = true;
  }
  v = await vue();
  ok(
    !revue && v.compte === '1 page' && (await status()).steps === 1,
    `4 autres clics : la bulle ne revient pas, le compteur reste à « 1 page » (« ${v.compte} »)`,
  );
  // Capture suivante : la bulle peut revenir
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
  await page.waitForTimeout(800);
  await demarrer();
  await boutons.nth(1).click({ delay: 120 });
  ok(
    await until(async () => MEME.test((await vue()).bulle), 6000),
    'à la capture suivante, la bulle revient au premier clic sans nouvelle page',
  );
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

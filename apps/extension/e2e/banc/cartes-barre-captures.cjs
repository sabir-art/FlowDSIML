/**
 * Banc de recette UX : les cartes de la barre de capture, avec et sans vraie vignette (règle PNC-01 : sans image,
 * l'icône est seule, jamais dans un bloc gris vide). Six cartes, barre entière puis barre réduite, en clair et en
 * sombre : une image par cas (bas de la page). Site fictif servi par le banc.
 *   1. étape capturée avec sa vignette (captures d'écran), pour comparer ;
 *   2. réussite « toutes les étapes sont capturées » (capture guidée) ;
 *   3. alerte « étape non capturée » ;
 *   4. étape HTML capturée (pas d'image : icône de code) ;
 *   5. information « Ce clic n'a rien changé » (HTML) ;
 *   6. alerte « étape non capturée » quand la page a changé avant l'image (A1), avec l'adresse où revenir.
 * Hors CI : ce sont des images à regarder. Les cartes elles-mêmes sont contrôlées par clic-navigation, guided et
 * html-meme-ecran.
 * Usage : node e2e/banc/cartes-barre-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé ; le dossier
 * reste hors du dépôt).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const OUT = process.argv[2];
if (!OUT) throw new Error('Usage : node e2e/banc/cartes-barre-captures.cjs DOSSIER');
fs.mkdirSync(OUT, { recursive: true });
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (titre, corps) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title></head><body style="font-family:sans-serif;padding:24px"><h1>${titre}</h1>${corps}</body></html>`;
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  res.writeHead(200, { 'content-type': 'text/html' });
  if (u.pathname === '/suite') return res.end(page('Suite', '<p id="suite">Deuxième page.</p>'));
  res.end(
    page(
      'Accueil',
      '<p>Bienvenue.</p><button id="un" type="button">Premier bouton</button> ' +
        '<button id="deux" type="button">Second bouton</button> ' +
        // Un clic qui ne change rien à la page (carte d'information en HTML)
        '<button id="rien" type="button">Sans effet</button> <a id="vers-suite" href="/suite">Suite</a>',
    ),
  );
});

/** Attend la carte dont le titre contient `texte`, puis photographie le bas de la page. */
async function photo(tab, texte, fichier) {
  await tab.waitForFunction(
    (t) =>
      [...document.querySelectorAll('[data-fd-ui]')].some((h) =>
        (h.shadowRoot?.querySelector('.card:not([hidden]) b')?.textContent ?? '').includes(t),
      ),
    texte,
    { timeout: 20000 },
  );
  await pause(400);
  await tab.screenshot({ path: fichier, clip: { x: 0, y: 500, width: 1280, height: 300 } });
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  for (const theme of ['light', 'dark'])
    for (const barre of ['entiere', 'reduite'])
      for (const mode of ['ecran', 'html']) {
        const ctx = await chromium.launchPersistentContext(
          fs.mkdtempSync(path.join(os.tmpdir(), 'fd-shots-')),
          {
            headless: true,
            locale: 'fr-FR',
            channel: 'chromium',
            colorScheme: theme,
            viewport: { width: 1280, height: 800 },
            args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
          },
        );
        let [sw] = ctx.serviceWorkers();
        if (!sw) sw = await ctx.waitForEvent('serviceworker');
        const extId = sw.url().split('/')[2];
        const tab = await ctx.newPage();
        await tab.goto(`${SITE}/`);
        const popup = await ctx.newPage();
        await popup.goto(`chrome-extension://${extId}/popup.html`);
        await popup.evaluate((t) => chrome.storage.local.set({ 'fd.appearance': t }), theme);
        await popup
          .locator('#login-other:visible')
          .click({ timeout: 3000 })
          .catch(() => undefined);
        await popup.fill('#email', 'a@b.c');
        await popup.fill('#password', 'x');
        await popup.click('button[form=login]');
        await popup.waitForSelector('#setup:not([hidden])');
        const tabId = await popup.evaluate(
          async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id,
          SITE,
        );
        await popup.evaluate(
          async (a) => {
            await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
            return chrome.runtime.sendMessage({
              type: 'fd:start',
              workspaceId: a.WS,
              title: 'Cartes',
              tabId: a.tabId,
              ...(a.mode === 'html'
                ? { mode: 'html' }
                : {
                    // Capture guidée de deux étapes : la seconde affiche la carte de réussite
                    fill: {
                      demoId: '33333333-3333-3333-3333-333333333333',
                      title: 'Prise en main',
                      steps: [
                        { id: 's-a', title: 'Premier bouton' },
                        { id: 's-b', title: 'Second bouton' },
                      ],
                    },
                  }),
            });
          },
          { WS, tabId, mode },
        );
        await tab.bringToFront();
        await tab.waitForSelector('[data-fd-ui]');
        await pause(1500);
        if (barre === 'reduite') {
          await tab.getByRole('button', { name: 'Réduire la barre' }).click();
          await pause(400);
        }
        const nom = (n, quoi) => `${OUT}/${theme}-${barre}-${n}-${quoi}.png`;
        if (mode === 'ecran') {
          await tab.click('#un');
          await photo(tab, 'capturée', nom(1, 'etape-avec-vignette'));
          await pause(2500);
          await tab.click('#deux');
          await photo(tab, 'Toutes', nom(2, 'reussite'));
          // Étape non capturée : un clic annoncé dont la capture n'arrive pas, puis la page change
          await popup.evaluate(() =>
            chrome.runtime.sendMessage({ type: 'fd:click-intent', id: 'banc-clic' }),
          );
          await pause(1500);
          await tab.goto(`${SITE}/suite`);
          await photo(tab, 'pas été capturée', nom(3, 'alerte-etape-non-capturee'));
          // A1 : la page a changé avant l'image (clic sur un lien) : la carte dit où revenir
          await tab.getByRole('button', { name: 'Compris' }).click();
          await popup.evaluate(
            (u) => chrome.runtime.sendMessage({ type: 'fd:click-intent', id: 'banc-lien', url: u }),
            `${SITE}/`,
          );
          await pause(1500);
          await tab.reload();
          await photo(tab, 'pas été capturée', nom(6, 'alerte-page-changee'));
        } else {
          await tab.click('#rien');
          await photo(tab, 'rien changé', nom(5, 'information'));
          await tab.click('#vers-suite', { noWaitAfter: true });
          await tab.locator('#suite').waitFor();
          await photo(tab, 'capturée', nom(4, 'etape-html'));
        }
        await ctx.close();
      }
  site.close();
  console.log('captures :', fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

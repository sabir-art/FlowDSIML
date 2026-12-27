/**
 * Mesure, sans verdict : ce que la détection des données personnelles repère sur un fil de messages (essais du
 * 27/12 : sur un vrai fil public, noms et identifiants de vraies personnes, 0 donnée repérée). Le fil est fictif,
 * servi par ce banc : noms, identifiants, adresses e-mail et numéros inventés. Aucun correctif ici : des chiffres.
 *  - « Page interactive » : valeurs encore lisibles dans la copie de la page, par famille ;
 *  - captures d'écran : nombre de zones proposées au flou sur la capture du fil.
 * HORS CI (il ne rend pas vert ou rouge). Prérequis : node e2e/mock-supabase.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/fil-donnees.cjs
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const WS = '11111111-1111-1111-1111-111111111111';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');

// ───────────────────────── Fil fictif ─────────────────────────
const AUTEURS = [
  ['Camille Durand', '@camille_durand'],
  ['Léa Martin', '@lea.martin'],
  ['Atelier Leroy', '@atelierleroy'],
  ['Noé Petit', '@noe_p'],
  ['Inès Moreau', '@ines.moreau@social.example'],
  ['Hugo Lambert', '@hugo-lambert'],
  ['Maison Fontaine', '@maisonfontaine'],
  ['Zoé Garnier', '@zoegarnier'],
  ['Paul Rousseau', '@paul_rousseau@fil.example'],
  ['Jade Bonnet', '@jade.b'],
  ['Louis Mercier', '@louismercier'],
  ['Emma Chevalier', '@emma_chevalier'],
];
const COURRIELS = ['camille.durand@exemple.example', 'contact@atelier-leroy.example', 'ines@moreau.example'];
const TELEPHONES = ['06 12 34 56 78', '01 23 45 67 89'];
const TEXTES = [
  'Bonne journée à toutes et à tous !',
  `Écrivez-moi : ${COURRIELS[0]}`,
  `Nouvelle adresse de l’atelier, et un courriel : ${COURRIELS[1]}`,
  'Quelqu’un a testé la nouvelle version ?',
  `Pour me joindre : ${COURRIELS[2]} ou ${TELEPHONES[0]}`,
  'Merci Camille Durand pour le partage.',
  `Standard : ${TELEPHONES[1]}`,
  'Photo du jour.',
  'Je cherche une recommandation de livre.',
  'Réunion reportée à jeudi.',
  'Bravo à Léa Martin et Noé Petit !',
  'À demain.',
];
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fil · ExempleSocial</title>
<style>body{font:15px system-ui;margin:0;background:#f6f6f9}main{max-width:620px;margin:0 auto;padding:16px}
article{background:#fff;border-radius:12px;padding:14px;margin-bottom:12px}
.nom{font-weight:600}.id{color:#667}.av{width:40px;height:40px;border-radius:50%;background:#dde;display:inline-block;vertical-align:middle;margin-right:8px}</style></head>
<body><main><h1>Explorer</h1>
${AUTEURS.map(
  ([nom, id], i) =>
    `<article><span class="av" role="img" aria-label="Avatar de ${nom}"></span><a class="nom" href="/profil/${i}">${nom}</a> <span class="id">${id}</span><p>${TEXTES[i]}</p><button>Plus</button></article>`,
).join('\n')}
</main></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});

async function ouvrir(base) {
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
  await page.goto(`${base}/fil`, { waitUntil: 'load' });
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
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  const demarrer = (mode) =>
    popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Fil',
          tabId: a.tabId,
          mode: a.mode,
        }),
      { tabId, WS, mode },
    );
  const etapes = async (n) => {
    const fin = Date.now() + 30000;
    while (Date.now() < fin) {
      const s = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
      if ((s?.steps ?? 0) >= n) return true;
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  };
  return { ctx, page, popup, demarrer, etapes };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  const base = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });

  // Page interactive : ce qui reste lisible dans la copie
  {
    const s = await ouvrir(base);
    await s.demarrer('html');
    await s.page.bringToFront();
    await s.etapes(1);
    const copie = await s.popup.evaluate(
      () =>
        new Promise((res) => {
          const r = indexedDB.open('fd-html', 1);
          r.onsuccess = () => {
            const g = r.result.transaction('pages').objectStore('pages').getAll();
            g.onsuccess = () =>
              res({
                html: g.result[0]?.html ?? '',
                reperees: Object.keys(g.result[0]?.piiOriginals ?? {}).length,
              });
          };
          r.onerror = () => res({ html: '', reperees: 0 });
        }),
    );
    // Texte affiché de la copie (les attributs comptent aussi : aria-label porte un nom)
    const lisible = (v) => copie.html.includes(v);
    const compte = (liste) => `${liste.filter((v) => !lisible(v)).length} sur ${liste.length}`;
    console.log(`page interactive · données repérées par la détection : ${copie.reperees}`);
    console.log(`page interactive · noms affichés remplacés : ${compte(AUTEURS.map((a) => a[0]))}`);
    console.log(`page interactive · identifiants (@…) remplacés : ${compte(AUTEURS.map((a) => a[1]))}`);
    console.log(`page interactive · adresses e-mail remplacées : ${compte(COURRIELS)}`);
    console.log(`page interactive · numéros de téléphone remplacés : ${compte(TELEPHONES)}`);
    await s.ctx.close();
  }

  // Captures d'écran : zones proposées au flou sur la capture du fil
  {
    const s = await ouvrir(base);
    await s.demarrer('clicks');
    await s.page.bringToFront();
    await s.page.locator('[data-fd-ui]').first().waitFor({ state: 'attached' });
    await s.page.waitForTimeout(800);
    await s.page.click('h1', { delay: 120 });
    await s.etapes(1);
    const reviewP = s.ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 20000 });
    await s.popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#state.is-done', { timeout: 30000 });
    const vu = await review.evaluate(() => ({
      zones: document.querySelectorAll('#stage [data-z]').length,
      genres: [...document.querySelectorAll('#zones [data-z]')].map((z) =>
        z.textContent.replace(/\s+/g, ' ').trim().slice(0, 40),
      ),
      bandeau: (document.querySelector('#summary')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    }));
    console.log(
      `captures d’écran · zones proposées au flou : ${vu.zones} (attendu si tout était repéré : au moins ${COURRIELS.length + TELEPHONES.length} adresses et numéros visibles, ${AUTEURS.length} noms, ${AUTEURS.length} identifiants)`,
    );
    console.log(`captures d’écran · bandeau : « ${vu.bandeau} »`);
    console.log(`captures d’écran · zones : ${JSON.stringify(vu.genres)}`);
    await s.ctx.close();
  }
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

/**
 * 0.4.28 : la copie fixe et l'enregistrement vivant d'une page « Page interactive » sont faits en même temps, au
 * lieu de l'un après l'autre. Ce banc vérifie que rien ne change dans ce qui est gardé : sur les pages du banc
 * (serveur.cjs), chaque page est copiée dans l'ordre d'avant (réglage d'essai `fd.e2e.liveInTurn`) puis dans le
 * nouvel ordre, et les deux résultats sont comparés octet pour octet : copie fixe, document vivant, scripts,
 * modules, réponses du site.
 * Prérequis : node e2e/mock-supabase.cjs, node e2e/banc/serveur.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/copie-vivant-ordres.cjs
 */
const { chromium } = require('playwright');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const WS = '11111111-1111-1111-1111-111111111111';
const BANC = 'http://localhost:54410';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
/** Pages du banc : départ, et un clic éventuel qui mène à une deuxième page. */
const PAGES = [
  { depart: '/app', clic: 'Clients' },
  { depart: '/formulaire' },
  { depart: '/tiers' },
  { depart: '/onglets' },
  { depart: '/menu' },
  { depart: '/donnees' },
  { depart: '/site', clic: 'Offres' },
  { depart: '/multi', clic: 'Produits' },
];
const empreinte = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 12);

/** Copie les pages d'un départ ; rend, par page gardée, ses parties (taille et empreinte). */
async function copier(page0, enTour) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto(`${BANC}${page0.depart}`, { waitUntil: 'load' });
    await page.waitForTimeout(800);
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
    if (enTour) await popup.evaluate(() => chrome.storage.session.set({ 'fd.e2e.liveInTurn': true }));
    const tabId = await popup.evaluate(
      async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
      page.url(),
    );
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Banc',
          tabId: a.tabId,
          mode: 'html',
        }),
      { tabId, WS },
    );
    await page.bringToFront();
    const pages = async (n) => {
      const fin = Date.now() + 20000;
      while (Date.now() < fin) {
        const s = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
        if ((s?.steps ?? 0) >= n) return true;
        await new Promise((r) => setTimeout(r, 150));
      }
      return false;
    };
    let attendues = 1;
    await pages(1);
    if (page0.clic) {
      await page.waitForTimeout(700);
      await page.getByRole('link', { name: page0.clic }).first().click();
      attendues = 2;
      await pages(2);
    }
    await page.waitForTimeout(700);
    const gardees = await popup.evaluate(
      () =>
        new Promise((res) => {
          const r = indexedDB.open('fd-html', 1);
          r.onsuccess = () => {
            const g = r.result.transaction('pages').objectStore('pages').getAll();
            g.onsuccess = () => res(g.result.sort((a, b) => a.order - b.order));
          };
          r.onerror = () => res([]);
        }),
    );
    return {
      attendues,
      pages: gardees.map((p) => {
        const parties = {
          copie: p.html ?? '',
          'document vivant': p.live?.html ?? '',
          scripts: JSON.stringify(p.live?.scripts ?? null),
          modules: JSON.stringify(p.live?.modules ?? null),
          réponses: JSON.stringify(p.live?.responses ?? null),
          manquants: String(p.live?.missing ?? ''),
          liens: JSON.stringify(p.links ?? null),
        };
        return {
          url: p.url,
          vivant: !!p.live,
          parties: Object.fromEntries(
            Object.entries(parties).map(([k, v]) => [k, { taille: v.length, empreinte: empreinte(v) }]),
          ),
        };
      }),
    };
  } finally {
    await ctx.close();
  }
}

(async () => {
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  let comparees = 0;
  for (const p of PAGES) {
    const avant = await copier(p, true);
    const apres = await copier(p, false);
    const nom = p.depart + (p.clic ? ` puis « ${p.clic} »` : '');
    ok(
      avant.pages.length === avant.attendues && apres.pages.length === apres.attendues,
      `${nom} : ${apres.attendues} page(s) copiée(s) dans les deux ordres (${avant.pages.length} / ${apres.pages.length})`,
    );
    for (const [i, a] of avant.pages.entries()) {
      const b = apres.pages[i];
      if (!b) continue;
      const ecarts = Object.keys(a.parties).filter(
        (k) =>
          a.parties[k].taille !== b.parties[k].taille || a.parties[k].empreinte !== b.parties[k].empreinte,
      );
      comparees += 1;
      ok(
        a.vivant && b.vivant && a.url === b.url && !ecarts.length,
        `${nom}, page ${i + 1} : copie (${b.parties.copie.taille} car.) et vivant (${b.parties['document vivant'].taille} car., scripts ${b.parties.scripts.taille}, réponses ${b.parties['réponses'].taille}) identiques${ecarts.length ? ` ; ÉCARTS : ${ecarts.map((k) => `${k} ${a.parties[k].taille}→${b.parties[k].taille}`).join(', ')}` : ''}`,
      );
    }
  }
  ok(comparees >= 11, `${comparees} pages comparées`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

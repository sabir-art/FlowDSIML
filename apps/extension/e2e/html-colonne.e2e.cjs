/**
 * Écran « Vérifier avant l'envoi » (HTML), spec vivant-repli §6 : au-delà de 20 données repérées dans une même
 * colonne de tableau, une seule ligne les présente, avec « Tout garder » ; par défaut tout reste remplacé.
 *  1. Tableau de 25 lignes (colonnes « Nom » et « E-mail ») : une ligne par colonne, pas 50 lignes.
 *  2. Une donnée hors tableau garde sa ligne et son bouton « Garder ».
 *  3. « Voir les 25 valeurs » déplie la colonne (zone qui défile) ; « Tout garder » demande une confirmation,
 *     puis : statut « Gardées », bouton « Tout retirer » (sans confirmation), bilan mis à jour.
 *  4. Envoi : les 25 noms sont dans la copie, les adresses e-mail y restent remplacées.
 *  5. Tableau de 20 lignes : pas de regroupement, une ligne par valeur.
 * Contre le faux Supabase. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const PRENOMS = ['Camille', 'Inès', 'Hugo', 'Léa', 'Nora'];
const NOMS = ['Durand', 'Martin', 'Bernard', 'Petit', 'Moreau'];
// Données fictives : 25 personnes, adresses en « .example »
const GENS = PRENOMS.flatMap((p) =>
  NOMS.map((n) => ({ nom: `${p} ${n}`, mail: `${p}.${n}@atelier.example`.toLowerCase() })),
);
const page = (n) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Clients</title></head><body style="font-family:sans-serif;padding:24px"><h1>Clients</h1>
  <p>Assistance : aide@atelier.example</p>
  <table><thead><tr><th>Nom</th><th>E-mail</th><th>Ville</th></tr></thead><tbody>${GENS.slice(0, n)
    .map((g) => `<tr><td>${g.nom}</td><td>${g.mail}</td><td>Lyon</td></tr>`)
    .join('')}</tbody></table></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(page(new URL(req.url, 'http://x').pathname === '/vingt' ? 20 : 25));
});
const journal = async () => (await fetch('http://localhost:54400/__log')).json();

async function capturer(chemin) {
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
  const tab = await ctx.newPage();
  await tab.goto(`${SITE}${chemin}`);
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Clients',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await tab.bringToFront();
  const fin = Date.now() + 30000;
  while (
    Date.now() < fin &&
    ((await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }))).steps ?? 0) < 1
  )
    await new Promise((r) => setTimeout(r, 200));
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.getByRole('button', { name: 'Voir : Données personnelles remplacées' }).click();
  await review.waitForTimeout(400);
  return { ctx, review };
}
/** Lignes du groupe des données personnelles : nom, statut, bouton. */
const lignes = (review) =>
  review.evaluate(() =>
    [...document.querySelectorAll('.rows > li.el2')].map((li) => ({
      nom: li.querySelector('.tx b, .tx code')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
      statut: li.querySelector('.st2')?.textContent.trim() ?? '',
      bouton: li.querySelector('.ac2')?.textContent.trim() ?? '',
      nomBouton:
        li
          .querySelector('.ac2')
          ?.getAttribute('aria-label')
          ?.replace(/\u00a0/g, ' ') ?? '',
    })),
  );
const remplacees = (review) =>
  review.evaluate(() =>
    [...document.querySelectorAll('#sumbar .xs, #sumbar > div')]
      .map((x) => x.innerText.replace(/\s+/g, ' ').trim())
      .join(' | '),
  );
let SITE = '';

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });

  // ===== 25 lignes : une ligne par colonne =====
  let { ctx, review } = await capturer('/');
  let l = await lignes(review);
  const nom = l.find((x) => x.nom === '25 valeurs de la colonne « Nom »');
  const mail = l.find((x) => x.nom === '25 valeurs de la colonne « E-mail »');
  ok(
    !!nom && nom.statut === 'Remplacées' && nom.bouton === 'Tout garder',
    `colonne « Nom » de 25 valeurs : une seule ligne, « Remplacées », bouton « Tout garder » (${JSON.stringify(l.slice(0, 4))})`,
  );
  ok(
    !!mail && mail.statut === 'Remplacées',
    `colonne « E-mail » de 25 valeurs : sa propre ligne (${JSON.stringify(mail)})`,
  );
  ok(
    nom?.nomBouton === 'Tout garder : 25 valeurs de la colonne « Nom »',
    `le bouton dit sur quoi il agit (« ${nom?.nomBouton} »)`,
  );
  const seules = l.filter((x) => !/valeurs de la colonne/.test(x.nom));
  ok(
    l.length === 3 && seules.length === 1 && seules[0].bouton === 'Garder' && seules[0].statut === 'Remplacé',
    `51 données repérées : 3 lignes en tout, la donnée hors tableau garde sa ligne et « Garder » (${l.length} lignes, ${JSON.stringify(seules)})`,
  );
  const sous = await review.evaluate(() =>
    [...document.querySelectorAll('.rows li.el2')].slice(0, 2).map((li) => ({
      source: li.querySelector('.tx .mu')?.textContent.trim(),
      voir: li.querySelector('.col-see')?.textContent.trim(),
      ouvert: li.querySelector('.col-see')?.getAttribute('aria-expanded'),
    })),
  );
  ok(
    sous.every(
      (x) => x.source === 'sur cette page' && x.voir === 'Voir les 25 valeurs' && x.ouvert === 'false',
    ),
    `sous le nom : « sur cette page », et « Voir les 25 valeurs », replié (${JSON.stringify(sous)})`,
  );
  // « Voir les 25 valeurs » : les valeurs une à une, dans une zone qui défile ; en garder une met le statut à jour
  await review.getByRole('button', { name: 'Voir les 25 valeurs' }).first().click();
  await review.waitForTimeout(300);
  const zone = await review.evaluate(() => {
    const z = document.querySelector('.col-rows');
    return {
      valeurs: z?.querySelectorAll('li.el2').length ?? 0,
      defile: !!z && z.scrollHeight > z.clientHeight && z.getBoundingClientRect().height <= 321,
      ouvert: document.querySelector('.col-see')?.getAttribute('aria-expanded'),
    };
  });
  ok(
    zone.valeurs === 25 && zone.defile && zone.ouvert === 'true',
    `ligne dépliée : 25 valeurs dans une zone de 320 px au plus, qui défile (${JSON.stringify(zone)})`,
  );
  await review.locator('.col-rows li.el2 .ac2').first().click();
  await review.waitForTimeout(400);
  if (process.env.SHOTS_DIR)
    await review.screenshot({ path: `${process.env.SHOTS_DIR}/html-colonne-depliee.png`, fullPage: true });
  l = await lignes(review);
  ok(
    l[0].statut === '1 gardée sur 25',
    `une valeur gardée dans la ligne dépliée : le statut de la colonne suit (« ${l[0].statut} »)`,
  );
  await review.locator('.col-rows li.el2 .ac2').first().click();
  await review.waitForTimeout(400);
  const avant = await remplacees(review);
  // « Tout garder » demande une confirmation (MODAL-01) ; « Annuler » ne change rien
  await review.getByRole('button', { name: /^Tout garder : 25 valeurs de la colonne « Nom »/ }).click();
  await review.waitForTimeout(300);
  const demande = await review.evaluate(() => ({
    ouverte: document.querySelector('#dlg').open,
    titre: document.querySelector('#dlg-t').textContent.replace(/\u00a0/g, ' '),
    texte: document.querySelector('#dlg-b').textContent,
    boutons: [document.querySelector('#dlg-no').textContent, document.querySelector('#dlg-ok').textContent],
  }));
  ok(
    demande.ouverte &&
      demande.titre === 'Garder les 25 valeurs ?' &&
      demande.texte ===
        'Elles seront envoyées et publiées telles quelles. Vérifiez qu’il s’agit de données d’exemple.' &&
      demande.boutons.join('|') === 'Annuler|Garder les 25 valeurs',
    `« Tout garder » : confirmation avant de garder (${JSON.stringify(demande)})`,
  );
  if (process.env.SHOTS_DIR)
    await review.screenshot({ path: `${process.env.SHOTS_DIR}/html-colonne-confirmation.png` });
  await review.click('#dlg-no');
  await review.waitForTimeout(300);
  l = await lignes(review);
  ok(l[0].statut === 'Remplacées', `« Annuler » : rien n’est gardé (« ${l[0].statut} »)`);
  await review.getByRole('button', { name: /^Tout garder : 25 valeurs de la colonne « Nom »/ }).click();
  await review.click('#dlg-ok');
  await review.waitForTimeout(500);
  l = await lignes(review);
  const garde = l.find((x) => x.nom === '25 valeurs de la colonne « Nom »');
  const apres = await remplacees(review);
  ok(
    garde?.statut === 'Gardées' && garde.bouton === 'Tout retirer',
    `« Tout garder » : la ligne passe à « Gardées », bouton « Tout retirer » (${JSON.stringify(garde)})`,
  );
  ok(
    /\b51\b/.test(avant) && /\b26\b/.test(apres),
    `le bilan suit : 51 données remplacées, puis 26 (« ${avant} » → « ${apres} »)`,
  );
  const focus = await review.evaluate(() => document.activeElement?.textContent.trim());
  ok(focus === 'Tout retirer', `le focus reste sur le bouton de la ligne (« ${focus} »)`);
  const debut = (await journal()).length;
  await review.click('#send');
  let copie = '';
  const fin = Date.now() + 40000;
  while (Date.now() < fin && !copie) {
    copie = String(
      (await journal()).slice(debut).find((x) => x.u.startsWith('/functions/v1/html-ingest') && x.html)
        ?.html ?? '',
    );
    if (!copie) await new Promise((r) => setTimeout(r, 300));
  }
  ok(
    GENS.every((g) => copie.includes(g.nom)),
    `envoi : les 25 noms gardés sont dans la copie (${GENS.filter((g) => copie.includes(g.nom)).length} sur 25)`,
  );
  ok(
    !!copie && GENS.every((g) => !copie.includes(g.mail)) && !copie.includes('aide@atelier.example'),
    'envoi : les adresses e-mail, non gardées, restent remplacées',
  );
  await ctx.close();

  // ===== 20 lignes : pas de regroupement =====
  ({ ctx, review } = await capturer('/vingt'));
  const total = await review.evaluate(
    () => document.querySelector('.ft2')?.innerText.replace(/\s+/g, ' ') ?? '',
  );
  l = await lignes(review);
  ok(
    l.every((x) => !/valeurs de la colonne/.test(x.nom)) && /sur 41/.test(total),
    `colonnes de 20 valeurs : une ligne par valeur, pas de regroupement (${l.length} lignes affichées, « ${total} »)`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

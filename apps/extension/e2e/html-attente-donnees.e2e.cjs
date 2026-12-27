/**
 * Banc du 25 décembre (application de gestion réelle) : après un clic, une application d'une seule page change
 * d'adresse tout de suite, montre un indicateur d'attente animé en CSS (rien ne bouge dans le DOM), puis affiche
 * la fiche quand le serveur a répondu. La copie HTML ne doit pas être prise pendant l'attente : la fiche serait
 * vide dans la démo. Site fictif servi par le test. Attendu, dans ce qui est ENVOYÉ :
 *  1. la fiche chargée par fetch (réponse en 1,5 s) est dans la copie, pas l'indicateur d'attente ;
 *  2. de même pour une liste chargée par XMLHttpRequest ;
 *  3. de même pour une page chargée en entier, qui affiche l'attente puis ses données ;
 *  4. de même pour une page dont le code met du temps à arriver : pas de copie du gabarit brut ;
 *  5. un clic fait avant la fin de cette attente : la page quittée est copiée et porte ce clic, jamais la
 *     page d'avant ;
 *  6. une page encore vide à l'arrivée (application qui démarre plus tard, sans demande réseau) : la copie
 *     attend qu'elle affiche quelque chose ;
 *  7. une page quittée avant la fin de sa copie manque au parcours : la page suivante est copiée et le sait ;
 *  8. une demande qui ne finit jamais (attente longue d'un fil de messages) ne bloque rien : la première page
 *     et les suivantes sont copiées quand même.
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
const WS = '11111111-1111-1111-1111-111111111111';
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
const LENT = 1500;
const APP = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Gestion</title>
<style>body{font-family:sans-serif;padding:16px}.attente{width:32px;height:32px;border:4px solid #ccc;border-top-color:#333;border-radius:50%;animation:t 1s linear infinite}@keyframes t{to{transform:rotate(360deg)}}</style></head>
<body><h1>Gestion</h1><nav><button id="fiche">Fiche</button> <button id="conges">Congés</button> <a id="liste" href="/liste">Salariés</a></nav><main id="vue"><p>Accueil de la gestion</p></main>
<script>
// Fil de messages : une demande qui ne répond jamais, ouverte dès le chargement
fetch('/api/fil').catch(function () {});
var vue = document.getElementById('vue');
document.getElementById('fiche').onclick = function () {
  history.pushState({}, '', '/fiche');
  vue.innerHTML = '<div class="attente" role="status" aria-label="Chargement"></div>';
  fetch('/api/fiche').then(function (r) { return r.json(); }).then(function (d) {
    vue.innerHTML = '<h2>Fiche</h2><p id="poste">Poste : ' + d.poste + '</p>';
  });
};
document.getElementById('conges').onclick = function () {
  history.pushState({}, '', '/conges');
  vue.innerHTML = '<div class="attente" role="status" aria-label="Chargement"></div>';
  var x = new XMLHttpRequest();
  x.open('GET', '/api/conges');
  x.onload = function () {
    vue.innerHTML = '<h2>Congés</h2><p id="solde">Solde : ' + JSON.parse(x.responseText).solde + '</p>';
  };
  x.send();
};
</script></body></html>`;
// Page chargée en entier (pas de changement d'adresse sans rechargement) : elle affiche l'attente, puis ses données
const LISTE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Salariés</title>
<style>body{font-family:sans-serif;padding:16px}.attente{width:32px;height:32px;border:4px solid #ccc;border-top-color:#333;border-radius:50%;animation:t 1s linear infinite}@keyframes t{to{transform:rotate(360deg)}}</style></head>
<body><h1>Salariés</h1><a id="planning" href="/planning">Planning</a><main id="vue"><div class="attente" role="status" aria-label="Chargement"></div></main>
<script>
// Comme une vraie application : la demande part une fois son code chargé, pas à la première ligne de la page
setTimeout(function () {
var x = new XMLHttpRequest();
x.open('GET', '/api/liste');
x.onload = function () {
  document.getElementById('vue').innerHTML = '<p id="total">' + JSON.parse(x.responseText).total + ' salariés</p>';
};
x.send();
}, 250);
</script></body></html>`;
// Page dont le code met du temps à arriver : tant qu'il n'est pas là, le corps ne contient que le gabarit brut
const tard = (
  titre,
  liens,
) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title></head>
<body><h1>${titre}</h1>${liens}<main id="vue"><gabarit-brut data-etat="attente"></gabarit-brut></main>
<script>
// Comme un chargeur d'application : le gros fichier de code est demandé une fois la page chargée, il ne
// retient donc pas son chargement
window.addEventListener('load', function () {
  setTimeout(function () {
    var s = document.createElement('script');
    s.src = '/code-lent.js';
    document.head.appendChild(s);
  }, 0);
});
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (o) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(o));
  };
  // Page longue à copier (son image met 4 s à arriver) : l'auteur la quitte avant la fin de la copie
  if (u.pathname === '/img-lente.png')
    return setTimeout(() => {
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          'base64',
        ),
      );
    }, 4000);
  if (u.pathname === '/api/fil') return undefined; // jamais de réponse
  if (u.pathname === '/api/fiche') return setTimeout(() => json({ poste: 'Comptable' }), LENT);
  if (u.pathname === '/api/liste') return setTimeout(() => json({ total: 3 }), LENT);
  if (u.pathname === '/code-lent.js')
    return setTimeout(() => {
      res.writeHead(200, { 'content-type': 'application/javascript' });
      res.end(
        'document.getElementById("vue").innerHTML = \'<p id="semaine">Semaine 52 : 4 rendez-vous</p>\';',
      );
    }, LENT);
  if (u.pathname === '/api/conges') return setTimeout(() => json({ solde: '12 jours' }), LENT);
  res.writeHead(200, { 'content-type': 'text/html' });
  if (u.pathname === '/galerie')
    return res.end(
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Galerie</title></head><body><h1>Galerie</h1><p>Photos du séminaire de décembre.</p><a id="vers-sortie" href="/sortie">Sortie</a><img src="/img-lente.png" alt="" width="40" height="40"></body></html>',
    );
  if (u.pathname === '/sortie')
    return res.end(
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Sortie</title></head><body><h1>Sortie</h1><p id="sortie">À bientôt.</p></body></html>',
    );
  if (u.pathname === '/fin')
    // Le serveur met 2 s à répondre : la page quittée reste affichée pendant ce temps, sa copie a le temps de finir
    return setTimeout(
      () =>
        res.end(
          '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Clôture</title></head><body><h1>Clôture</h1><p id="fin">Exercice clos.</p><a id="vers-bilan" href="/bilan">Bilan</a></body></html>',
        ),
      2000,
    );
  // Application qui démarre après un délai interne (ni demande réseau, ni fichier de code en route) : en attendant,
  // le corps n'a que son gabarit brut, sans aucun texte
  if (u.pathname === '/bilan')
    return res.end(
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bilan</title></head><body><main id="vue"><gabarit-brut data-etat="attente"></gabarit-brut></main>' +
        `<script>setTimeout(function () { document.getElementById("vue").innerHTML = '<h1>Bilan</h1><p id="lignes">Bilan : 12 lignes</p><a id="vers-galerie" href="/galerie">Galerie</a>'; }, ${LENT});</script></body></html>`,
    );
  res.end(
    u.pathname === '/liste'
      ? LISTE
      : u.pathname === '/planning'
        ? tard('Planning', '<a id="vers-agenda" href="/agenda">Agenda</a>')
        : u.pathname === '/agenda'
          ? tard('Agenda', '<a id="vers-fin" href="/fin">Clôture</a>')
          : APP,
  );
});
const journal = async () => (await fetch('http://localhost:54400/__log')).json();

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
  await page.goto(`${SITE}/`);
  const debut = (await journal()).length;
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
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Gestion',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n, ms = 30000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  const t0 = Date.now();
  const premiere = await attendre(1, 15000);
  ok(
    premiere === 1,
    `une demande qui ne finit jamais ne bloque pas la première copie (${premiere} page en ${Date.now() - t0} ms)`,
  );
  await page.click('#fiche');
  await page.locator('#poste').waitFor({ timeout: 30000 });
  await attendre(2);
  await page.click('#conges');
  await page.locator('#solde').waitFor({ timeout: 30000 });
  await attendre(3);
  // Page suivante chargée en entier : elle aussi affiche l'attente avant ses données
  await page.click('#liste');
  await page.locator('#total').waitFor({ timeout: 30000 });
  await attendre(4);
  // Page suivante dont le code arrive tard : avant lui, la page n'a que son gabarit brut
  await page.click('#planning');
  await page.locator('#semaine').waitFor({ timeout: 30000 });
  await attendre(5);
  // Auteur pressé : sur la page suivante, dont le code arrive tard aussi, il clique vers la suite AVANT la fin
  // de l'attente. La page quittée doit être copiée quand même, et porter ce clic ; il ne doit jamais se
  // rattacher à la page d'avant, d'une autre adresse (le visiteur y chercherait un lien qui n'existe pas).
  await page.click('#vers-agenda');
  await page.locator('#vers-fin').waitFor({ timeout: 30000 });
  await page.waitForTimeout(700);
  await page.click('#vers-fin');
  await page.locator('#fin').waitFor({ timeout: 30000 });
  await attendre(7, 20000);
  // Page encore vide à l'arrivée : l'application démarre plus tard, sans rien demander au réseau
  await page.click('#vers-bilan', { noWaitAfter: true });
  await page.locator('#lignes').waitFor({ timeout: 30000 });
  await attendre(8, 20000);
  // Page quittée trop vite pour être copiée (décision du chef : le clic n'est pas retenu) : elle manque au
  // parcours, et cela doit se SAVOIR. La page suivante est copiée quand même, et marquée.
  await page.click('#vers-galerie', { noWaitAfter: true });
  await page.locator('#vers-sortie').waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  await page.click('#vers-sortie', { noWaitAfter: true });
  await page.locator('#sortie').waitFor({ timeout: 30000 });
  // La barre le dit dès l'arrivée sur la page suivante (textes UX : docs/ux/specs/extension-page-non-copiee.md)
  const carte = await page
    .waitForFunction(
      () => {
        const c = [...document.querySelectorAll('[data-fd-ui]')]
          .map((h) => h.shadowRoot?.querySelector('.card:not([hidden])'))
          .find(Boolean);
        return c && /pas été copiée/.test(c.textContent)
          ? { role: c.getAttribute('role'), texte: c.innerText.replace(/\s+/g, ' ').trim() }
          : null;
      },
      null,
      { timeout: 15000 },
    )
    .then((h) => h.jsonValue())
    .catch(() => null);
  const pages = await attendre(9, 20000);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  // Pages gardées par l'extension avant l'envoi : laquelle sait qu'une page manque avant elle ?
  const gardees = await review.evaluate(
    () =>
      new Promise((res) => {
        const q = indexedDB.open('fd-html', 1);
        q.onsuccess = () => {
          const g = q.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () =>
            res(
              g.result.map((p) => ({
                chemin: new URL(p.url).pathname,
                manqueAvant: typeof p.skippedBefore === 'string' ? p.skippedBefore : null,
              })),
            );
        };
      }),
  );
  // Écran de vérification : le bilan et l'étape concernée disent qu'une page manque
  const ecran = await review.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' '));
  await review.getByRole('button', { name: 'Voir : Pages copiées' }).click();
  const ligne = review.locator('li.el2', { hasText: 'Sortie' }).first();
  const statut = await ligne.innerText().catch(() => '');
  // « Pourquoi ? » de cette ligne (la liste est redessinée à l'ouverture : on relit l'explication par son panneau)
  await review.locator('button.wy[data-key^="why:page:"]').last().click();
  const pourquoi = (
    await review
      .locator('[id^="why-"]', { hasText: 'juste avant' })
      .first()
      .innerText()
      .catch(() => '')
  ).replace(/[ \t\n]+/g, ' ');
  await review.click('#send');
  const limite = Date.now() + 40000;
  let copies = [];
  while (Date.now() < limite && copies.length < 9) {
    copies = (await journal())
      .slice(debut)
      .filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.html)
      .map((l) => String(l.html));
    if (copies.length < 9) await new Promise((r) => setTimeout(r, 300));
  }
  // Étapes et bulles créées : à quelle page le clic « Clôture » est-il rattaché ?
  const journalFin = (await journal()).slice(debut);
  const lignes = (u) =>
    journalFin
      .filter((l) => l.m === 'POST' && l.u.startsWith(u) && l.body)
      .flatMap((l) => [].concat(JSON.parse(l.body)));
  const etapes = lignes('/rest/v1/steps');
  const cloture = lignes('/rest/v1/hotspots').filter((h) => /vers-fin/.test(h.sel ?? ''));
  const porteuses = cloture.map(
    (h) => new URL(etapes.find((e) => e.id === h.step_id)?.page_url ?? 'http://x/?').pathname,
  );
  await ctx.close();
  ok(
    pages === 9 && copies.length === 9,
    `neuf pages copiées et envoyées (${pages} étapes, ${copies.length} copies)`,
  );
  const fiche = copies.find((h) => h.includes('Poste') || h.includes('<h2>Fiche')) ?? copies[1] ?? '';
  const conges = copies.find((h) => h.includes('Solde') || h.includes('<h2>Congés')) ?? copies[2] ?? '';
  const attente = (h) => /class="attente"/.test(h.replace(/<style[\s\S]*?<\/style>/g, ''));
  ok(
    /Poste : Comptable/.test(fiche) && !attente(fiche),
    `fiche chargée par fetch : la copie montre la fiche, pas l’indicateur d’attente (fiche : ${/Comptable/.test(fiche)}, attente : ${attente(fiche)})`,
  );
  ok(
    /Solde : 12 jours/.test(conges) && !attente(conges),
    `liste chargée par XMLHttpRequest : la copie montre la liste, pas l’indicateur d’attente (liste : ${/12 jours/.test(conges)}, attente : ${attente(conges)})`,
  );
  const liste = copies.find((h) => h.includes('<h1>Salariés')) ?? '';
  ok(
    /3 salariés/.test(liste) && !attente(liste),
    `page chargée en entier : la copie montre ses données, pas l’indicateur d’attente (données : ${/3 salariés/.test(liste)}, attente : ${attente(liste)})`,
  );
  const planning = copies.find((h) => h.includes('<h1>Planning')) ?? '';
  ok(
    /Semaine 52 : 4 rendez-vous/.test(planning) && !/gabarit-brut/.test(planning),
    `page dont le code arrive tard : la copie montre la page démarrée, pas son gabarit brut (page : ${/Semaine 52/.test(planning)}, gabarit : ${/gabarit-brut/.test(planning)})`,
  );
  ok(
    porteuses.length === 1 && porteuses[0] === '/agenda',
    `clic fait avant la fin de l’attente : la page quittée est copiée et porte ce clic, pas la page d’avant (clic porté par : ${porteuses.join(', ') || 'aucune étape'})`,
  );
  const bilan = copies.find((h) => h.includes('<title>Bilan') || h.includes('Bilan : 12')) ?? copies[7] ?? '';
  ok(
    /Bilan : 12 lignes/.test(bilan) && !/gabarit-brut/.test(bilan),
    `page encore vide à l’arrivée (application qui démarre plus tard) : la copie attend qu’elle affiche quelque chose (page : ${/12 lignes/.test(bilan)}, gabarit : ${/gabarit-brut/.test(bilan)})`,
  );
  const hote = new URL(SITE).host;
  ok(
    !gardees.some((g) => g.chemin === '/galerie') &&
      gardees
        .filter((g) => g.manqueAvant)
        .map((g) => g.chemin)
        .join() === '/sortie' &&
      gardees.find((g) => g.chemin === '/sortie')?.manqueAvant === `${hote}/galerie`,
    `page quittée avant la fin de sa copie : elle manque, la page suivante est copiée et le sait (${JSON.stringify(gardees.filter((g) => g.manqueAvant))} ; galerie copiée : ${gardees.some((g) => g.chemin === '/galerie')})`,
  );
  ok(
    carte?.role === 'alert' &&
      carte.texte ===
        `La page précédente n’a pas été copiée Vous avez cliqué avant la fin de la copie. Pour l’ajouter, revenez-y et attendez la fin de la copie avant de cliquer. ${hote}/galerie Compris`,
    `barre, à l’arrivée sur la page suivante : carte d’alerte avec l’adresse de la page manquante (${JSON.stringify(carte)})`,
  );
  ok(
    /1 page n’a pas été copiée/.test(ecran),
    `écran de vérification, bilan : « 1 page n’a pas été copiée » (${(/Pages copiées.{0,80}/.exec(ecran) ?? [''])[0]})`,
  );
  ok(
    /Une page manque juste avant/.test(statut) &&
      pourquoi.includes(
        'La page ouverte juste avant celle-ci n’a pas été copiée, car le clic a eu lieu avant la fin de la copie. Pour l’ajouter, refaites ce passage et attendez la fin de la copie.',
      ) &&
      pourquoi.includes(`Page manquante\u00a0: ${hote}/galerie`),
    `écran de vérification, étape qui suit le manque : statut, explication et adresse (${statut.replace(/\s+/g, ' ').slice(0, 90)})`,
  );
  ok(
    copies.filter(attente).length === 0,
    `aucune copie n’a été prise pendant une attente (${copies.filter(attente).length} sur ${copies.length})`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

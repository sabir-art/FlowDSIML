/**
 * Lot E, phase 1 (docs/ux/specs/ext-lot-e) sur « Vérifier avant l'envoi » d'une copie HTML :
 *  E9  : au premier rendu (avant le script), un squelette occupe la place du contenu : `aria-busy`, titre et phrase
 *        déjà écrits, boutons inactifs. Le contenu le remplace sans rien déplacer (4 px au plus).
 *  E13 : l'échec d'un envoi se dit dans la barre du bas, à moins de 24 px du bouton ; le bandeau du haut reste
 *        caché ; le focus reste sur le bouton. À 560 px, le message est au-dessus des boutons, sur toute la largeur.
 *  E14 : l'état d'envoi dure au moins 800 ms, même si le serveur refuse tout de suite ; la jauge est indéterminée
 *        pendant la préparation, avance pendant l'envoi des pages, passe en rouge après l'échec ; « Envoyé » se lit
 *        avant l'ouverture de la démo ; le bouton garde sa largeur dans tous ses états.
 * Le test sert lui-même son site (port libre). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const SHOTS = process.env.SHOTS_DIR;
let SITE = '';
const PAGE1 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>
<body><h1>Catalogue</h1><p><a id="suite" href="/fiche">Voir la fiche</a></p></body></html>`;
const PAGE2 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche</title></head>
<body><h1>Fiche article</h1><p>Référence 42.</p></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(req.url.startsWith('/fiche') ? PAGE2 : PAGE1);
});

/** État de la barre du bas, lu dans la page. */
const etat = (review) =>
  review.evaluate(() => {
    const send = document.getElementById('send');
    const err = document.getElementById('send-err');
    const gauge = document.querySelector('.send-gauge');
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width };
    };
    return {
      texte: send.textContent.trim(),
      occupe: send.getAttribute('aria-busy') === 'true',
      largeur: Math.round(send.getBoundingClientRect().width * 10) / 10,
      decrit: send.getAttribute('aria-describedby'),
      focus: document.activeElement?.id ?? null,
      err: err.hidden
        ? null
        : { texte: err.textContent.trim(), ...box(err), svg: !!err.querySelector('svg') },
      send: box(send),
      suppr: box(document.getElementById('delete')),
      alerte: !document.getElementById('alert').hidden,
      jauge: gauge
        ? {
            vue: !gauge.hidden,
            classes: gauge.className,
            now: gauge.getAttribute('aria-valuenow'),
            nom: gauge.getAttribute('aria-label'),
            role: gauge.getAttribute('role'),
            couleur: getComputedStyle(gauge.firstElementChild).backgroundColor,
            haut: Math.round(
              gauge.getBoundingClientRect().top - gauge.parentElement.getBoundingClientRect().top,
            ),
            large: Math.round(gauge.getBoundingClientRect().width) === innerWidth,
          }
        : null,
    };
  });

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
  // E9 : photo de la page de vérification à la fin de la lecture du HTML, avant que son script tourne
  await ctx.addInitScript(() => {
    if (!location.pathname.endsWith('/html-review.html')) return;
    // Dès que les feuilles de style sont appliquées (la pulsation du squelette en est le signe)
    const lire = () => {
      const bloc = document.querySelector('.skel');
      if (!bloc) return;
      if (getComputedStyle(bloc).animationName !== 'skel') return requestAnimationFrame(lire);
      const top = (q) => Math.round(document.querySelector(q)?.getBoundingClientRect().top ?? -1);
      window.__skel = {
        busy: document.getElementById('main').getAttribute('aria-busy'),
        blocs: document.querySelectorAll('[data-skel]').length,
        caches: [...document.querySelectorAll('[data-skel]')].every(
          (e) => e.getAttribute('aria-hidden') === 'true',
        ),
        titre: document.getElementById('h1').textContent.trim(),
        phrase: document.getElementById('intro').textContent.trim().length,
        bilan: top('.sumbar[data-skel]'),
        barre: top('.bar'),
        hauteurGroupe: Math.round(document.querySelector('.skel-grp').getBoundingClientRect().height),
        suppr: document.getElementById('delete').disabled,
        envoyer: document.getElementById('send').disabled,
        reelVu: ['#vhead', '#sumbar', '#groups'].some(
          (q) => document.querySelector(q).getClientRects().length > 0,
        ),
      };
    };
    document.addEventListener('DOMContentLoaded', lire);
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
  await page.locator('#suite').waitFor();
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
      await chrome.storage.local.set({ 'fd.htmlKind': 'sandbox', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Catalogue',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n, ms) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  await attendre(1, 20000);
  await page.waitForTimeout(1500);
  await page.click('#suite');
  await page.waitForURL(/fiche/);
  ok((await attendre(2, 15000)) === 2, 'deux pages copiées');
  await page.waitForTimeout(1000);
  // La page de vérification attend le compte (1 s ici) : le squelette a le temps d'être mesuré
  await ctx.route('**/auth/v1/user**', async (route) => {
    await new Promise((r) => setTimeout(r, 1000));
    return route.continue();
  });
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });

  // ===== E9 : squelette, puis contenu =====
  await ctx.unroute('**/auth/v1/user**');
  const skel = await review.evaluate(() => window.__skel ?? null);
  ok(
    !!skel &&
      skel.busy === 'true' &&
      skel.blocs === 4 &&
      skel.caches &&
      skel.titre === 'Vérifier avant l’envoi' &&
      skel.phrase > 50 &&
      skel.suppr &&
      skel.envoyer &&
      !skel.reelVu &&
      skel.hauteurGroupe === 76,
    `E9 · premier rendu : squelette à la place du contenu, titre et phrase écrits, boutons inactifs (${JSON.stringify(skel)})`,
  );
  const apres = await review.evaluate(() => ({
    busy: document.getElementById('main').getAttribute('aria-busy'),
    blocs: document.querySelectorAll('[data-skel]').length,
    bilan: Math.round(document.getElementById('sumbar').getBoundingClientRect().top),
    barre: Math.round(document.querySelector('.bar').getBoundingClientRect().top),
    suppr: document.getElementById('delete').disabled,
    lu: document.getElementById('progress').textContent,
  }));
  ok(
    apres.busy === null && apres.blocs === 0 && !apres.suppr && apres.lu === '',
    `E9 · contenu prêt : squelette retiré, plus de aria-busy, boutons actifs (${JSON.stringify(apres)})`,
  );
  ok(
    !!skel && Math.abs(apres.bilan - skel.bilan) <= 4 && Math.abs(apres.barre - skel.barre) <= 4,
    `E9 · rien ne saute : bilan ${skel?.bilan} → ${apres.bilan} px, barre du bas ${skel?.barre} → ${apres.barre} px (4 px au plus)`,
  );

  // ===== E13, E14 : échec immédiat (le serveur refuse tout de suite) =====
  const json = (route, status, body) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  let panne = true;
  const base = { demos: 0 };
  await ctx.route('**/rest/v1/demos**', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    if (panne) return json(route, 500, { message: 'panne' });
    base.demos++;
    return json(route, 201, { id: route.request().postDataJSON().id });
  });
  await ctx.route('**/rest/v1/steps**', (route) => {
    const req = route.request();
    if (req.method() === 'GET' && /select=id(&|$)/.test(req.url())) return json(route, 200, []);
    return route.continue();
  });
  // Dépôt des pages ralenti : la jauge déterminée a le temps d'être lue
  await ctx.route('**/functions/v1/html-ingest**', async (route) => {
    await new Promise((r) => setTimeout(r, 500));
    return route.continue();
  });
  const largeurs = { Envoyer: (await etat(review)).largeur };
  const t0 = Date.now();
  await review.click('#send');
  const pendant = await etat(review);
  largeurs[pendant.texte] = pendant.largeur;
  ok(
    pendant.occupe &&
      pendant.texte === 'Préparation…' &&
      pendant.jauge?.vue &&
      /is-indet/.test(pendant.jauge.classes) &&
      pendant.jauge.now === null &&
      pendant.jauge.role === 'progressbar' &&
      pendant.jauge.nom === 'Envoi de la démo' &&
      pendant.jauge.large &&
      Math.abs(pendant.jauge.haut) <= 2,
    `E14 · préparation : bouton occupé, jauge indéterminée sur le bord haut de la barre, sur toute la largeur (${JSON.stringify(pendant.jauge)})`,
  );
  await review.waitForFunction(() => document.getElementById('send').getAttribute('aria-busy') !== 'true');
  const duree = Date.now() - t0;
  const echec = await etat(review);
  largeurs[echec.texte] = echec.largeur;
  ok(duree >= 780, `E14 · échec immédiat : l’état d’envoi a duré au moins 800 ms (${duree} ms)`);
  ok(
    echec.texte === 'Réessayer' && (await review.locator('#send svg').count()) === 1,
    `E14 · le bouton dit « Réessayer », avec son icône (${echec.texte})`,
  );
  ok(
    !!echec.err &&
      /L’envoi a échoué/.test(echec.err.texte) &&
      echec.err.svg &&
      echec.send.l - echec.err.r >= 0 &&
      echec.send.l - echec.err.r < 24 &&
      echec.err.w <= 441 &&
      !echec.alerte,
    `E13 · le message est dans la barre, à moins de 24 px du bouton ; le bandeau du haut reste caché (${JSON.stringify(echec.err)}, bouton à ${Math.round(echec.send.l)})`,
  );
  ok(
    echec.decrit === 'send-err' && echec.focus === 'send',
    `E13 · le bouton est décrit par le message et garde le focus (${echec.decrit}, ${echec.focus})`,
  );
  await review.waitForTimeout(300);
  const rouge = await etat(review);
  const danger = await review.evaluate(() => {
    const i = document.createElement('i');
    i.style.background = 'var(--fd-color-danger)';
    document.body.append(i);
    const c = getComputedStyle(i).backgroundColor;
    i.remove();
    return c;
  });
  ok(
    rouge.jauge.vue && /is-err/.test(rouge.jauge.classes) && rouge.jauge.couleur === danger,
    `E14 · après l’échec, la jauge est rouge (${rouge.jauge.couleur})`,
  );
  if (SHOTS) await review.screenshot({ path: `${SHOTS}/lot-e-echec-1280.png` });
  // Fenêtre étroite : le message passe au-dessus des boutons, dans la barre
  await review.setViewportSize({ width: 560, height: 800 });
  await review.waitForTimeout(600);
  const etroit = await etat(review);
  const barre = await review.evaluate(() => {
    const r = document.querySelector('.bar').getBoundingClientRect();
    return { t: r.top, b: r.bottom, w: r.width };
  });
  ok(
    !!etroit.err &&
      etroit.err.b <= etroit.send.t + 1 &&
      etroit.err.b <= etroit.suppr.t + 1 &&
      etroit.err.t >= barre.t &&
      etroit.err.w >= barre.w - 40 &&
      !etroit.alerte,
    `E13 · 560 px : message au-dessus des deux boutons, dans la barre, sur toute sa largeur (${JSON.stringify(etroit.err)}, boutons à ${Math.round(etroit.send.t)})`,
  );
  if (SHOTS) await review.screenshot({ path: `${SHOTS}/lot-e-echec-560.png` });
  await review.setViewportSize({ width: 1280, height: 800 });
  await review.waitForTimeout(2200);
  const efface = await etat(review);
  ok(!efface.jauge.vue, 'E14 · la jauge de l’échec s’efface après 2 s');

  // ===== E14 : réussite =====
  panne = false;
  // Relevé des états du bouton et de la jauge jusqu'à l'ouverture de la démo
  const vus = [];
  await review.exposeFunction('__note', (v) => void vus.push(v));
  await review.evaluate(() => {
    const lire = () => {
      const send = document.getElementById('send');
      const g = document.querySelector('.send-gauge');
      window.__note({
        t: send.textContent.trim(),
        w: Math.round(send.getBoundingClientRect().width * 10) / 10,
        now: g.getAttribute('aria-valuenow'),
        err: !document.getElementById('send-err').hidden,
      });
    };
    new MutationObserver(lire).observe(document.querySelector('.bar'), {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
  });
  await review.click('#send');
  await review
    .waitForFunction(() => /#\/demos\//.test(location.href), null, { timeout: 30000 })
    .catch(() => undefined);
  const textes = [...new Set(vus.map((v) => v.t))];
  for (const v of vus) largeurs[v.t] = v.w;
  const nows = [...new Set(vus.map((v) => v.now).filter((n) => n !== null))].map(Number);
  ok(
    !vus.some((v) => v.err && v.t !== 'Réessayer'),
    'E13 · au clic sur « Réessayer », le message part quand l’état d’envoi commence',
  );
  ok(
    nows.includes(0) &&
      nows.includes(50) &&
      nows.includes(100) &&
      nows.join() === [...nows].sort((a, b) => a - b).join(),
    `E14 · pendant l’envoi, la jauge avance avec les pages arrivées (aria-valuenow : ${nows.join(', ')})`,
  );
  ok(
    textes.includes('Envoi 1 sur 2…') && textes.includes('Envoi 2 sur 2…') && textes.at(-1) === 'Envoyé',
    `E14 · « Envoyé » se lit avant l’ouverture de la démo (${textes.join(' → ')})`,
  );
  const ls = Object.values(largeurs);
  ok(
    ['Envoyer', 'Préparation…', 'Envoi 1 sur 2…', 'Réessayer', 'Envoyé'].every((t) => t in largeurs) &&
      Math.max(...ls) - Math.min(...ls) <= 1,
    `E14 · le bouton garde sa largeur dans tous ses états (${JSON.stringify(largeurs)})`,
  );
  ok(
    base.demos === 1 && /#\/demos\//.test(review.url()),
    `la démo s’ouvre après la réussite (${review.url().split('#')[1]})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

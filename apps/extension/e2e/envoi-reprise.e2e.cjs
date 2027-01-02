/**
 * Envoi interrompu puis repris (défaut 1 de docs/tech/capture-en-direct.md, priorité du chef du 24/12).
 * Les identifiants de la démo et des étapes étaient tirés à chaque essai : après une coupure au milieu de
 * l'envoi, un second « Envoyer » créait une SECONDE démo et renvoyait les étapes déjà parties.
 * Le test joue la base (unicité des identifiants et des fichiers) et coupe le réseau à la deuxième étape.
 *  1. Coupure pendant l'envoi : l'écran le dit, les captures restent, « Envoyer » redevient disponible.
 *  2. Second « Envoyer » : une seule démo, trois étapes distinctes à leur rang, une bulle par étape, trois
 *     images ; rien en double.
 *  3. L'éditeur s'ouvre sur cette démo ; les captures sont retirées du navigateur.
 * La base jouée refuse une étape déjà présente pour la limite du plan, comme la vraie sur un espace plein :
 * l'envoi doit lire avant d'insérer. Un flou ajouté entre deux essais doit être dans l'image finale.
 * Troisième cas, ajout lancé depuis l'éditeur : une coupure de réseau ne dit pas « cette démo n'existe plus »
 * (on n'invite pas à annuler l'ajout) ; un refus de la base le dit.
 * Deux cas : nouvelle démo coupée avant une étape ; ajout à une démo existante coupé entre une étape et sa
 * bulle (aucune démo créée, étapes à la suite du dernier rang, une seule bulle par étape).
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
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1>' +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> <button id="b" style="font-size:18px;padding:10px">Filtrer</button></p>' +
      '</body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

/**
 * Un cas : `ajout` = démo existante visée (sinon nouvelle démo) ; `coupe` = table dont la 2e insertion tombe
 * pendant une coupure de réseau (`steps` : avant l'étape ; `hotspots` : étape partie, pas encore sa bulle).
 */
async function jouer(cas) {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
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
    (a) =>
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Catalogue', tabId: a.tabId }),
    { WS, tabId },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  for (const id of ['#a', '#b', '#a']) {
    const n = (await status()).steps;
    await page.locator(id).click({ delay: 120 });
    await until(async () => (await status()).steps > n, 8000);
    await page.waitForTimeout(600);
  }
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#state.is-done');
  await review.waitForSelector('#rail .rv-thumb');
  // Base jouée par le test : unicité des identifiants et des fichiers, comme la vraie
  const base = { demos: [], steps: [], hotspots: [], fichiers: [], depots: {}, lectures: 0, renvoyees: 0 };
  let coupure = 2; // la 2e insertion (étape ou bulle, selon le cas) tombe pendant une coupure de réseau
  const json = (route, status, body) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  const doublon = (route) =>
    json(route, 409, { code: '23505', message: 'duplicate key value violates unique constraint' });
  await ctx.route('**/rest/v1/demos**', (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const b = req.postDataJSON();
    const id = b.id ?? require('crypto').randomUUID();
    if (base.demos.some((d) => d.id === id)) return doublon(route);
    base.demos.push({ ...b, id });
    return json(route, 201, { id });
  });
  await ctx.route('**/rest/v1/steps**', (route) => {
    const req = route.request();
    // Lecture des étapes déjà présentes parmi celles de l'envoi (« id=in.(…) »)
    const parmi = /[?&]id=in\.\(([^)]*)\)/.exec(decodeURIComponent(req.url()))?.[1];
    if (req.method() === 'GET' && parmi !== undefined && /select=id(&|$)/.test(req.url())) {
      const ids = parmi.split(',').map((x) => x.replace(/"/g, ''));
      base.lectures++;
      return json(
        route,
        200,
        base.steps.filter((x) => ids.includes(x.id)).map((x) => ({ id: x.id })),
      );
    }
    if (req.method() !== 'POST') return route.continue();
    if (cas.coupe === 'steps' && --coupure === 0) return route.abort('internetdisconnected');
    // Démo supprimée entre-temps, ou droits retirés : la base refuse l'étape
    if (base.refus)
      return json(route, 403, {
        code: '42501',
        message: 'new row violates row-level security policy for table "steps"',
      });
    const b = req.postDataJSON();
    // Comme la vraie base sur un espace à sa limite : une étape déjà présente est refusée pour la limite du
    // plan, AVANT d'être reconnue comme un doublon. L'envoi doit donc lire avant d'insérer.
    if (base.steps.some((x) => x.id === b.id)) {
      base.renvoyees++;
      return json(route, 400, { code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' });
    }
    base.steps.push(b);
    return json(route, 201, null);
  });
  await ctx.route('**/rest/v1/hotspots**', (route) => {
    const req = route.request();
    if (req.method() === 'GET') {
      const step = /step_id=eq\.([^&]+)/.exec(req.url())?.[1];
      return json(
        route,
        200,
        base.hotspots.filter((h) => h.step_id === step).map((h) => ({ id: h.id ?? 'h' })),
      );
    }
    if (req.method() !== 'POST') return route.continue();
    if (cas.coupe === 'hotspots' && --coupure === 0) return route.abort('internetdisconnected');
    const b = req.postDataJSON();
    if (b.id && base.hotspots.some((h) => h.id === b.id)) return doublon(route);
    base.hotspots.push(b);
    return json(route, 201, null);
  });
  await ctx.route('**/storage/v1/object/captures/**', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const chemin = route.request().url().split('/storage/v1/object/captures/')[1];
    const remplace = route.request().headers()['x-upsert'] === 'true';
    if (base.fichiers.includes(chemin) && !remplace)
      return json(route, 400, {
        statusCode: '409',
        error: 'Duplicate',
        message: 'The resource already exists',
      });
    if (!base.fichiers.includes(chemin)) base.fichiers.push(chemin);
    // Chaque dépôt est gardé (empreinte du contenu) : le dernier est celui qui reste dans le stockage
    const corps = route.request().postDataBuffer() ?? Buffer.alloc(0);
    (base.depots[chemin] ??= []).push(require('crypto').createHash('md5').update(corps).digest('hex'));
    return json(route, 200, { Key: `captures/${chemin}`, Id: 'x' });
  });

  if (cas.ajout) {
    // Destination : une démo existante (les étapes s'ajoutent à la fin ; le faux serveur dit « dernier rang : 7 »)
    await review.evaluate(
      async (a) => {
        const t = (await chrome.storage.local.get('fd.review'))['fd.review'];
        await chrome.storage.local.set({
          'fd.review': a.editeur
            ? { ...t, addTo: { demoId: a.demo, title: 'Démo CRM', after: null } }
            : { ...t, appendTo: a.demo, appendTitle: 'Démo CRM' },
        });
      },
      { demo: cas.ajout, editeur: !!cas.editeur },
    );
    await review.reload();
    await review.waitForSelector('#state.is-done');
    await review.waitForSelector('#rail .rv-thumb');
  }
  const N = cas.nom;
  // Cas « flou ajouté entre deux essais » : la 2e capture part d'abord SANS flou (détection décochée)
  const basculer = async () => {
    await review.locator('#rail .rv-thumb').nth(1).click();
    await review.locator('#zones [data-toggle]').first().click();
  };
  if (cas.flou) await basculer();
  const demoVisee = cas.ajout ?? null;
  // 1. Premier envoi : coupure à la deuxième insertion
  const largeurAvant = await review.evaluate(
    () => document.getElementById('send').getBoundingClientRect().width,
  );
  await review.click('#send');
  // Lot E (E14) : dès le clic, la jauge d'envoi est là, indéterminée, sur le bord haut du pied de page
  const jaugeDebut = await review.evaluate(() => {
    const g = document.querySelector('.rv-foot > .send-gauge');
    return g && !g.hidden
      ? {
          classes: g.className,
          now: g.getAttribute('aria-valuenow'),
          haut: Math.round(g.getBoundingClientRect().top - g.parentElement.getBoundingClientRect().top),
          large: Math.round(g.getBoundingClientRect().width) === innerWidth,
        }
      : null;
  });
  await review.waitForSelector('#send-err:not([hidden])', { timeout: 20000 });
  // Lot E (E13) : le message est dans le pied de page, près du bouton ; le bandeau du haut reste caché
  const pied = await review.evaluate(() => {
    const err = document.getElementById('send-err').getBoundingClientRect();
    const send = document.getElementById('send');
    const b = send.getBoundingClientRect();
    const foot = document.querySelector('.rv-foot').getBoundingClientRect();
    const g = document.querySelector('.rv-foot > .send-gauge');
    return {
      dansLePied: err.top >= foot.top && err.bottom <= foot.bottom,
      ecart: Math.round(b.left - err.right),
      enHaut: !document.getElementById('error').hidden,
      decrit: send.getAttribute('aria-describedby'),
      focus: document.activeElement?.id,
      largeur: b.width,
      jauge: g.className,
    };
  });
  ok(
    !!jaugeDebut &&
      jaugeDebut.large &&
      Math.abs(jaugeDebut.haut) <= 2 &&
      (/is-indet/.test(jaugeDebut.classes) ? jaugeDebut.now === null : jaugeDebut.now !== null),
    `${N} · lot E : jauge d’envoi dès le clic, sur le bord haut du pied de page (${JSON.stringify(jaugeDebut)})`,
  );
  ok(
    pied.dansLePied &&
      pied.ecart >= 0 &&
      pied.ecart < 24 &&
      !pied.enHaut &&
      pied.decrit === 'send-err' &&
      pied.focus === 'send' &&
      /is-err/.test(pied.jauge) &&
      Math.abs(pied.largeur - largeurAvant) <= 1,
    `${N} · lot E : message d’échec dans le pied de page, à moins de 24 px du bouton, bandeau du haut caché, focus et largeur du bouton gardés, jauge rouge (${JSON.stringify(pied)}, largeur avant ${Math.round(largeurAvant)})`,
  );
  const apres1 = {
    demos: base.demos.length,
    etapes: base.steps.length,
    texte: (await review.locator('#send-err > span').innerText()).trim(),
    bouton: await review.locator('#send').isEnabled(),
    vignettes: await review.locator('#rail .rv-thumb').count(),
  };
  ok(
    apres1.demos === (cas.ajout ? 0 : 1) &&
      apres1.etapes === (cas.coupe === 'steps' ? 1 : 2) &&
      apres1.bouton &&
      apres1.vignettes === 3,
    `${N} · coupure pendant l’envoi : captures gardées, « Envoyer » disponible (${JSON.stringify(apres1)})`,
  );
  ok(
    /Pas de connexion à Internet/.test(apres1.texte),
    `${N} · l’écran dit que les captures sont gardées (${apres1.texte})`,
  );

  if (cas.editeur) {
    // Ajout lancé depuis l'éditeur. Une coupure de réseau ne dit PAS « cette démo n'existe plus » (la personne
    // annulerait son ajout et perdrait ses captures, alors que « Envoyer » reprend) ; un vrai refus le dit.
    ok(
      !/n’existe plus/.test(apres1.texte),
      `${N} · coupure de réseau : pas de « Cette démo n’existe plus », on n’invite pas à annuler l’ajout`,
    );
    base.refus = true;
    await review.click('#send');
    await review
      .waitForFunction(() => /n’existe plus/.test(document.getElementById('error-text').textContent), null, {
        timeout: 20000,
      })
      .catch(() => undefined);
    const refus = (await review.locator('#send-err > span').innerText()).trim();
    ok(
      /^Cette démo n’existe plus, ou vous ne pouvez plus la modifier\. Vos captures restent dans ce navigateur/.test(
        refus,
      ) && (await review.locator('#rail .rv-thumb').count()) === 3,
      `${N} · démo refusée par la base : le message le dit, les captures restent (${refus.slice(0, 60)}…)`,
    );
    await ctx.close();
    return;
  }
  // Entre les deux essais, la personne coche le flou de la 2e capture (déjà déposée sans flou)
  if (cas.flou) await basculer();
  // 2. Second « Envoyer », réseau revenu
  const parti = review.waitForURL(/#\/demos\/[^/]+\/edit/, { timeout: 30000 }).then(
    () => true,
    () => false,
  );
  await review.click('#send');
  const arrive = await parti;
  ok(
    base.demos.length === (cas.ajout ? 0 : 1),
    `${N} · ${cas.ajout ? 'aucune démo créée' : 'une seule démo'} après la reprise (${base.demos.length})`,
  );
  const demo = demoVisee ?? base.demos[0]?.id;
  const attendus = cas.ajout ? '8,9,10' : '0,1,2';
  const rangs = base.steps.map((x) => x.position).sort((a, b) => a - b);
  ok(
    base.steps.length === 3 && new Set(base.steps.map((x) => x.id)).size === 3 && rangs.join() === attendus,
    `${N} · trois étapes distinctes à leur rang, aucune en double (${base.steps.length} étapes, rangs ${rangs.join()})`,
  );
  const parEtape = base.steps.map((x) => base.hotspots.filter((h) => h.step_id === x.id).length);
  ok(
    base.hotspots.length === 3 && parEtape.every((n) => n === 1),
    `${N} · une bulle par étape (${parEtape.join()})`,
  );
  ok(base.fichiers.length === 3, `${N} · trois images, aucune en double (${base.fichiers.length})`);
  ok(
    base.lectures >= 2 && base.renvoyees === 0,
    `${N} · l’envoi lit les étapes déjà présentes avant d’insérer : aucune n’est renvoyée (${base.renvoyees} renvoyée, ${base.lectures} lectures)`,
  );
  if (cas.flou) {
    // 1re étape : finie au premier essai, image déposée une fois. 2e : image déposée sans flou, étape
    // jamais insérée ; au second essai l'image floutée la remplace.
    const de = (rang) => {
      const id = base.steps.find((x) => x.position === rang)?.id;
      return base.depots[base.fichiers.find((c) => c.includes(id))] ?? [];
    };
    ok(
      de(0).length === 1,
      `${N} · l’image d’une étape déjà arrivée n’est pas redéposée (${de(0).length} dépôt)`,
    );
    ok(
      de(1).length === 2 && de(1)[0] !== de(1)[1],
      `${N} · flou ajouté entre deux essais : l’image floutée remplace celle déposée avant la coupure (${de(1).length} dépôts, contenu ${de(1)[0] === de(1)[1] ? 'identique' : 'différent'})`,
    );
  }
  ok(
    base.steps.every((x) => x.demo_id === demo),
    `${N} · toutes les étapes sont dans la même démo`,
  );
  // 3. Fin
  ok(
    arrive && review.url().includes(`/demos/${demo}/edit`),
    `${N} · l’éditeur s’ouvre sur cette démo (${review.url().split('#')[1]})`,
  );
  const restant = await popup.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-pending', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('captures').objectStore('captures').count();
          g.onsuccess = () => res(g.result);
        };
      }),
  );
  ok(restant === 0, `${N} · les captures sont retirées du navigateur après l’envoi (${restant})`);
  await ctx.close();
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await jouer({ nom: 'nouvelle démo', coupe: 'steps', flou: true });
  await jouer({ nom: 'ajout à une démo', coupe: 'hotspots', ajout: '22222222-2222-4222-8222-222222222222' });
  await jouer({
    nom: 'ajout depuis l’éditeur',
    coupe: 'steps',
    ajout: '22222222-2222-4222-8222-222222222222',
    editeur: true,
  });
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

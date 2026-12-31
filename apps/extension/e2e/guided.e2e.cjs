/**
 * L26-04 : capture guidée d'une démo créée depuis un modèle. La popup propose « Compléter : … », la
 * barre affiche « n / N · titre » (« Étape à capturer : … » en nom accessible), dit quand tout est capturé, et
 * l'envoi remplit les étapes « À capturer »
 * (sans créer de démo). Données fictives, faux Supabase (mock-supabase.cjs).
 * Usage : comme capture.e2e.cjs, puis node e2e/guided.e2e.cjs
 */
const { chromium } = require('playwright');
// L'éditeur s'ouvre après l'envoi sur le faux serveur : construction vérifiée avant tout
require('./build-app-url.cjs')();
(async () => {
  const path = require('path');
  const os = require('os');
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(
    require('fs').mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')),
    {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    },
  );
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  // Journal du faux serveur partagé avec les autres suites : seules les requêtes de ce test comptent
  const from = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const page = await ctx.newPage();
  await page.goto('http://localhost:54400/crm');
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
  // Comme dans le vrai popup, l'onglet actif est la page à capturer (sinon la destination est masquée)
  await page.bringToFront();
  await popup.reload();
  await popup.waitForSelector('#dest-row:not([hidden])');
  // L60 §1 : la démo à compléter se choisit dans la destination (« Changer »)
  // Recette UX lot E : plus de liste « Démo » dans « Nouvelle démo » ; la démo à compléter est en tête de
  // « Ajouter à une démo », avec la pastille « n étapes à capturer »
  await popup.click('#dest-change');
  await popup.click('#dest-kind [data-value="new"]');
  const newTab = {
    lists: await popup.locator('#dest [role="listbox"]:visible, #dest button#fill').count(),
    texts: await popup.locator('#dest').innerText(),
  };
  await popup.click('#dest-kind [data-value="append"]');
  const first = popup.locator('#demos [role="option"]').first();
  await first.waitFor();
  const firstRow = {
    id: await first.getAttribute('data-demo'),
    text: (await first.innerText()).replace(/\s+/g, ' '),
    todo: await first.locator('.todo').innerText(),
  };
  // Retours client 0.3.3 : choisir la démo ramène à la vue précédente ; l'aide se relit en revenant
  await first.click();
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.click('#dest-change');
  const help = await popup.locator('#demos-h').innerText();
  // La vidéo crée toujours une nouvelle démo : sa ligne reste visible, grisée, avec la raison
  await popup.click('#dest-back');
  const video = popup.locator('.mode[data-mode="video"]');
  const videoRow = { off: await video.getAttribute('aria-disabled'), text: await video.innerText() };
  const destLine = await popup.locator('#dest-text').innerText();
  const noTitle = (await popup.locator('#title').count()) === 0;
  if (process.env.SHOTS_DIR)
    await popup.screenshot({ path: `${process.env.SHOTS_DIR}/l26-04-extension-popup.png` });
  const tabId = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  const fill = {
    demoId: '33333333-3333-3333-3333-333333333333',
    title: 'Prise en main',
    steps: [
      { id: 's-a', title: 'Se connecter' },
      { id: 's-b', title: 'Repérer le menu' },
    ],
  };
  await popup.evaluate(
    async ([tabId, fill]) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: '11111111-1111-1111-1111-111111111111',
        title: '',
        tabId,
        fill,
      }),
    [tabId, fill],
  );
  await page.bringToFront();
  await page.waitForTimeout(900);
  const badge1 = await page.locator('[data-fd-ui] .chips').textContent();
  // La puce doit être affichée, pas seulement remplie : c'est elle qui dit quelle étape capturer
  const chipShown = () =>
    page.locator('[data-fd-ui] .chips').evaluate((c) => {
      const r = c.getBoundingClientRect();
      return !c.hidden && getComputedStyle(c).display !== 'none' && r.width >= 100 && r.height > 0;
    });
  const shown1 = await chipShown();
  // Une seule puce, coupée au-delà de 200 px (recette l60-lot-d)
  const chipCss = await page
    .locator('[data-fd-ui] .chips')
    .evaluate((c) => [getComputedStyle(c).maxWidth, getComputedStyle(c).textOverflow].join(' '));
  if (process.env.SHOTS_DIR)
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/l26-04-extension-barre.png` });
  await page.click('#go');
  await page.waitForTimeout(2500);
  const badge2 = await page.locator('[data-fd-ui] .chips').textContent();
  const shown2 = await chipShown();
  // Nom accessible et infobulle de la puce : la phrase entière (recette UX du lot 10)
  const chipNames = await page
    .locator('[data-fd-ui] .chips')
    .evaluate((c) => [c.getAttribute('aria-label'), c.title].join(' | '));
  // Dernière étape à capturer prise : une carte le dit une fois, avec « Continuer »
  const cardOf = () =>
    page.evaluate(() => {
      const r = [...document.querySelectorAll('[data-fd-ui]')]
        .map((h) => h.shadowRoot)
        .find((x) => x?.querySelector('.bar'));
      const c = r.querySelector('.card');
      if (c.hidden) return null;
      return {
        title: c.querySelector('b').textContent.trim(),
        sub: c.querySelector('small').textContent.trim(),
        buttons: [...c.querySelectorAll('button')].filter((b) => !b.hidden).map((b) => b.textContent.trim()),
        terminer: [...r.querySelectorAll('button')].filter(
          (b) => b.getClientRects().length > 0 && b.textContent.trim() === 'Terminer',
        ).length,
        primary: c.querySelector('button.pri')?.textContent.trim() ?? null,
        // Recette UX du lot 12 : une réussite porte circle-check en couleur de succès
        okIcon: !!c.querySelector('.th.ok svg.lucide-circle-check'),
        role: c.getAttribute('role'),
        // Aucune phrase coupée : le titre et la ligne tiennent en entier, les boutons ne les recouvrent pas
        whole: [c.querySelector('b'), c.querySelector('small')].every(
          (e) => e.scrollWidth <= e.clientWidth + 1,
        ),
        clear:
          c.querySelector('.tx').getBoundingClientRect().right <=
          c.querySelector('button.undo').getBoundingClientRect().left + 1,
      };
    });
  await page.click('h1');
  await page.waitForTimeout(2500);
  const done = await cardOf();
  const chipAfter = await page.locator('[data-fd-ui] .chips').evaluate((c) => c.hidden);
  // Un raté ne part pas seul ; cette carte non plus : encore là après 3 s, « Continuer » la ferme
  await page.waitForTimeout(3000);
  const doneStill = await cardOf();
  // X3-03 : « Continuer » est maintenant le seul bouton de la carte
  await page.locator('[data-fd-ui] .card button:visible').click();
  await page.waitForTimeout(300);
  const doneClosed = await cardOf();
  // Un clic de plus : une étape ajoutée à la fin, et la carte ne revient pas
  await page.mouse.click(640, 420);
  await page.waitForTimeout(2500);
  const afterExtra = await cardOf();
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#state.is-done');
  // Vérification : seule la capture prise après les 2 étapes à remplir porte « Nouvelle étape »
  const newMarks = await review
    .locator('.rv-cap')
    .evaluateAll((rows) => rows.map((r) => r.querySelector('.rv-cap__new')?.textContent.trim() ?? ''));
  // « Retirer » : pas sur les captures qui remplissent une étape de la démo (leur rang compte), seulement sur
  // la capture en plus
  const retirer = await review
    .locator('.rv-cap')
    .evaluateAll((rows) =>
      rows.map((r) => r.querySelector('[data-remove]')?.getAttribute('aria-label') ?? ''),
    );
  await review.click('#send');
  await review.waitForURL(/33333333-3333-3333-3333-333333333333/, { timeout: 15000 }).catch(() => {});
  const finalUrl = review.url();
  const log = (await (await fetch('http://localhost:54400/__log')).json()).slice(from);
  await ctx.close();
  const ok = (cond, label) => {
    console.log(`${cond ? 'ok' : 'NOT OK'} - ${label}`);
    if (!cond) process.exitCode = 1;
  };
  const sp = (s) => (s || '').replace(/[  ]/g, ' ');
  ok(
    newTab.lists === 0 && !/Démo\s*\n\s*Nouvelle démo|Compléter/.test(newTab.texts),
    'popup : l’onglet « Nouvelle démo » n’a pas de liste « Démo »',
  );
  ok(
    firstRow.id === '33333333-3333-3333-3333-333333333333' &&
      /Prise en main/.test(firstRow.text) &&
      sp(firstRow.todo) === '2 étapes à capturer',
    `popup : démo à compléter en tête de « Ajouter à une démo », pastille « 2 étapes à capturer » (${firstRow.text})`,
  );
  ok(
    sp(help) === 'Chaque clic remplit l’étape « À capturer » suivante.',
    `popup : aide de la démo à compléter (« ${help} »)`,
  );
  ok(
    videoRow.off === 'true' && /Vidéo : nouvelle démo seulement/.test(sp(videoRow.text)),
    `popup : Vidéo grisée avec la raison quand la destination est une démo existante (${sp(videoRow.text)})`,
  );
  ok(
    destLine === 'Dans Acme · Prise en main' && noTitle,
    `popup : destination « ${destLine} », pas de titre à saisir`,
  );
  ok(sp(badge1) === '1 / 2 · Se connecter', `barre : compteur d’abord, « 1 / 2 · Se connecter » (${badge1})`);
  ok(chipCss === '280px ellipsis', `puce unique, 280 px au plus, « … » (${chipCss})`);
  ok(
    sp(chipNames) ===
      'Étape à capturer : Repérer le menu (2 / 2) | Étape à capturer : Repérer le menu (2 / 2)',
    `puce : « Étape à capturer : … » en nom accessible et en infobulle (${chipNames})`,
  );
  ok(
    done?.title === 'Toutes les étapes sont capturées' &&
      done.sub === 'Les clics suivants ajouteront des étapes à la fin.' &&
      // Revue du 31/12 (X3-03) : la carte ne répète plus « Terminer », seul bouton principal de la barre
      done.buttons.join('|') === 'Continuer' &&
      done.terminer === 1 &&
      // CB-03 : aucun bouton plein dans la carte, le seul « Terminer » plein est celui de la barre
      done.primary === null &&
      done.okIcon &&
      done.role === 'status' &&
      done.whole &&
      done.clear &&
      chipAfter,
    `dernière étape capturée : carte « Toutes les étapes sont capturées », un seul bouton « Continuer », un seul « Terminer » (celui de la barre), puce retirée (${JSON.stringify(done)})`,
  );
  ok(
    doneStill?.title === 'Toutes les étapes sont capturées' && doneClosed === null,
    `la carte reste affichée, « Continuer » la ferme (${JSON.stringify(doneStill?.title)} puis ${JSON.stringify(doneClosed)})`,
  );
  ok(
    afterExtra?.title !== 'Toutes les étapes sont capturées',
    `un clic de plus : la carte ne revient pas (${JSON.stringify(afterExtra?.title)})`,
  );
  ok(
    newMarks.length === 3 && newMarks.filter(Boolean).length === 1 && newMarks.at(-1) === 'Nouvelle étape',
    `vérification : la capture en plus porte « Nouvelle étape », pas les deux étapes remplies (${JSON.stringify(newMarks)})`,
  );
  ok(
    retirer.length === 3 && retirer[0] === '' && retirer[1] === '' && retirer[2] === 'Retirer la capture 3',
    `vérification : « Retirer » seulement sur la capture en plus, pas sur les étapes remplies (${JSON.stringify(retirer)})`,
  );
  ok(
    shown1 && shown2,
    `la puce « Étape à capturer » est affichée dans la barre, à chaque étape (${shown1}, ${shown2})`,
  );
  ok(sp(badge2) === '2 / 2 · Repérer le menu', `barre : 2 / 2 après un clic (${badge2})`);
  ok(!log.some((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/demos')), 'aucune nouvelle démo');
  const patch = log.find((l) => l.m === 'PATCH' && l.u.startsWith('/rest/v1/steps') && l.u.includes('s-a'));
  const body = patch ? JSON.parse(patch.body) : {};
  ok(
    body.to_capture === false && /^1111.*\/s-a-/.test(body.image_path || ''),
    'étape « À capturer » remplie',
  );
  ok(!('title' in body), 'titre du modèle gardé');
  ok(
    log.some((l) => l.m === 'PATCH' && l.u.startsWith('/rest/v1/hotspots') && l.u.includes('h-1')),
    'bulle replacée',
  );
  ok(finalUrl.includes('33333333'), 'retour à la démo complétée');
})();

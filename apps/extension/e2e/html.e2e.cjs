/**
 * A8 : capture HTML de bout en bout (faux Supabase, mock-supabase.cjs). Usage : comme
 * capture.e2e.cjs, puis node e2e/html.e2e.cjs. SHOTS_DIR pour les captures.
 */
const { chromium } = require('playwright');
// L'éditeur s'ouvre après l'envoi sur le faux serveur : construction vérifiée avant tout
require('./build-app-url.cjs')();
const ui = require('./popup-ui.cjs');
const fs = require('fs');
const path = require('path');
const os = require('os');
const WS = '11111111-1111-1111-1111-111111111111';
(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const start = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const getLog = async () => (await (await fetch('http://localhost:54400/__log')).json()).slice(start);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    colorScheme: process.env.THEME === 'dark' ? 'dark' : 'light',
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const sfx = process.env.THEME === 'dark' ? '-sombre' : '';
  const shot = (p, name, fullPage = false) =>
    process.env.SHOTS_DIR && p.screenshot({ path: `${process.env.SHOTS_DIR}/${name}${sfx}.png`, fullPage });
  const results = [];
  const ok = (cond, label) => results.push([!!cond, label]);
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto('http://localhost:54400/page');
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 340, height: 900 });
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  // L49 §2.1 : réglage de l'espace ; « Capture HTML » visible, désactivée, avec la raison
  const rule = (r) =>
    fetch('http://localhost:54400/__html-capture', { method: 'POST', body: JSON.stringify(r) });
  const htmlCard = async () => {
    // L'onglet actif est la page à capturer (le popup est ouvert ici dans un onglet en arrière-plan)
    await page.bringToFront();
    await popup.reload();
    await popup.waitForSelector('#setup:not([hidden])');
    await popup.waitForTimeout(400);
    // L60 §1 : la ligne reste visible, grisée ; sa phrase dit la raison
    const types = await ui.modes(popup);
    const html = types.filter((t) => t.mode === 'html' || t.mode === 'sandbox');
    return {
      disabled: html.every((t) => t.disabled),
      clicks: !types.find((t) => t.mode === 'clicks').disabled,
      help: html[0].desc,
      same: html[0].desc === html[1].desc,
    };
  };
  await rule({ mode: 'disabled', domains: [] });
  let hc = await htmlCard();
  ok(
    hc.disabled && hc.same && hc.help === 'Désactivé par l’espace',
    'L49 : HTML et Sandbox grisés, phrase « Désactivé par l’espace »',
  );
  await rule({ mode: 'domains', domains: ['app.example.com'] });
  hc = await htmlCard();
  ok(
    hc.disabled && hc.help === 'Non autorisé sur localhost',
    `L49 : domaine hors liste, raison (${hc.help})`,
  );
  ok(hc.clicks, 'L49 : capture d’écran toujours proposée');
  await rule({ mode: 'allowed', domains: [] });
  hc = await htmlCard();
  ok(
    !hc.disabled && hc.help === 'La vraie page, nette et cliquable. Pour montrer un écran dans le détail.',
    'L49 : autorisées, « Page interactive » et « Sandbox » actives',
  );
  await shot(popup, 'l20-00-popup-html');

  const tabId = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'HTML',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const waitSteps = async (n) => {
    for (let i = 0; i < 40; i++) {
      if ((await status()).steps >= n) return true;
      await page.waitForTimeout(250);
    }
    return false;
  };
  ok(await waitSteps(1), 'page de départ capturée au démarrage');
  // r077 : la première page finie, la bulle dit « Prête » (coche), et « Ajouter cette page » redevient disponible
  const toastOf = () =>
    page.evaluate(() => {
      const r = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot).shadowRoot;
      const t = r.querySelector('.toast');
      return {
        shown: !t.hidden,
        role: t.getAttribute('role'),
        title: t.querySelector('b')?.textContent ?? t.textContent,
        hint: t.querySelector('small')?.textContent ?? '',
        icon: t.querySelector('.xtl')?.className ?? '',
        add: r.querySelector('.cap').getAttribute('aria-disabled'),
        dot: getComputedStyle(r.querySelector('.dot')).backgroundColor,
        card: !r.querySelector('.card').hidden,
        // L64 §4 : la bulle suit l'apparence de la barre (même fond, même couleur de texte, une ombre)
        look: [
          getComputedStyle(t).backgroundColor,
          getComputedStyle(t).color,
          getComputedStyle(t).boxShadow !== 'none',
        ].join(' | '),
        barLook: [
          getComputedStyle(r.querySelector('.bar')).backgroundColor,
          getComputedStyle(r.querySelector('.bar')).color,
          true,
        ].join(' | '),
      };
    });
  await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll('[data-fd-ui]')]
          .find((e) => e.shadowRoot)
          ?.shadowRoot.querySelector('.toast b')?.textContent === 'Prête',
      null,
      { timeout: 5000 },
    )
    .catch(() => undefined);
  const ready = await toastOf();
  ok(
    ready.shown &&
      ready.role === 'status' &&
      ready.title === 'Prête' &&
      ready.hint === 'Cliquez, saisissez ou changez de page.' &&
      /xok2/.test(ready.icon) &&
      ready.add === null &&
      !ready.card,
    `r077 : première page finie, bulle « Prête » avec une coche (${JSON.stringify(ready)})`,
  );
  ok(
    ready.look === ready.barLook,
    `L64 §4 : la bulle « Prête » a le fond, la couleur de texte et l’ombre de la barre (${ready.look} ; barre ${ready.barLook})`,
  );
  const bar = await page.evaluate(() => {
    const host = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot);
    return {
      label: host?.shadowRoot.querySelector('[role=toolbar]')?.getAttribute('aria-label'),
      n: host?.shadowRoot.querySelector('.pill')?.textContent,
      name: host?.shadowRoot.querySelector('.nm')?.textContent,
      note: host?.shadowRoot.querySelector('.mnote')?.textContent,
      add: host?.shadowRoot.querySelector('.cap')?.textContent,
    };
  });
  ok(
    bar.label === 'Capture en cours · Page interactive' &&
      bar.n === '1 page' &&
      bar.name === 'Page interactive' &&
      bar.note === 'Chaque nouvel écran devient une étape' &&
      bar.add === 'Ajouter cette page',
    `barre (L60 §2, 0.4.26) : « Page interactive », pastille « ${bar.n} », « Chaque nouvel écran devient une étape », « Ajouter cette page »`,
  );
  // Même géométrie que les autres modes : 48 px, contrôles de 36 px sur le même centre
  const geo = await page.evaluate(() => {
    const b = [...document.querySelectorAll('[data-fd-ui]')]
      .find((e) => e.shadowRoot)
      .shadowRoot.querySelector('.bar');
    const r = b.getBoundingClientRect();
    const ctl = [...b.querySelectorAll(':scope > button, .mid > button')];
    return {
      h: Math.round(r.height),
      hs: ctl.map((e) => Math.round(e.getBoundingClientRect().height)),
      ok: ctl.every((e) => Math.abs(e.getBoundingClientRect().top + 18 - (r.top + r.height / 2)) <= 1),
    };
  });
  ok(
    geo.h === 48 && geo.hs.every((h) => h === 36) && geo.ok,
    `barre HTML : 48 px, contrôles de 36 px centrés (${JSON.stringify(geo)})`,
  );
  // L60 §1 : la mention d'autorisation est dans le popup, une fois (popup.e2e) ; plus sur la page
  const notice = await page.evaluate(() => {
    const host = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot);
    return !!host?.shadowRoot.querySelector('.notice');
  });
  ok(!notice, 'L49 §6 : la mention ne recouvre plus la page');
  // Pause : un clic ne crée pas d'étape ; la page chargée n'est pas ajoutée
  await page.keyboard.press('Alt+Shift+P');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-fd-ui]')]
        .find((e) => e.shadowRoot)
        ?.shadowRoot.querySelector('.nm')?.textContent === 'En pause',
  );
  await page.click('a[href="/page2"]');
  await page.waitForURL(/page2/);
  await page.waitForTimeout(1500);
  ok((await status()).steps === 1, 'Pause : la page ouverte par le clic n’est pas ajoutée');
  await page.goBack();
  await page.waitForURL(/\/page$/);
  await page.waitForTimeout(800);
  await page.evaluate(() =>
    [...document.querySelectorAll('[data-fd-ui]')]
      .find((e) => e.shadowRoot)
      .shadowRoot.querySelector('.pause')
      .click(),
  );
  await page.waitForTimeout(400);
  ok(!(await status()).paused, 'Reprendre : la capture HTML reprend');
  await page.click('a[href="/page2"]');
  await page.waitForURL(/page2/);
  ok(await waitSteps(2), 'page suivante capturée après le clic');
  const cardOf = () =>
    page.evaluate(() => {
      const c = [...document.querySelectorAll('[data-fd-ui]')]
        .find((e) => e.shadowRoot)
        .shadowRoot.querySelector('.card');
      return c.hidden
        ? null
        : {
            kind: c.dataset.kind,
            title: c.querySelector('b').textContent,
            sub: c.querySelector('small').textContent,
            button: c.querySelector('.undo').textContent,
          };
    });
  // r079 : un clic qui ne change rien : pas d'étape, une carte le dit (5 s), avec « Ajouter quand même »
  await page.locator('#rien').click();
  await page.waitForTimeout(1800);
  const none = await cardOf();
  ok(
    !!none &&
      none.kind === 'info' &&
      none.title === 'Ce clic n’a rien changé' &&
      none.sub === 'Aucune étape ajoutée' &&
      none.button === 'Ajouter quand même' &&
      (await status()).steps === 2,
    `r079 : clic sans effet, carte « Ce clic n’a rien changé », pas d’étape (${JSON.stringify(none)})`,
  );
  // Affichée 1,5 s après le clic, pour 5 s : encore là à 5 s du clic, partie à 7 s
  await page.waitForTimeout(3200);
  const kept = await cardOf();
  await page.waitForTimeout(2000);
  ok(
    kept?.kind === 'info' && !(await cardOf()),
    'r079 : la carte du clic sans effet reste 5 s, puis disparaît',
  );
  // r079 : un clic dans un champ ne fait pas d'étape seul ; la saisie devient une étape en quittant le champ
  await page.locator('input[name=q]').click();
  await page.locator('input[name=q]').fill('song');
  await page.waitForTimeout(1800);
  ok(
    (await status()).steps === 2 && !(await cardOf()),
    'r079 : clic et frappe dans un champ, pas encore d’étape',
  );
  await page.keyboard.press('Tab');
  ok(await waitSteps(3), 'r079 : en quittant le champ, la saisie devient une étape');
  await page
    .waitForFunction(
      () => {
        const r = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot)?.shadowRoot;
        return r && !r.querySelector('.card').hidden;
      },
      null,
      { timeout: 5000 },
    )
    .catch(() => undefined);
  const typedCard = await cardOf();
  ok(
    typedCard?.title === 'Étape 3 capturée' && typedCard.sub === 'Saisie «\u202fsong\u202f»',
    `r079 : carte « Étape 3 capturée », « Saisie « song » » (${JSON.stringify(typedCard)})`,
  );
  // L60 §2 : « Annuler » retire la page, puis on la reprend par « Ajouter cette page »
  await page.evaluate(() =>
    [...document.querySelectorAll('[data-fd-ui]')]
      .find((e) => e.shadowRoot)
      .shadowRoot.querySelector('.card .undo')
      .click(),
  );
  await page.waitForTimeout(600);
  ok((await status()).steps === 2, '« Annuler » retire la dernière page');
  // r077 : dès le clic sur « Ajouter cette page », la bulle « Ajout de la page… » reste tant que la page se copie
  const adding = await page.evaluate(() => {
    const r = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot).shadowRoot;
    r.querySelector('.cap').click();
    const t = r.querySelector('.toast');
    return {
      shown: !t.hidden,
      role: t.getAttribute('role'),
      title: t.querySelector('b')?.textContent,
      hint: t.querySelector('small')?.textContent,
      icon: t.querySelector('.xtl')?.className,
      add: r.querySelector('.cap').getAttribute('aria-disabled'),
      dot: getComputedStyle(r.querySelector('.dot')).backgroundColor,
    };
  });
  ok(
    adding.shown &&
      adding.role === 'status' &&
      adding.title === 'Ajout de la page…' &&
      adding.hint === 'Attendez la fin avant de cliquer, saisir ou changer de page.' &&
      /xbusy2/.test(adding.icon) &&
      adding.add === 'true' &&
      adding.dot === 'rgb(199, 119, 0)',
    `r077 : « Ajout de la page… », « Ajouter cette page » indisponible, point orange (${JSON.stringify(adding)})`,
  );
  await page.waitForTimeout(300);
  const still = await toastOf();
  ok(
    still.shown && still.title === 'Ajout de la page…',
    `r077 : la bulle reste affichée pendant la copie, au moins 600 ms (${still.title})`,
  );
  ok(await waitSteps(3), 'page reprise par « Ajouter cette page » après « Annuler »');
  await page
    .waitForFunction(
      () => {
        const r = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot)?.shadowRoot;
        return r && !r.querySelector('.card').hidden;
      },
      null,
      { timeout: 5000 },
    )
    .catch(() => undefined);
  const hcard = await cardOf();
  ok(hcard?.title === 'Étape 3 capturée' && hcard.kind === 'step', `carte « ${hcard?.title} »`);
  await shot(page, 'l20-00-barre-html');
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1280, height: 900 });
  review.on('pageerror', (e) => console.log('# pageerror', e.message));
  await review.waitForSelector('section.grp');
  const pages = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () => res(g.result);
        };
      }),
  );
  ok(pages.length === 3, '3 pages gardées localement');
  ok(
    pages[0].clickSel && /Suivant/.test(pages[0].clickLabel ?? ''),
    `clic vers la page suivante noté (${pages[0].clickLabel})`,
  );
  const p2 = pages[1].html;
  ok(
    pages[1].clickTyped === 'song' && pages[1].clickSel && !/song/.test(pages[1].clickLabel ?? ''),
    `r080 : saisie gardée pour la page 2 (« ${pages[1].clickTyped} », champ « ${pages[1].clickLabel} »)`,
  );
  if (process.env.DEBUG)
    console.log(
      '# p2',
      pages.map((p) => p.url),
      p2.slice(0, 1500),
      JSON.stringify(pages[1].links),
    );
  ok(!/<script|onclick|window\.__x/i.test(p2), 'aucun script ni gestionnaire');
  ok(!/secret|recherche/.test(p2), 'champs vidés (mot de passe, saisie)');
  ok(!/Camille|MARTIN|06 12 34/.test(p2) && /Xxxxxxx XXXXXX/.test(p2), 'données remplacées dans la source');
  ok(/data-fd-blurred/.test(p2) && /blur\(6px\)/.test(p2), 'données floutées');
  ok(/rgb\(163, 25, 91\)/i.test(p2), 'feuille de style externe intégrée');
  ok(/<img[^>]+src="data:image\/webp/.test(p2), 'image intégrée en WebP');
  // Ressources refusées : rien n'est rapporté dans la capture, l'image perd son adresse. Depuis la 0.4.34, elle
  // garde sa place sous la forme d'une zone neutre : un pixel transparent fixe (jamais l'adresse, jamais un octet de
  // la ressource), marqué data-fd-missing
  const PIXEL = 'src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"';
  // Aucun attribut ne garde l'adresse ni un morceau de la ressource : src, srcset, sizes, data-*, style
  const ADRESSE =
    /https?:|localhost|127\.0\.0\.1|trop-lourde|pas-une-image|autre-hote|img\.png|srcset=|sizes=|url\((?!\))/;
  const neutre = (t) =>
    !!t &&
    t.split('src="').length === 2 &&
    t.includes(PIXEL) &&
    /data-fd-missing="image"/.test(t) &&
    !ADRESSE.test(t.replace(PIXEL, ''));
  const tag = (id) => (new RegExp(`<img[^>]*id="${id}"[^>]*>`).exec(p2) || [''])[0];
  ok(
    (p2.match(/src="data:image\//g) || []).length - (p2.split(PIXEL).length - 1) === 1,
    'une seule image intégrée (celle de la page) ; les autres ne portent que le pixel neutre',
  );
  ok(
    neutre(tag('r-hote')),
    `ressource d’un autre hôte interne : non récupérée (${tag('r-hote').slice(0, 60)})`,
  );
  ok(neutre(tag('r-type')), 'adresse d’image qui rend une page : non rapportée');
  ok(!/Contenu réservé fictif/.test(p2), 'le contenu de cette page n’est pas dans la capture');
  ok(neutre(tag('r-poids')), 'ressource de plus de 3 Mo : non rapportée');
  const partout = tag('r-partout');
  ok(
    neutre(partout) &&
      /data-role="logo"/.test(partout) &&
      /alt="Logo"/.test(partout) &&
      /width:\s*40px/.test(partout),
    `image refusée dont l’adresse était aussi dans srcset, sizes, data-* et style : il n’en reste rien, sa place et son texte sont gardés (${partout})`,
  );
  ok(
    !/<source/i.test(p2) && !/trop-lourde|pas-une-image|autre-hote/.test(p2),
    'nulle part dans la copie : ni <source>, ni l’adresse d’une ressource refusée',
  );
  ok(!/<link/i.test(p2), 'aucun chargement externe');
  ok(
    pages[1].links.some((l) => l.sel === '#menu > a:nth-of-type(1)' && /\/page$/.test(l.href)),
    'liens repérés avec sélecteur stable',
  );
  // EXT-02 §2 : écran « Vérifier avant l'envoi » (détail dans html-verification.e2e.cjs)
  const pagesGroup = review.getByRole('region', { name: 'Pages copiées', exact: true });
  await pagesGroup.getByRole('button', { name: 'Voir : Pages copiées' }).click();
  ok(
    await pagesGroup
      .locator('.pth iframe')
      .evaluateAll((f) => f.length === 3 && f.every((x) => x.getAttribute('sandbox') === '')),
    'vignettes en iframe sandbox vide',
  );
  ok(
    /Xxxxxxx/.test(
      (await pagesGroup.frameLocator('li:nth-child(2) iframe').locator('body').textContent()) ?? '',
    ),
    'vignette fidèle à la copie',
  );
  ok(
    (await review.locator('#sumbar .xs-n b').first().textContent()) === '3' &&
      (await review.getByRole('region', { name: 'Données personnelles remplacées' }).count()) === 1,
    'bilan : 3 pages copiées, données remplacées listées',
  );
  ok(
    (await review.textContent('#server')) === 'Le serveur applique les mêmes règles à l’envoi.',
    'note : le serveur applique les mêmes règles',
  );
  ok((await review.textContent('#send')) === 'Envoyer', '« Envoyer »');
  await shot(review, 'l20-00-verification', true);
  await review.getByRole('radio', { name: 'Sandbox' }).click();
  await review.click('#send');
  await review
    .waitForURL(/22222222/, { timeout: 15000 })
    .catch(async () => console.log('# envoi :', await review.textContent('#alert')));
  ok(
    /22222222-2222-2222-2222-222222222222(\/|%2F)edit/.test(review.url()),
    'après envoi : ouverture de l’éditeur',
  );
  const log = await getLog();
  // D16 : chaque page part deux fois, sa copie fixe puis son enregistrement vivant
  const ing = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && !l.live);
  const vivants = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.live);
  ok(
    ing.length === 3 && ing.every((l) => JSON.parse(l.body).workspaceId === WS),
    'pages envoyées à html-ingest',
  );
  ok(vivants.length === 3, `D16 : enregistrement vivant envoyé pour chaque page (${vivants.length})`);
  // L49 §3 : compteurs de la page d'origine envoyés avec chaque page (le serveur recompte de son côté)
  const KEYS = ['scripts', 'handlers', 'frames', 'forms', 'externalLinks', 'piiReplaced', 'other'];
  ok(
    ing.every((l) => {
      const sec = JSON.parse(l.body).security;
      return sec && KEYS.every((k) => Number.isInteger(sec[k]) && sec[k] >= 0);
    }),
    'L49 : compteurs du rapport envoyés avec chaque page',
  );
  const demo = JSON.parse(log.find((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/demos')).body);
  ok(
    demo.kind === 'sandbox' && demo.sandbox?.autoLink === true && demo.sandbox.unlinked === 'toast',
    'démo Sandbox (liaison automatique, message par défaut)',
  );
  const steps = log
    .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'))
    .map((l) => JSON.parse(l.body));
  ok(
    steps.length === 3 && steps.every((s) => s.kind === 'html' && /\.html$/.test(s.html_path)),
    'étapes HTML créées',
  );
  // Page vivante (D16 : toutes) : elle réagit elle-même, le clic capturé ne devient pas un lien
  ok(
    steps.every((x) => !!x.html_live_path) &&
      // Seule exception (règle D16 de htmlUpload) : la page 3 a la même adresse que la page 2, la dernière
      // action de la page 2 (la saisie, r080) reste le chemin vers elle
      steps.every((x, i) =>
        x.html_ops
          .filter((o) => o.op === 'link')
          .every((o) => i === 1 && o.sel === 'input[name="q"]' && o.value === steps[2].id),
      ),
    'D16 : pages vivantes, pas de lien proposé (la page réagit elle-même), sauf vers une page de même adresse',
  );
  ok(demo.sandbox?.start === steps[0]?.id, 'page de départ');
  ok(!log.some((l) => /secret|Camille|06 12 34/.test(l.html ?? '')), 'aucune donnée réelle envoyée');
  await ctx.close();
  for (const [c, l] of results) console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (results.some(([c]) => !c)) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

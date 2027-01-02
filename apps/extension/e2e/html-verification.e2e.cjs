/**
 * EXT-02 §2 : écran « Vérifier avant l'envoi » de la capture HTML (faux Supabase, mock-supabase.cjs, pages
 * fictives /verif et /verif2). Titre obligatoire prérempli, type en segmenté, bilan, pages copiées
 * (« Retirer », annulable), groupes à colonnes fixes, « Pourquoi ? » sur chaque ligne, filtre,
 * D16 (spec sandbox-vivant-verification) : capture vivante, démo HTML comprise. r083 (spec ext-038-retours) : bilan
 * en mots simples (pages · scripts · données personnelles, chacun avec une ligne d'explication), groupes renommés
 * (« Contenus d'autres sites », « Liens vers d'autres sites »), ni « neutralisé » ni « désactivé » à l'écran ;
 * ni groupe Scripts, ni éléments ajoutés par un script, ni encart ;
 * « Garder » une donnée (texte d'origine rétabli à l'envoi) ou un lien externe (fenêtre, opération
 * extlink), lien gardé refusé par le serveur (bandeau de fin d'envoi). Aucune valeur réelle à l'écran.
 * Usage : comme html.e2e.cjs. SHOTS_DIR pour les captures, THEME=dark pour le sombre.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { AxeBuilder } = require(
  require.resolve('@axe-core/playwright', { paths: [path.resolve(__dirname, '../../web')] }),
);
const WS = '11111111-1111-1111-1111-111111111111';
/** Scripts rejoués des deux pages fictives (D16 : tous gardés ; les 4 que la copie fixe ne garde pas). */
const SCRIPTS = '4';
const MOCK = 'http://localhost:54400';
(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const start = (await (await fetch(`${MOCK}/__log`)).json()).length;
  const getLog = async () => (await (await fetch(`${MOCK}/__log`)).json()).slice(start);
  const dark = process.env.THEME === 'dark';
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    colorScheme: dark ? 'dark' : 'light',
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  const shot = (p, name) =>
    process.env.SHOTS_DIR &&
    p.screenshot({
      path: `${process.env.SHOTS_DIR}/${name}-${dark ? 'sombre' : 'clair'}.png`,
      fullPage: true,
    });
  const results = [];
  const ok = (cond, label) => results.push([!!cond, label]);
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  await fetch(`${MOCK}/__html-capture`, {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  // Le faux serveur signale cette adresse : le lien gardé sera refusé à l'envoi
  await fetch(`${MOCK}/__blocked`, {
    method: 'POST',
    body: JSON.stringify(['https://legal.example.com/cg']),
  });
  const page = await ctx.newPage();
  await page.goto(`${MOCK}/verif`);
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
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: '',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const waitSteps = async (n) => {
    for (let i = 0; i < 60; i++) {
      if ((await status()).steps >= n) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  };
  ok(await waitSteps(1), 'page de départ capturée');
  await page.click('#suite');
  await page.waitForURL(/verif2/);
  ok(await waitSteps(2), 'deuxième page capturée');
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const v = await reviewP;
  await v.setViewportSize({ width: 1440, height: 900 });
  const errors = [];
  v.on('pageerror', (e) => errors.push(e.message));
  v.on('dialog', (d) => {
    errors.push(`fenêtre native : ${d.message()}`);
    void d.dismiss();
  });
  await v.locator('section.grp').first().waitFor();
  // 0.4.26 (spec extension-0425-nouvel-utilisateur, P2-7) : les cartes techniques sont repliées derrière
  // « Détails techniques », à chaque ouverture ; ce qui est désactivé et peut être gardé est dit au-dessus
  {
    const tech = await v.evaluate(() => {
      const b = document.querySelector('.tech-btn');
      const vu = (e) => !!e && e.getBoundingClientRect().height > 0;
      const titres = (sel) => [...document.querySelectorAll(sel)].map((h) => h.textContent.trim());
      return {
        bouton: b?.textContent.trim(),
        ouvert: b?.getAttribute('aria-expanded'),
        controle: b?.getAttribute('aria-controls'),
        chevron: !!b?.querySelector('svg'),
        visibles: titres('section.grp h2').filter((_, i) => vu(document.querySelectorAll('section.grp')[i])),
        replies: titres('#tech section.grp h2'),
        note: document.getElementById('tech-note')?.hidden
          ? ''
          : document.getElementById('tech-note')?.textContent.replace(/\s+/g, ' ').trim(),
        avantServeur:
          !!b &&
          !!(b.compareDocumentPosition(document.getElementById('server')) & Node.DOCUMENT_POSITION_FOLLOWING),
      };
    });
    ok(
      tech.bouton === 'Détails techniques' &&
        tech.ouvert === 'false' &&
        tech.controle === 'tech' &&
        tech.chevron &&
        tech.avantServeur &&
        tech.replies.length > 0 &&
        !tech.visibles.some((t) => tech.replies.includes(t)) &&
        tech.visibles.includes('Pages copiées'),
      `0.4.26 : « Détails techniques » replié à l’ouverture ; restent visibles ${tech.visibles.join(', ')} ; repliés ${tech.replies.join(', ')}`,
    );
    ok(
      /^(1 lien|\d+ liens)( et (1 contenu|\d+ contenus) d’autres sites)? (est désactivé\. Vous pouvez le garder|sont désactivés\. Vous pouvez les garder) dans les détails techniques\.$/.test(
        tech.note,
      ),
      `0.4.26 : ce qui est désactivé et peut être gardé est dit au-dessus du bouton (${tech.note})`,
    );
    await v.locator('.tech-btn').click();
    ok(
      (await v.locator('.tech-btn').getAttribute('aria-expanded')) === 'true' &&
        (await v.locator('#tech').isVisible()),
      '0.4.26 : un clic déplie les détails techniques',
    );
  }
  const group = (name) => v.getByRole('region', { name, exact: true });
  // r083 : trois cases dans l'ordre pages · scripts · données personnelles ; on lit le chiffre de chacune
  const sum = async () =>
    Object.fromEntries(
      (await v.$$eval('#sumbar > div', (ds) => ds.map((d) => d.querySelector('.xs-n b').textContent))).map(
        (n, i) => [['Pages copiées', 'Scripts rejoués', 'Données remplacées'][i], n],
      ),
    );
  const tiles = () =>
    v.$$eval('#sumbar > div', (ds) =>
      ds.map((d) => `${d.querySelector('dt').textContent} · ${d.querySelector('dd').textContent}`),
    );
  const box = (l) =>
    l.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    });

  // ----- En-tête, titre et type -----
  ok(
    (await v.title()) === 'Vérifier avant l’envoi' &&
      (await v.locator('h1').innerText()) === 'Vérifier avant l’envoi',
    'titre de la page',
  );
  const title = v.getByLabel('Titre de la démo');
  ok(
    /^Capture du (1er|\d{1,2}) \S+ \d{4}$/.test(await title.inputValue()),
    `titre prérempli (${await title.inputValue()})`,
  );
  const radios = v.getByRole('radiogroup', { name: 'Montrer ces pages comme' }).getByRole('radio');
  const cartes = () =>
    v.evaluate(() =>
      [...document.querySelectorAll('#kind [role=radio]')].map((c) => ({
        nom: c.querySelector('b').textContent,
        ligne: c.querySelector('.show-d').textContent,
        choisie: c.getAttribute('aria-checked') === 'true',
        bordure: getComputedStyle(c).borderTopWidth,
        teinte: getComputedStyle(c.querySelector('.show-ic')).color,
        fond: getComputedStyle(c).backgroundColor,
        icone: !!c.querySelector('.show-ic svg'),
      })),
    );
  const c1 = await cartes();
  ok(
    c1.map((c) => `${c.nom} · ${c.ligne}`).join('|') ===
      'Page interactive · Le visiteur suit vos étapes|Sandbox · Le visiteur explore librement' &&
      c1[0].choisie &&
      c1.every((c) => c.icone),
    `E10 : deux cartes radio « Page interactive » / « Sandbox », chacune avec son icône et sa ligne, type prérempli (${JSON.stringify(c1.map((c) => c.nom))})`,
  );
  ok(
    c1[0].bordure === '2px' &&
      c1[1].bordure === '1px' &&
      c1[0].fond !== c1[1].fond &&
      c1[0].teinte !== c1[1].teinte,
    `E10 : la carte choisie porte trois signaux (bordure de 2 px, fond, icône teintée), l’autre aucun (${c1.map((c) => `${c.bordure}/${c.fond}`).join(' ')})`,
  );
  // E10 : une seule ligne sous les cartes, reliée à elles, qui ne change plus avec le type
  const aide = async () => ({
    texte: (await v.locator('#kind-help').innerText()).replace(/\s+/g, ' ').trim(),
    relie: await v
      .getByRole('radiogroup', { name: 'Montrer ces pages comme' })
      .getAttribute('aria-describedby'),
    live: await v.locator('#kind-help').getAttribute('aria-live'),
  });
  const aide1 = await aide();
  await radios.nth(1).click();
  const aide2 = await aide();
  const c2 = await cartes();
  await radios.first().click();
  ok(
    aide1.texte === 'Même capture dans les deux cas : vous pouvez changer.' &&
      aide2.texte === aide1.texte &&
      aide1.relie === 'kind-help' &&
      aide1.live === null &&
      c2[1].choisie &&
      c2[1].bordure === '2px' &&
      c2[0].bordure === '1px',
    `E10 : « Même capture dans les deux cas » sous les cartes, reliée par aria-describedby, la même pour les deux types (${aide1.texte})`,
  );
  await radios.first().focus();
  await v.keyboard.press('ArrowRight');
  ok(
    (await radios.nth(1).getAttribute('aria-checked')) === 'true' &&
      (await v.evaluate(() => document.activeElement?.dataset.kind)) === 'sandbox',
    'type : → choisit « Sandbox », focus suivi',
  );
  const tb = await box(title);
  const kb = await box(v.getByRole('radiogroup', { name: 'Montrer ces pages comme' }));
  ok(tb.h === 40 && Math.abs(tb.y - kb.y) <= 1, 'titre et type sur une ligne à 1 440 px');

  // ----- Bilan et groupes -----
  const s0 = await sum();
  ok(
    Object.keys(s0).join('|') === 'Pages copiées|Scripts rejoués|Données remplacées' &&
      s0['Pages copiées'] === '2' &&
      s0['Scripts rejoués'] === SCRIPTS &&
      s0['Données remplacées'] === '3',
    `bilan D16 : Pages copiées · Scripts rejoués · Données remplacées (${JSON.stringify(s0)})`,
  );
  {
    const t = await tiles();
    ok(
      t.join('|') ===
        [
          '2\u00a0pages · copiées telles que vous les avez vues',
          // 0.4.29 (spec extension-spa-0428-retours, P1-1) : le texte ne promet plus que la page réagira
          `${SCRIPTS}\u00a0scripts · gardés\u00a0: la démo essaiera de rejouer la page. Si elle ne redémarre pas, elle s’affichera telle qu’à la capture.`,
          '3\u00a0données personnelles · remplacées par des données fictives, pour ne pas les publier',
        ].join('|'),
      `r083 : bilan en mots simples, une ligne d’explication par case (${t.join(' | ')})`,
    );
  }
  ok(
    (await v.locator('#note').isHidden()) &&
      (await v.locator('#intro').innerText()) ===
        'Voici ce que contient votre démo, et ce que TutoClick a changé pour qu’elle se comporte comme le site sans rien publier de réel. Vous n’avez rien à faire, sauf si vous voulez garder un élément.',
    'D16 : pas d’encart ; r083 : intro en mots simples',
  );
  {
    const w = await v.$$eval('#sumbar > div', (ds) =>
      ds.map((d) => Math.round(d.getBoundingClientRect().width)),
    );
    ok(
      w.length === 3 && Math.max(...w) - Math.min(...w) <= 1,
      `D16 : trois compteurs, trois colonnes égales à 1 440 px (${w.join(', ')})`,
    );
  }
  {
    const sub = async (g) => (await group(g).locator('.gh2 .mu').first().innerText()).trim();
    const subs = {
      'Données personnelles remplacées': 'Noms, e-mails, numéros… remplacés par des données fictives',
      Formulaires: 'Ils se remplissent comme sur le site\u202f; l’envoi est simulé, rien ne part',
      'Contenus d’autres sites':
        'Vidéos, cartes, discussions intégrées\u00a0: un encadré les remplace dans la démo',
      'Liens vers d’autres sites':
        'Visibles, mais ils ne s’ouvrent pas\u00a0: le visiteur reste dans la démo',
    };
    const bad = [];
    for (const [g, want] of Object.entries(subs))
      if ((await sub(g)) !== want) bad.push(`${g} : ${await sub(g)}`);
    ok(bad.length === 0, `r083 : sous-titres des groupes en mots simples (${bad.join(' ; ')})`);
  }
  const names = await v.locator('section.grp h2').allInnerTexts();
  ok(
    names.join('|') ===
      'Pages copiées|Données personnelles remplacées|Formulaires|Contenus d’autres sites|Liens vers d’autres sites',
    `D16 : groupes dans l’ordre, sans Scripts ni éléments ajoutés (${names.join(', ')})`,
  );
  ok(
    (await v.locator('section.grp .cnt').allInnerTexts()).join('|') === '2|3|1|1|3',
    `compteurs sur toutes les pages (${(await v.locator('section.grp .cnt').allInnerTexts()).join(', ')})`,
  );
  ok(
    (await v.locator('section.grp .lst').count()) === 0,
    'groupes repliés par défaut (aucune page trop lourde)',
  );
  ok(
    (await v.getByRole('button', { name: /^Pourquoi \?/ }).count()) === 4 &&
      (await group('Pages copiées')
        .getByRole('button', { name: /^Pourquoi/ })
        .count()) === 0,
    '« Pourquoi ? » sur chacun des quatre groupes',
  );
  // Colonnes fixes : compteur, « Pourquoi ? » et bouton au même endroit dans chaque en-tête
  const xs = await v.$$eval('section.grp .gh2', (hs) =>
    hs.map((h) =>
      [...h.children]
        .slice(2)
        .map((c) => Math.round(c.getBoundingClientRect().x))
        .join(','),
    ),
  );
  ok(new Set(xs).size === 1, `colonnes alignées d’un groupe à l’autre (${xs[0]})`);
  await shot(v, 'verification-resume');

  // ----- « Pourquoi ? » d'un groupe -----
  const formsG = group('Formulaires');
  const gwhy = formsG.getByRole('button', { name: 'Pourquoi ? Formulaires' });
  await gwhy.click();
  ok(
    (await gwhy.getAttribute('aria-expanded')) === 'true' &&
      /rien ne part/.test(await formsG.locator('.why').innerText()) &&
      (await v.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
        'Pourquoi ? Formulaires',
    '« Pourquoi ? » déplie l’explication du groupe (D16 : succès fictif), focus gardé',
  );
  await gwhy.click();

  // ----- Données personnelles : rien de réel à l'écran, « Garder » direct -----
  const pii = group('Données personnelles remplacées');
  await pii.getByRole('button', { name: 'Voir : Données personnelles remplacées' }).click();
  const piiRows = pii.locator('li.el2');
  const piiNames = await piiRows.locator('.tx b').allInnerTexts();
  ok(
    piiNames.length === 3 &&
      piiNames.some((n) => /^E-mail · «\u00a0c••••@••••\.example\u00a0»$/.test(n)) &&
      piiNames.some((n) => /^Nom · /.test(n)) &&
      piiNames.some((n) => /^Téléphone · /.test(n)),
    `données : type et valeur masquée (${piiNames.join(' | ')})`,
  );
  ok(
    !/Camille|MARTIN|camille\.martin|06 12 34/.test(await v.locator('main').innerText()),
    'aucune valeur réelle à l’écran',
  );
  ok(
    (await piiRows.locator('.st2').allInnerTexts()).every((t) => t === 'Remplacé') &&
      (await piiRows.locator('.tx .mu').allInnerTexts()).some((t) => t === '1. Fiche client') &&
      (await piiRows.locator('.tx .mu').allInnerTexts()).some((t) => t === '2. Agenda'),
    'données : statut « Remplacé », page d’origine en source',
  );
  const mail = piiRows.filter({ hasText: 'E-mail' });
  await mail.getByRole('button', { name: /^Garder : E-mail/ }).click();
  ok(
    (await mail.locator('.st2').innerText()).trim() === 'Gardé' &&
      (await mail.getByRole('button', { name: /^Retirer : E-mail/ }).count()) === 1 &&
      (await v.evaluate(() => document.activeElement?.textContent)) === 'Retirer' &&
      (await sum())['Données remplacées'] === '2',
    '« Garder » une donnée : statut « Gardé », bouton « Retirer », données remplacées 3 → 2, focus gardé',
  );
  // « Pourquoi ? » d'une ligne
  const rowWhy = mail.getByRole('button', { name: /^Pourquoi \?/ });
  await rowWhy.click();
  ok(
    (await mail.getByRole('button', { name: /^Pourquoi \?/ }).getAttribute('aria-expanded')) === 'true' &&
      /Vous gardez cette donnée/.test(await pii.locator('.row-why').innerText()),
    '« Pourquoi ? » d’une ligne déplie l’encart sous la ligne',
  );
  // Colonnes des lignes alignées sur celles de l'en-tête
  const cols = await pii.evaluate((g) => {
    const xs = (el) => [...el.children].slice(2).map((c) => Math.round(c.getBoundingClientRect().x));
    return { head: xs(g.querySelector('.gh2')), row: xs(g.querySelector('li.el2')) };
  });
  ok(
    cols.head.join() === cols.row.join(),
    `colonnes des lignes alignées sur l’en-tête (${cols.row.join(', ')})`,
  );
  await shot(v, 'verification-liste');

  // ----- Liens externes : fenêtre de confirmation, http non gardable, filtre -----
  const links = group('Liens vers d’autres sites');
  await links.getByRole('button', { name: 'Voir : Liens vers d’autres sites' }).click();
  const row = (name) => links.locator('li.el2').filter({ hasText: name });
  ok(
    (await row('Ancien site')
      .getByRole('button', { name: /^Garder/ })
      .count()) === 0 &&
      (await row('Ancien site')
        .getByRole('button', { name: /^Pourquoi/ })
        .count()) === 1 &&
      (await row('Ancien site').locator('.st2').innerText()) === 'Ne s’ouvre pas',
    'lien en http : « Ne s’ouvre pas », pas de « Garder », « Pourquoi ? » présent',
  );
  await row('Aide en ligne').getByRole('button', { name: 'Garder\u00a0: Aide en ligne' }).click();
  const dlg = v.getByRole('dialog', { name: 'Garder ce lien externe ?' });
  await dlg.waitFor();
  ok(
    /«\u00a0Aide en ligne\u00a0» mène à aide\.example\.com\. Dans la démo, le visiteur verra d’abord «\u00a0Vous quittez la démo\u00a0»/.test(
      await dlg.innerText(),
    ) && (await v.evaluate(() => document.activeElement?.textContent)) === 'Annuler',
    'fenêtre « Garder ce lien externe ? », focus sur « Annuler »',
  );
  await shot(v, 'verification-confirm');
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  ok(
    (await row('Aide en ligne').locator('.st2').innerText()) === 'Ne s’ouvre pas' &&
      (await v.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
        'Garder\u00a0: Aide en ligne',
    '« Annuler » : le lien ne s’ouvre toujours pas, focus rendu au bouton',
  );
  for (const name of ['Aide en ligne', 'Conditions générales']) {
    await row(name)
      .getByRole('button', { name: `Garder : ${name}` })
      .click();
    await dlg.getByRole('button', { name: 'Garder le lien' }).click();
  }
  ok(
    (await row('Aide en ligne').locator('.st2').innerText()).trim() === 'Gardé',
    'liens gardés : statut « Gardé »',
  );
  await links.getByRole('searchbox', { name: 'Filtrer : Liens vers d’autres sites' }).fill('legal');
  ok(
    (await links.locator('li.el2').count()) === 1 &&
      (await links.locator('.ft2 .mu').innerText()) === '1 sur 1',
    `filtre par source : 1 ligne, « 1 sur 1 » (${await links.locator('li.el2').count()}, ${await links.locator('.ft2').innerText()})`,
  );
  await links.getByRole('searchbox').fill('introuvable');
  ok((await links.locator('.none').innerText()) === 'Aucun élément ne correspond.', 'filtre sans résultat');
  await links.getByRole('searchbox').fill('');

  // ----- Cadres et formulaires : jamais de « Garder » -----
  for (const name of ['Contenus d’autres sites', 'Formulaires'])
    await group(name)
      .getByRole('button', { name: `Voir : ${name}` })
      .click();
  ok(
    (await v
      .locator('section.grp')
      .filter({ hasNotText: /Données|Liens|Pages copiées/ })
      .getByRole('button', { name: /^Garder/ })
      .count()) === 0,
    'cadres et formulaires : pas de « Garder »',
  );
  ok(
    (await group('Contenus d’autres sites').locator('li.el2 .st2').innerText()) === 'Encadré' &&
      (await group('Contenus d’autres sites').locator('li.el2 .tx b').innerText()) === 'Cadre fictif',
    'r083 : contenu d’un autre site « Encadré », nommé par son titre',
  );
  ok(
    (await group('Formulaires').locator('li.el2 .st2').innerText()) === 'Simulé',
    'D16 : formulaire « Simulé » (succès fictif)',
  );

  // ----- Pages copiées : « Retirer », annulable -----
  const pages = group('Pages copiées');
  await pages.getByRole('button', { name: 'Voir : Pages copiées' }).click();
  ok(
    (await pages.locator('li.el2 .tx b').allInnerTexts()).join('|') === '1. Fiche client|2. Agenda' &&
      /^localhost:54400\/verif ·\s\d+\sKo$/.test(await pages.locator('li.el2 .tx .mu').first().innerText()) &&
      (await pages.locator('li.el2 .st2').allInnerTexts()).every((t) => t === 'Prête'),
    'pages : numéro et titre, adresse et poids, « Prête »',
  );
  const th = await box(pages.locator('.pth').first());
  ok(
    th.w === 64 && th.h === 40 && (await pages.locator('.pth iframe').first().getAttribute('sandbox')) === '',
    'vignette de 64 × 40 px, copie inerte (iframe sandbox vide)',
  );
  await pages.getByRole('button', { name: /^Pourquoi \? 1\. Fiche client/ }).click();
  ok(
    /sous la limite de 10\sMo par page/.test(await pages.locator('.row-why').innerText()),
    '« Pourquoi ? » d’une page : limite réelle du serveur',
  );
  await pages.getByRole('button', { name: 'Retirer : Agenda' }).click();
  const toast = v.locator('#toast');
  ok(
    (await toast.innerText()).startsWith('«\u00a0Agenda\u00a0» est retirée de la démo.') &&
      (await sum())['Pages copiées'] === '1' &&
      (await group('Données personnelles remplacées').locator('.gh2 .cnt').innerText()) === '2',
    'page retirée : notification, bilan et compteurs recalculés',
  );
  await toast.getByRole('button', { name: 'Annuler' }).click();
  ok(
    (await sum())['Pages copiées'] === '2' &&
      (await pages.locator('li.el2').count()) === 2 &&
      (await toast.isHidden()),
    '« Annuler » remet la page',
  );
  await shot(v, 'verification-pages');

  // Recette ext-039 (P2) : aucune pastille plus étroite que son texte, ni collée au « Pourquoi ? » voisin
  const pills = () =>
    v.$$eval('li.el2', (rows) =>
      rows
        .filter((r) => r.getBoundingClientRect().height > 0)
        .flatMap((r) => {
          const p = r.querySelector('.st2');
          const w = r.querySelector('.wy');
          if (!p) return [];
          const a = p.getBoundingClientRect();
          const b = w?.getBoundingClientRect();
          const card = r.closest('section.grp').getBoundingClientRect();
          const bad =
            p.scrollWidth > p.clientWidth + 1 ||
            a.right > card.right ||
            (b && b.width > 0 && Math.abs(a.top - b.top) < 4 && a.right > b.left - 4 && a.left < b.right + 4);
          return bad ? [p.textContent] : [];
        }),
    );
  ok(
    (await pills()).length === 0,
    `pastilles : jamais plus étroites que leur texte (${(await pills()).join(', ')})`,
  );

  // r083 : aucun mot technique ou inquiétant à l'écran, « Pourquoi ? » compris
  {
    // Tous les « Pourquoi ? » visibles sont dépliés (texte dans la page), puis repliés
    // (la liste est redessinée à chaque clic : on reprend le premier bouton visible dans l'état voulu)
    const flip = async (from) => {
      for (let i = 0; i < 40; i++) {
        const b = v.locator(`button.wy[aria-expanded="${from}"]:visible`).first();
        if (!(await b.count())) return;
        await b.click();
      }
    };
    await flip('false');
    const all = await v.locator('body').innerText();
    await flip('true');
    const hit = all.match(/neutralis|désactiv|bloqu/gi);
    ok(!hit, `r083 : ni « neutralisé », ni « désactivé », ni « bloqué » à l’écran (${hit?.join(', ')})`);
  }

  // ----- Accessibilité, largeur, 390 px -----
  const axe = await new AxeBuilder({ page: v }).analyze();
  const bad = axe.violations.filter((x) => ['serious', 'critical'].includes(x.impact));
  ok(
    bad.length === 0,
    `axe : aucune violation sérieuse (${bad.map((x) => `${x.id} ${x.nodes[0]?.target}`).join(' ; ')})`,
  );
  ok(
    await v.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    '1 440 px : pas de défilement horizontal',
  );
  await v.setViewportSize({ width: 390, height: 844 });
  const m = await pii.evaluate((g) => {
    const r = g.querySelector('li.el2');
    const b = (s) => r.querySelector(s).getBoundingClientRect();
    return {
      sameLine: Math.abs(b('.wy').y - b('.ac2').y) < 8,
      below: b('.wy').y > b('.st2').bottom,
      whyLeft: b('.wy').x < b('.ac2').x,
      act: Math.round(b('.ac2').width),
    };
  });
  ok(
    m.sameLine &&
      m.below &&
      m.whyLeft &&
      m.act === 100 &&
      (await v.evaluate(() => document.documentElement.scrollWidth <= innerWidth)),
    `390 px : « Pourquoi ? » à gauche et action à droite sur la ligne 2, sans défilement horizontal (${JSON.stringify(m)})`,
  );
  ok(
    (await v.locator('.bar').evaluate((e) => getComputedStyle(e).position)) === 'fixed',
    'barre fixe en bas',
  );
  {
    // r083 : les trois cases du bilan s'empilent ; titre et sous-titre de chaque groupe sur deux lignes au plus
    const st = await v.evaluate(() => {
      const ds = [...document.querySelectorAll('#sumbar > div')].map((d) => d.getBoundingClientRect());
      const lines = (e) => {
        const cs = getComputedStyle(e);
        const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
        return Math.round(e.getBoundingClientRect().height / lh);
      };
      return {
        stacked:
          ds.every((r, i) => i === 0 || r.top >= ds[i - 1].bottom - 1) && ds.every((r) => r.x === ds[0].x),
        lines: [...document.querySelectorAll('section.grp .gh2')].map((h) => [
          lines(h.querySelector('h2')),
          lines(h.querySelector('.mu')),
        ]),
      };
    });
    ok(
      st.stacked && st.lines.every(([a, b]) => a <= 2 && b <= 2),
      `390 px : bilan empilé, titres et sous-titres sur 2 lignes au plus (${JSON.stringify(st)})`,
    );
  }
  ok(
    (await pills()).length === 0,
    `390 px : pastilles dans leur carte, sans toucher « Pourquoi ? » (${(await pills()).join(', ')})`,
  );
  await shot(v, 'verification-390');
  await v.setViewportSize({ width: 1440, height: 900 });

  // ----- Titre obligatoire -----
  await title.fill('');
  await v.getByRole('button', { name: 'Envoyer' }).click();
  ok(
    (await v.locator('#vt-err').innerText()) === 'Donnez un titre à la démo.' &&
      (await title.getAttribute('aria-invalid')) === 'true' &&
      (await title.getAttribute('aria-describedby')) === 'vt-err' &&
      (await v.evaluate(() => document.activeElement?.id)) === 'vt' &&
      !(await getLog()).some((l) => l.u.startsWith('/functions/v1/html-ingest')),
    'titre vide : message sous le champ, focus rendu, rien n’est envoyé',
  );
  // Recette UX : capture en « Page interactive » (même écran vivant que le Sandbox), puis retour au Sandbox
  await v
    .getByRole('radiogroup', { name: 'Montrer ces pages comme' })
    .getByRole('radio', { name: 'Page interactive' })
    .click();
  ok(
    (await v.getByRole('radio', { name: 'Page interactive' }).getAttribute('aria-checked')) === 'true',
    'démo guidée sélectionnée pour la capture',
  );
  await shot(v, 'verification-titre');
  await v
    .getByRole('radiogroup', { name: 'Montrer ces pages comme' })
    .getByRole('radio', { name: 'Sandbox' })
    .click();
  await title.fill('Fiche client fictive');
  ok(
    (await v.locator('#vt-err').isHidden()) && (await title.getAttribute('aria-invalid')) === null,
    'l’erreur disparaît à la saisie',
  );

  // ----- Envoi : donnée rétablie, lien réactivé, lien refusé par le serveur -----
  // r082 : dès le clic (même tâche, donc bien avant 100 ms), « Préparation… » avec un indicateur.
  // 0.4.25 (spec extension-0425-nouvel-utilisateur, P2-8) : un seul texte, dans le bouton ; sa largeur est fixe,
  // celle du texte le plus long, et il n'est jamais coupé ; la zone lue n'annonce que les étapes
  const sendNow = await v.evaluate(() => {
    const b = document.getElementById('send');
    const p = document.getElementById('progress');
    // Chaque texte du bouton, avec sa largeur et s'il tient en entier ; chaque annonce de la zone lue
    window.__send = [];
    window.__live = [];
    const noter = () => {
      const t = b.textContent;
      if (window.__send.at(-1)?.t !== t)
        window.__send.push({
          t,
          w: b.getBoundingClientRect().width,
          entier: b.scrollWidth <= b.clientWidth + 1,
        });
    };
    new MutationObserver(noter).observe(b, { childList: true, characterData: true, subtree: true });
    new MutationObserver(() => window.__live.push(p.textContent)).observe(p, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    const w = b.getBoundingClientRect().width;
    const t0 = performance.now();
    b.click();
    return {
      ms: performance.now() - t0,
      text: b.textContent,
      spin: !!b.querySelector('.send-spin svg'),
      busy: b.getAttribute('aria-busy'),
      dis: b.getAttribute('aria-disabled'),
      notSmaller: b.getBoundingClientRect().width >= w - 1,
      whole: b.scrollWidth <= b.clientWidth + 1,
      live: p.textContent,
      liveVisible: p.getBoundingClientRect().width > 2,
      liveRole: `${p.getAttribute('role')}/${p.getAttribute('aria-live')}`,
      del: document.getElementById('delete').disabled,
    };
  });
  ok(
    sendNow.ms < 100 &&
      sendNow.text === 'Préparation…' &&
      sendNow.spin &&
      sendNow.busy === 'true' &&
      sendNow.dis === 'true' &&
      sendNow.notSmaller &&
      sendNow.whole &&
      sendNow.live === 'Préparation' &&
      !sendNow.liveVisible &&
      sendNow.liveRole === 'status/polite' &&
      sendNow.del,
    `r082, 0.4.25 : « Préparation… » dès le clic, entier dans son bouton, aucun texte à côté, « Supprimer la capture » indisponible (${JSON.stringify(sendNow)})`,
  );
  const srv = v.locator('#srv');
  await srv.waitFor();
  ok(
    (await srv.getAttribute('role')) === 'status' &&
      /^Démo envoyée\. 1 élément gardé a été retiré par le serveur\./.test(await srv.innerText()) &&
      /Lien «\u00a0Conditions générales\u00a0» \(legal\.example\.com\)\u00a0: adresse signalée comme dangereuse\./.test(
        await srv.innerText(),
      ),
    `bandeau de fin d’envoi (${(await srv.innerText()).replace(/\n/g, ' ')})`,
  );
  const open = srv.getByRole('link', { name: 'Ouvrir la démo' });
  ok(
    // L60 §3 : « ready » fait dire « Démo prête » à l'éditeur
    /22222222-2222-2222-2222-222222222222\/edit(\?ready=\d+)?$/.test(await open.getAttribute('href')) &&
      // Lot E (E14) : après la réussite, le bouton dit « Envoyé » et reste inactif
      (await v.locator('#send').isDisabled()) &&
      (await v.locator('#send').innerText()).trim() === 'Envoyé',
    '« Ouvrir la démo » mène à l’éditeur ; le bouton dit « Envoyé », désactivé',
  );
  await shot(v, 'verification-envoye');
  {
    const { vus, annonces } = await v.evaluate(() => ({ vus: window.__send, annonces: window.__live }));
    const envois = vus.filter((x) => /^Envoi \d+ sur \d+…$/.test(x.t));
    const total = Number(envois[0]?.t.match(/sur (\d+)/)?.[1] ?? 0);
    const largeurs = [
      ...new Set(vus.filter((x) => /^(Préparation|Envoi)/.test(x.t)).map((x) => Math.round(x.w))),
    ];
    ok(
      envois.length > 0 &&
        envois[0].t === `Envoi 1 sur ${total}…` &&
        envois.every((x) => x.entier) &&
        !vus.some((x) => /\b0 sur/.test(x.t)) &&
        largeurs.length === 1,
      `0.4.25 : le bouton dit « Envoi 1 sur N… », jamais « 0 sur », jamais coupé, largeur fixe (${vus.map((x) => x.t).join(' | ')} ; largeurs ${largeurs.join(', ')})`,
    );
    const etapes = annonces.filter((t, i) => t && t !== annonces[i - 1]);
    ok(
      etapes.join(' > ').startsWith('Préparation > Envoi des pages') && !etapes.some((t) => /\d/.test(t)),
      `0.4.25 : la zone lue annonce les étapes, pas les chiffres (${etapes.join(' > ')})`,
    );
  }
  const log = await getLog();
  // D16 : chaque page part deux fois, sa copie fixe puis son enregistrement vivant
  const ing = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && !l.live);
  const vivants = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.live);
  ok(ing.length === 2, 'deux pages envoyées');
  const vtxt = JSON.stringify(vivants.map((l) => l.live));
  ok(
    vivants.length === 2 &&
      !/Camille MARTIN|06 12 34/.test(vtxt) &&
      /camille\.martin@exemple\.example/.test(vtxt),
    `D16 : enregistrements vivants envoyés, mêmes données remplacées que la copie, donnée gardée rétablie (${vivants.length})`,
  );
  const h1 = ing[0]?.html ?? '';
  ok(
    /Contact : camille\.martin@exemple\.example/.test(h1) &&
      !/Camille MARTIN/.test(h1) &&
      !/06 12 34/.test(ing[1]?.html ?? ''),
    'seule la donnée gardée est rétablie dans la copie envoyée',
  );
  ok(!/data-fd-pii/.test(h1 + (ing[1]?.html ?? '')), 'marques de travail retirées de la copie envoyée');
  ok(
    !/<p id="mail"[^>]*blur/.test(h1) && /<p id="suivi"[^>]*blur\(6px\)/.test(h1),
    'flou retiré de la donnée gardée, gardé sur les autres',
  );
  ok(
    JSON.parse(ing[0].body).security.piiReplaced === 1,
    'compteur des données remplacées ajusté (1 sur la page 1)',
  );
  const demo = JSON.parse(log.find((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/demos')).body);
  ok(
    demo.title === 'Fiche client fictive' && demo.kind === 'sandbox',
    'démo créée avec le titre et le type choisis',
  );
  const steps = log
    .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'))
    .map((l) => JSON.parse(l.body));
  const ext0 = (steps[0]?.html_ops ?? []).filter((o) => o.op === 'extlink');
  ok(
    ext0.length === 1 &&
      ext0[0].sel === '#aide' &&
      ext0[0].value === 'https://aide.example.com/guide' &&
      ext0[0].scope === 'step',
    `lien gardé : opération extlink (${JSON.stringify(ext0)})`,
  );
  ok(
    !JSON.stringify(steps).includes('legal.example.com/cg"') || ext0.every((o) => !/legal/.test(o.value)),
    'lien signalé : pas réactivé',
  );
  ok(errors.length === 0, `aucune erreur ni fenêtre native (${errors.join(' ; ')})`);
  await fetch(`${MOCK}/__blocked`, { method: 'POST', body: '[]' });
  await ctx.close();
  for (const [c, l] of results) console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (results.some(([c]) => !c)) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

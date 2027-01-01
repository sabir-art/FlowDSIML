/**
 * Retours du 24/11 (2e série) §1 : Partager en fenêtre, au-dessus de la démo. Ouverture depuis la barre
 * de chaque vue, depuis la carte d'une démo et par l'adresse (?share=…) ; focus piégé puis rendu au
 * bouton ; chaque mode ; pastille d'accès présente partout sauf dans Accès, mise à jour après
 * « Enregistrer » ; copie du lien ; export ; démo non publiée ; 390 px (liste des modes, puis le mode,
 * retour) sans défilement horizontal ; axe. Données fictives.
 * Usage : [THEME=dark] [WIDTH=390] [SHOTS_DIR=…] node e2e/partager.e2e.cjs
 */
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { jour } = require('./_dates.cjs');
const { jusqua } = require('./_calme.cjs');
const { choisi, choisir, choixDe } = require('./_select.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
/** Publication de la démo fictive : l'en-tête montre l'année dès qu'elle est passée. */
const PUBLIEE = '2026-11-24T10:12:00Z';
const SHOTS = process.env.SHOTS_DIR;
const WIDTH = Number(process.env.WIDTH || 1440);
const MOBILE = WIDTH < 640;
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const open = async (path, prepare = () => {}) => {
    const ctx = await themedContext(b, {
      viewport: { width: WIDTH, height: MOBILE ? 844 : 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const state = seed();
    const demo = state.tables.demos.find((d) => d.id === DEMO);
    // Démo publiée par défaut
    demo.status = 'published';
    demo.current_version_id = 'v-1';
    state.tables.demo_versions.push({
      id: 'v-1',
      demo_id: DEMO,
      number: 1,
      manifest: { steps: [] },
      published_at: PUBLIEE,
      public_ack: null,
    });
    prepare(state, demo);
    await install(page, state);
    await page.goto(`${APP}/#${path}`);
    return { page, state };
  };
  const dlg = (page) => page.locator('dialog.shd-dialog[open]');
  const mode = async (page, name) => {
    // À 390 px : retour à la liste des modes, puis le mode s'ouvre à sa place
    if (MOBILE && (await page.locator('.shd.is-menu').count()) === 0) {
      await dlg(page).locator('.shd-back').click();
      await page.locator('.shd.is-menu').waitFor();
    }
    await dlg(page).locator('.shd-nav').getByRole('button', { name, exact: true }).click();
    await page.waitForFunction(
      (n) =>
        !document.querySelector('.shd.is-menu') && document.querySelector('#shd-mode')?.textContent === n,
      name,
    );
  };
  const noScroll = (page) =>
    page.evaluate(() => {
      const body = document.querySelector('.shd-body');
      return (
        document.documentElement.scrollWidth <= window.innerWidth &&
        (!body || body.scrollWidth <= body.clientWidth)
      );
    });
  const settle = (page) =>
    page.waitForFunction(() =>
      document
        .getAnimations()
        .every((a) => a.effect?.getComputedTiming().iterations === Infinity || a.playState !== 'running'),
    );
  const shot = async (page, name) => {
    if (!SHOTS) return;
    await settle(page);
    await page.screenshot({ path: `${SHOTS}/${name}${sfx}-${WIDTH}.png` });
  };
  const axe = async (page, name) => {
    const r = await new AxeBuilder({ page }).include('dialog.shd-dialog').analyze();
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    ok(
      bad.length === 0,
      `${name} : axe sans violation (${bad.map((v) => `${v.id} ${v.nodes[0]?.target}`).join(' ; ')})`,
    );
  };

  // ===== Ouverture depuis la barre de chaque vue, focus piégé puis rendu =====
  {
    const { page } = await open(`/demos/${DEMO}/analytics`);
    for (const view of ['analytics', 'leads', 'visitors']) {
      await page.goto(`${APP}/#/demos/${DEMO}/${view}`);
      const btn = page.locator('.dv-bar [data-share-open]');
      await btn.waitFor();
      await btn.click();
      await dlg(page).waitFor();
      ok(
        new RegExp(`/demos/${DEMO}/${view}\\?share=${MOBILE ? 'menu' : 'lien'}$`).test(page.url()),
        `${view} : « Partager » ouvre la fenêtre sur la vue (${page.url().split('#')[1]})`,
      );
      ok(
        await page.evaluate(() => !!document.activeElement?.closest('dialog.shd-dialog')),
        `${view} : le focus est dans la fenêtre`,
      );
      await page.keyboard.press('Escape');
      await dlg(page).waitFor({ state: 'detached' });
      // L'adresse perd ?share (un rechargement ne rouvre pas la fenêtre) ; le focus revient, après le
      // démontage, sur le bouton « Partager » visible à cette largeur
      const back = await page
        .waitForFunction(
          () => {
            const a = document.activeElement;
            return (
              !/share=/.test(location.hash) &&
              !!a?.hasAttribute('data-share-open') &&
              a.getClientRects().length > 0
            );
          },
          null,
          { timeout: 5000 },
        )
        .then(
          () => true,
          () => false,
        );
      ok(back, `${view} : Échap ferme, l’adresse perd ?share, le focus revient à « Partager »`);
    }
    // Focus piégé : Tab ne sort pas de la fenêtre
    await page.locator('.dv-bar [data-share-open]').click();
    await dlg(page).waitFor();
    let inside = true;
    for (let i = 0; i < 25 && inside; i++) {
      await page.keyboard.press('Tab');
      inside = await page.evaluate(
        () =>
          !!document.activeElement?.closest('dialog.shd-dialog') || document.activeElement === document.body,
      );
    }
    ok(inside, 'focus piégé dans la fenêtre (25 tabulations)');
    // Fermeture par la croix
    await dlg(page)
      .locator(MOBILE ? '.shd-close--side' : '.shd-top .shd-close')
      .click();
    await dlg(page).waitFor({ state: 'detached' });
    ok(true, 'la croix ferme la fenêtre');
    await page.context().close();
  }

  // ===== Depuis l'éditeur et depuis la carte d'une démo ; ancienne adresse redirigée =====
  if (!MOBILE) {
    const { page } = await open(`/demos/${DEMO}/edit`);
    await page.locator('.ed-bar [data-share-open]').click();
    await dlg(page).waitFor();
    ok(/\/edit\?share=lien$/.test(page.url()), 'éditeur : « Partager » ouvre la fenêtre (?share=lien)');
    await page.keyboard.press('Escape');
    await dlg(page).waitFor({ state: 'detached' });
    await page.goto(`${APP}/#/`);
    const card = page.locator('.demo-card, .dm-card, article').filter({ hasText: 'Démo CRM' }).first();
    await card.waitFor();
    await card
      .getByRole('button', { name: /Actions|Plus/ })
      .first()
      .click();
    await page.getByRole('menuitem', { name: 'Partager' }).click();
    await dlg(page).waitFor();
    ok(/\/edit\?share=lien$/.test(page.url()), 'carte d’une démo : menu ⋯ › Partager ouvre la fenêtre');
    await page.goto(`${APP}/#/demos/${DEMO}/share?tab=access`);
    await page.waitForFunction(() => /\/edit\?share=acces$/.test(location.hash));
    await dlg(page).waitFor();
    ok(true, 'ancienne adresse /share?tab=access : redirigée vers ?share=acces');
    await page.context().close();
  }

  // ===== r109 C3 : un titre long tient sur deux lignes, puis se coupe ; le nom complet est en info-bulle =====
  for (const [name, title, lines] of [
    ['deux lignes', 'Créer et envoyer un devis', 2],
    ['coupé', 'Créer et envoyer une facture à un client depuis sa fiche, '.repeat(6).trim(), 2],
  ]) {
    const { page } = await open(`/demos/${DEMO}/analytics?share=${MOBILE ? 'menu' : 'lien'}`, (st, demo) => {
      demo.title = title;
    });
    await dlg(page).waitFor();
    const h = dlg(page).locator('.shd-demo');
    await h.filter({ hasText: 'Créer et envoyer' }).waitFor();
    const m = await h.evaluate((el) => ({
      lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
      cut: el.scrollHeight > el.clientHeight + 1,
      h: [el.scrollHeight, el.clientHeight, getComputedStyle(el).lineHeight, el.clientWidth],
      tip: el.getAttribute('title') ?? el.getAttribute('data-tip') ?? '',
    }));
    ok(
      (MOBILE || m.lines === lines) &&
        m.lines <= 2 &&
        (MOBILE || m.cut === (name === 'coupé')) &&
        m.tip.includes(title),
      `titre long (${name}) : ${m.lines} ligne(s), coupé ${m.cut} (${m.h}), nom complet en info-bulle`,
    );
    ok(await noScroll(page), `titre long (${name}) : pas de débordement`);
    await shot(page, `partager-titre-${name.replace(' ', '-')}`);
    await page.context().close();
  }

  // ===== Les modes, la pastille d'accès, la copie =====
  {
    const { page, state } = await open(
      `/demos/${DEMO}/analytics?share=${MOBILE ? 'menu' : 'lien'}`,
      (st, demo) => {
        // Deux liens personnalisés fictifs : la liste remplie est vérifiée et capturée
        const link = (id, name, extra) => ({
          id,
          demo_id: DEMO,
          workspace_id: demo.workspace_id,
          name,
          token: `jeton-${id}`,
          variables: {},
          is_active: true,
          expires_at: null,
          cohort: null,
          page_enabled: false,
          page_code: null,
          created_at: '2026-11-12T10:00:00Z',
          ...extra,
        });
        st.tables.share_links = [
          link('l1', 'Alex Exemple', {
            variables: { company: 'Globex' },
            cohort: 'Session du 5 novembre',
            page_enabled: true,
            page_code: 'Ab3dE9Ab3dE9',
          }),
          link('l2', 'Camille Exemple', { is_active: false, created_at: '2026-11-20T10:00:00Z' }),
        ];
      },
    );
    await dlg(page).waitFor();
    const d = dlg(page);
    // La date de publication arrive avec la démo : on attend l'en-tête complet
    await d.locator('.shd-head p', { hasText: /^Publiée le / }).waitFor();
    ok(
      (await d.locator('#shd-title').textContent()) === 'Partager' &&
        // Revue L4-04 : le nom de la démo est sous le titre. r109 C3 : deux lignes au plus, sans coupe pour un nom court
        (await d
          .locator('.shd-demo')
          .evaluate(
            (el) => el.getBoundingClientRect().height < 40 && el.scrollHeight <= el.clientHeight + 1,
          )) &&
        (await d.locator('.shd-head p').last().textContent()) === `Publiée le ${jour(PUBLIEE)}`,
      `en-tête : titre entier sur deux lignes au plus, date de publication, avec l’année si elle est passée (${await d.locator('.shd-head p').last().textContent()})`,
    );
    const names = (await d.locator('.shd-nav__item').allTextContents()).map((x) => x.trim());
    ok(
      names.join('|') === 'Lien|Intégrer|Liens personnalisés|Page de la démo|Accès|Exporter',
      `modes : ${names.join(', ')}`,
    );
    if (MOBILE) {
      ok(
        (await d.locator('.shd-main').isHidden()) && (await noScroll(page)),
        '390 : la liste des modes d’abord',
      );
      await shot(page, 'partager-menu');
    }
    await mode(page, 'Lien');
    if (!MOBILE)
      ok(
        (await d.locator('.shd-nav__item[aria-current="page"]').textContent()).trim() === 'Lien',
        'mode courant : aria-current',
      );
    // Planche 2 : sur Lien, l'accès est un bandeau dans le volet (« Changer l'accès »), pas une pastille
    const pill = d.locator('.shl-access');
    ok(
      (await pill.locator('b').textContent()) === 'Toute personne avec le lien' &&
        (await pill.getByRole('button', { name: 'Changer l’accès' }).count()) === 1 &&
        (await d.locator('.shd-access').count()) === 0,
      `Lien : bandeau d’accès « Toute personne avec le lien » + « Changer l’accès » (${JSON.stringify(await pill.innerText())})`,
    );
    ok((await d.locator('.shd-banner').count()) === 0, 'démo publiée : pas de bandeau');
    ok(
      (await d.locator('#sh-panel-link').getByRole('checkbox').count()) === 0 &&
        (await d.locator('#sh-panel-link').getByRole('switch').count()) === 0 &&
        !names.includes('Formation'),
      'Lien : plus d’interrupteur « Accès public » ; plus de mode Formation (il est dans Diffuser)',
    );
    // Copie du lien
    // SH-02 : raccourci dans le champ, entier dans l'infobulle
    const link = await d.locator('#sh-pub').getAttribute('data-tip');
    const lien = d.locator('#sh-panel-link');
    await lien.getByRole('button', { name: 'Copier le lien', exact: true }).click();
    await lien.locator('.shl-ok', { hasText: 'Copié' }).waitFor();
    if (MOBILE) {
      const pill = await d.locator('.shl-access').boundingBox();
      ok(
        pill.x >= 16 && pill.x + pill.width <= WIDTH - 16,
        `390 : le bandeau d’accès garde 16 px de marge (${Math.round(pill.x)} → ${Math.round(pill.x + pill.width)})`,
      );
    }
    ok(
      (await page.evaluate(() => navigator.clipboard.readText())) === link && /\/d\/|\/l\//.test(link),
      'Lien : « Copier » met le lien public dans le presse-papiers',
    );
    // §1.3 : mode sobre. Ouvrir, trois façons de transmettre, deux lignes repliées, aucun encadré
    const openBtn = lien.getByRole('link', { name: 'Ouvrir la démo dans un nouvel onglet' });
    ok(
      (await openBtn.getAttribute('href')) === link && (await openBtn.getAttribute('target')) === '_blank',
      'Lien : bouton icône « Ouvrir » vers le lien public, nouvel onglet',
    );
    const acts = lien.getByRole('group', { name: 'Partager ailleurs' });
    ok(
      (await acts.locator('.fd-btn--icon').count()) === 3 &&
        (
          (await acts.getByRole('link', { name: 'Envoyer par e‑mail' }).getAttribute('href')) || ''
        ).startsWith('mailto:?subject='),
      'Lien : trois boutons icône (e‑mail, message, QR code)',
    );
    await page.evaluate(() => {
      // Sans partage du système, « Envoyer par message » copie le message prêt à envoyer
      navigator.share = undefined;
    });
    await acts.getByRole('button', { name: 'Envoyer par message' }).click();
    const msg = await page.evaluate(() => navigator.clipboard.readText());
    ok(msg.includes(link) && msg.startsWith('Bonjour'), `Lien : message prêt à envoyer copié (${msg})`);
    // Retour UX : la copie se confirme sur place (« Copié », région polie), jamais par un toast
    ok(
      (await lien.locator('.shl-acts').getByRole('status').textContent()) === 'Copié' &&
        (await page.locator('.toast').count()) === 0,
      'Lien : copies confirmées sur place par « Copié », aucun toast',
    );
    ok(
      (await d.getByRole('link', { name: 'modifications non publiées' }).count()) === 0,
      'fenêtre sobre : pas de lien « modifications non publiées »',
    );
    // Planche 2 : le QR code se télécharge en PNG (partager-lien.e2e) ; l'adresse
    // personnalisée (N-03) et les paramètres d'URL sont repliés
    const folds = lien.locator('.shd-fold__head');
    ok(
      (await folds.allTextContents()).join('|') === 'Personnaliser l’adresse|Paramètres d’URL' &&
        (await folds.nth(0).getAttribute('aria-expanded')) === 'false' &&
        (await folds.nth(1).getAttribute('aria-expanded')) === 'false' &&
        (await lien.locator('#sh-slug').count()) === 0,
      'Lien : « Personnaliser l’adresse » et « Paramètres d’URL » repliés',
    );
    await folds.nth(1).click();
    ok(
      (await lien.getByRole('region', { name: /paramètres/i }).count()) === 1 &&
        (await folds.nth(1).getAttribute('aria-expanded')) === 'true',
      'Lien : « Paramètres d’URL » se déplie',
    );
    await folds.nth(1).click();
    ok((await lien.locator('.fd-note, .sh-note').count()) === 0, 'Lien : aucun encadré d’explication');
    ok(await noScroll(page), 'Lien : pas de défilement horizontal');
    await shot(page, 'partager-lien');
    await axe(page, 'Lien');

    for (const m of ['Intégrer', 'Liens personnalisés', 'Page de la démo', 'Exporter']) {
      await mode(page, m);
      // L65 §3 : plus de pastille dans l'en-tête ; le bandeau d'accès est la 1re ligne d'Intégrer, Liens
      // personnalisés et Page de la démo (pas d'Exporter)
      const band = m !== 'Exporter';
      ok(
        (await d.locator('.shd-access').count()) === 0 &&
          (await d.locator('.shd-panel .shl-access').count()) === (band ? 1 : 0) &&
          // Recette L65 : la ligne d'aide du bandeau n'a pas de point final
          (!band || !/\.$/.test((await d.locator('.shd-panel .shl-access small').innerText()).trim())) &&
          (!band ||
            (await d
              .locator('.shd-panel section')
              .first()
              .evaluate((sec) => sec.firstElementChild?.classList.contains('shl-access')))),
        `${m} : ${band ? 'bandeau d’accès en tête du contenu' : 'pas de bandeau d’accès'}, aucune pastille dans l’en-tête`,
      );
      ok(await noScroll(page), `${m} : pas de défilement horizontal`);
      await axe(page, m);
      if (m === 'Page de la démo') {
        // §1.3 : interrupteur seul tant que la page est désactivée ; puis adresse, champs, « Plus de réglages »
        const pg = d.locator('#sh-panel-page');
        const on = pg.getByRole('switch', { name: 'Activer la page de la démo' });
        await on.waitFor();
        ok(
          !(await on.isChecked()) &&
            (await pg.locator('.alert').count()) === 0 &&
            (await pg.getByRole('button', { name: 'Enregistrer' }).count()) === 0,
          'Page de la démo : désactivée, l’interrupteur seul, aucun encadré',
        );
        await on.check({ force: true });
        await pg.getByLabel('Titre', { exact: true }).waitFor();
        // Les champs s'ouvrent dès l'appui, avant que l'enregistrement parte
        ok(
          await jusqua(() => state.tables.demo_pages?.[0]?.enabled === true),
          'Page de la démo : activation enregistrée',
        );
        const addr = await pg.getByRole('textbox', { name: 'Adresse de la page' }).getAttribute('data-tip');
        ok(
          /#\/p\//.test(addr) &&
            (await pg
              .getByRole('link', { name: 'Ouvrir la page de la démo dans un nouvel onglet' })
              .getAttribute('href')) === addr,
          'Page de la démo : adresse à copier + icône « Ouvrir »',
        );
        ok(
          (await pg.getByLabel('Titre', { exact: true }).getAttribute('maxlength')) === '70' &&
            (await pg.getByLabel('Description').getAttribute('maxlength')) === '200' &&
            (await choixDe(pg, 'Style')).join('|') === 'Démo|Clair|Sombre',
          'Page de la démo : Titre (70), Description (200), Style Démo · Clair · Sombre',
        );
        const more = pg.getByRole('button', { name: 'Plus de réglages', exact: true });
        ok(
          (await more.getAttribute('aria-expanded')) === 'false' &&
            (await pg.getByRole('switch').count()) === 1,
          'Page de la démo : « Plus de réglages » repliée',
        );
        await more.click();
        ok(
          (await pg.getByRole('switch', { name: /Proposer d’autres démos/ }).count()) === 1 &&
            (await pg.getByRole('switch', { name: /Indexation par les moteurs de recherche/ }).count()) === 1,
          'Page de la démo : Autres démos et Indexation dans « Plus de réglages »',
        );
        ok(
          (await pg
            .getByText('Jusqu’à 3 démos de l’espace qui ont aussi une page de démo, sous le lecteur.')
            .count()) === 1 && (await pg.getByText(/page publique/).count()) === 0,
          'r124 : « Autres démos » parle de « page de démo », plus de « page publique »',
        );
        await pg.getByLabel('Titre', { exact: true }).fill('Découvrir le CRM');
        await pg.getByRole('switch', { name: /Proposer d’autres démos/ }).check({ force: true });
        ok(
          (await pg.getByRole('button', { name: 'Enregistrer' }).count()) === 1,
          'Page de la démo : un seul « Enregistrer »',
        );
        await pg.getByRole('button', { name: 'Enregistrer' }).click();
        // Retour UX : la confirmation est sur le bouton (« Enregistré », 2 s), pas un second toast
        await pg.getByRole('button', { name: 'Enregistré', exact: true }).waitFor();
        ok(
          (await page.locator('.toast', { hasText: 'enregistrée' }).count()) === 0 &&
            (await pg.locator('.she-soon').count()) === 0 &&
            (await pg.getByText('Bientôt').count()) === 0,
          'Page de la démo : enregistrement confirmé sur le bouton ; « Aperçu enrichi » caché (r127)',
        );
        ok(
          state.tables.demo_pages[0].title === 'Découvrir le CRM' &&
            state.tables.demo_pages[0].related === true,
          'Page de la démo : titre et « Autres démos » enregistrés ensemble',
        );
        ok(await noScroll(page), 'Page de la démo : pas de défilement horizontal (réglages ouverts)');
        await shot(page, 'partager-page');
        await axe(page, 'Page de la démo (active)');
      }
      if (m === 'Liens personnalisés') {
        // §1.3 : « Créer un lien » et « Importer (CSV) » en bas ; pas de phrase d'aide ni de boutons en tête
        const perso = d.locator('#sh-panel-perso');
        ok(
          (await perso.locator('.shp-foot > .fd-btn').allInnerTexts()).map((x) => x.trim()).join('|') ===
            'Créer un lien|Importer (CSV)' && (await perso.locator('.sh-perso-head').count()) === 0,
          'Liens personnalisés : « Créer un lien » et « Importer (CSV) » sous la liste',
        );
        if ((await perso.locator('table.sh-links tbody tr').count()) > 0) {
          const q = perso.getByRole('searchbox', { name: 'Rechercher un lien' });
          await q.fill('zzz-aucun');
          ok(
            (await perso.locator('.sh-empty[role=status]').textContent()) ===
              'Aucun lien ne correspond à la recherche.',
            'Liens personnalisés : recherche sans résultat annoncée',
          );
          // Retour UX : deux lignes régulières par lien (nom + état ; détails atténués séparés par « · »),
          // lignes de 56 px au moins, aucune adresse ni seconde icône de copie dans la ligne
          await q.fill('');
          const rows = perso.locator('table.sh-links tbody tr');
          await rows.first().waitFor();
          const shape = await rows.evaluateAll((l) =>
            l.map((r) => ({
              h: Math.round(r.getBoundingClientRect().height),
              name: r.querySelector('.shp-name__t')?.textContent,
              state: r.querySelector('.shp-name .sh-state')?.textContent?.trim() ?? '',
              meta: [...(r.querySelector('.shp-meta')?.children ?? [])].map((c) => c.textContent),
              copies: r.querySelectorAll('th button').length,
            })),
          );
          ok(
            shape.length === 2 &&
              shape.every((r) => r.h >= 56 && r.copies === 0) &&
              shape.some((r) => r.name === 'Camille Exemple' && r.state === 'Désactivé') &&
              shape.find((r) => r.name === 'Alex Exemple').meta.join(' · ') ===
                'Session du 5 novembre · Globex · Page personnalisée',
            `Liens personnalisés : nom + état, puis groupe · variables · page (${JSON.stringify(shape)})`,
          );
          await q.fill('globex');
          ok(
            (await perso.locator('table.sh-links tbody tr').count()) === 1 &&
              (await perso.locator('table.sh-links tbody th').first().innerText()).includes('Alex Exemple'),
            'Liens personnalisés : la recherche porte aussi sur les variables',
          );
          await q.fill('');
          await perso.getByRole('button', { name: 'Copier le lien Alex Exemple' }).click();
          ok(
            (await page.evaluate(() => navigator.clipboard.readText())).includes('jeton-l1') &&
              (await page.locator('.toast').count()) === 0,
            'Liens personnalisés : lien copié, confirmé sur place (pas de toast)',
          );
          ok(
            (await perso.locator('table.sh-links thead th').allTextContents()).slice(0, 3).join('|') ===
              'Destinataire|Créé le|Vues',
            'Liens personnalisés : colonnes Destinataire, Créé le, Vues',
          );
        }
        await shot(page, state.tables.share_links.length ? 'partager-liens-liste' : 'partager-liens');
      }
      if (m === 'Intégrer') {
        // §1.3 : trois formats en cartes radio, code qui passe à la ligne, « Copier le code », aperçu
        const emb = d.locator('#sh-panel-embed');
        const cards = emb.getByRole('radiogroup', { name: 'Format d’intégration' }).getByRole('radio');
        ok(
          (await cards.allInnerTexts()).join('|') ===
            'Encadré dans la page|Bouton qui ouvre la démo|Plein écran' &&
            (await cards.nth(0).getAttribute('aria-checked')) === 'true',
          'Intégrer : cartes radio Encadré · Bouton · Plein écran, Encadré choisi',
        );
        const pre = emb.locator('pre.she-code');
        ok(
          /<iframe/.test(await pre.innerText()) &&
            (await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)),
          'Intégrer : le code passe à la ligne (pas de défilement dans le bloc)',
        );
        await cards.nth(0).focus();
        await page.keyboard.press('ArrowRight');
        ok(
          (await cards.nth(1).getAttribute('aria-checked')) === 'true' &&
            /popup\.js/.test(await pre.innerText()),
          'Intégrer : flèche droite → « Bouton », code bouton + script',
        );
        await cards.nth(2).click();
        ok(
          /position:fixed/.test(await pre.innerText()),
          'Intégrer : « Plein écran », iframe sur toute la page',
        );
        ok(
          ((await emb.locator('.she-prev').getAttribute('aria-label')) || '').startsWith('Aperçu') &&
            (await emb.locator('.she-prev--full').count()) === 1,
          'Intégrer : aperçu du format choisi',
        );
        await cards.nth(0).click();
        // Encadré : taille automatique ou fixe (gardée par démo) ; « Démarrer au clic » caché (r113)
        ok(
          (await choisi(emb, 'Taille')) === 'Automatique' &&
            (await emb.locator('.she-soon').count()) === 0 &&
            (await emb.getByText('Bientôt').count()) === 0,
          'Intégrer : taille Automatique par défaut ; « Démarrer au clic » absent (r113)',
        );
        await choisir(emb, 'Taille', 'Fixe');
        await emb.getByLabel('Largeur').fill('800');
        await emb.getByLabel('Hauteur').fill('500');
        ok(
          /width="800" height="500"/.test(await pre.innerText()),
          'Intégrer : taille fixe, largeur et hauteur dans le code',
        );
        await mode(page, 'Lien');
        await mode(page, 'Intégrer');
        ok(
          (await choisi(emb, 'Taille')) === 'Fixe' &&
            (await emb.getByLabel('Largeur').inputValue()) === '800',
          'Intégrer : une intégration en taille fixe se rouvre sur « Fixe » avec ses valeurs',
        );
        await choisir(emb, 'Taille', 'Automatique');
        await cards.nth(2).click();
        ok(
          (await emb.locator('.she-size').count()) === 0,
          'Intégrer : la taille ne vaut que pour « Encadré »',
        );
        await cards.nth(0).click();
        await emb.getByRole('button', { name: 'Copier le code' }).click();
        await emb.getByRole('button', { name: 'Copié', exact: true }).waitFor();
        ok(
          (await page.locator('.toast').count()) === 0,
          'Intégrer : copie confirmée sur le bouton, aucun toast',
        );
        ok(
          (await page.evaluate(() => navigator.clipboard.readText())).includes('<iframe'),
          'Intégrer : « Copier le code » met le code dans le presse-papiers',
        );
        const folds = emb.locator('.shd-fold__head');
        ok(
          (await folds.allTextContents()).join('|') === 'Adapter à un outil|Sites autorisés' &&
            (await folds.evaluateAll((l) => l.every((b) => b.getAttribute('aria-expanded') === 'false'))) &&
            (await emb.locator('.alert').count()) === 0,
          'Intégrer : réglages rares repliés, aucun encadré',
        );
        await shot(page, 'partager-integrer');
      }
    }
    // Exporter : trois fichiers en cartes radio, un seul « Exporter » avec la mise en garde à sa gauche
    const exp = d.locator('#sh-panel-export');
    const files = exp.getByRole('radiogroup', { name: 'Fichier à exporter' }).getByRole('radio');
    ok(
      (await files.allInnerTexts()).map((x) => x.trim()).join('|') === 'PDF|GIF|Vidéo MP4' &&
        (await files.nth(0).getAttribute('aria-checked')) === 'true',
      'Exporter : cartes radio PDF · GIF · Vidéo MP4, PDF choisi',
    );
    const go = exp.getByRole('button', { name: 'Exporter', exact: true });
    const help = exp.locator('.shx-foot .help');
    const [hb, gb] = [await help.boundingBox(), await go.boundingBox()];
    ok(
      (await exp.getByRole('button').count()) === 1 &&
        (await help.textContent()) === 'Le fichier n’est pas protégé par l’accès.' &&
        (MOBILE || hb.x + hb.width <= gb.x),
      'Exporter : un seul bouton « Exporter », « Le fichier n’est pas protégé par l’accès. » à sa gauche',
    );
    await shot(page, 'partager-exporter');
    await files.nth(2).click();
    await go.click();
    await page.locator('dialog.x15-dialog[open]').waitFor();
    // (le fichier choisi est vérifié dans partager-rev10, sur une démo dont l'export se charge)
    // Retour UX : la fenêtre d'export REMPLACE Partager (jamais deux fenêtres modales l'une sur l'autre)
    const xp = page.locator('dialog.x15-dialog[open]');
    ok(
      (await dlg(page).count()) === 0 && (await page.locator('dialog[open]').count()) === 1,
      'Exporter : la fenêtre d’export remplace la fenêtre Partager (une seule fenêtre)',
    );
    const titled = await page
      .waitForFunction(
        () => document.activeElement === document.querySelector('dialog.x15-dialog[open] h2'),
        null,
        { timeout: 5000 },
      )
      .then(
        () => true,
        () => false,
      );
    ok(titled, 'Exporter : le titre de la fenêtre d’export a le focus');
    await xp.getByRole('button', { name: 'Partager', exact: true }).click();
    await dlg(page).waitFor();
    // La fenêtre Partager recharge la démo avant d'afficher le mode : on attend le volet
    await d.locator('#sh-panel-export').waitFor();
    ok(
      /share=exporter$/.test(page.url()) &&
        (await page.locator('dialog.x15-dialog').count()) === 0 &&
        (await d.locator('#sh-panel-export').count()) === 1,
      'Exporter : « ← Partager » rouvre la fenêtre Partager sur le mode Exporter',
    );
    await d.locator('#sh-panel-export').getByRole('button', { name: 'Exporter', exact: true }).click();
    await xp.waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => !document.querySelector('dialog[open]') && !/share=/.test(location.hash),
    );
    ok(
      (await page.locator('dialog.shd-dialog, dialog.x15-dialog[open]').count()) === 0,
      'Exporter : Échap ferme l’export et rend la main à la démo (aucune fenêtre ne réapparaît)',
    );
    await page.locator('[data-share-open]').first().click();
    await dlg(page).waitFor();
    // La fenêtre charge la démo avant d'afficher ses modes
    await d.locator('.shd-nav').waitFor();
    await mode(page, 'Intégrer');

    // Accès : pas de pastille ; un mot de passe enregistré met la pastille à jour partout
    await d.locator('.shl-access').getByRole('button', { name: 'Changer l’accès' }).last().click();
    await page.waitForFunction(() => document.querySelector('#shd-mode')?.textContent === 'Accès');
    ok(/share=acces$/.test(page.url()), '« Changer l’accès » ouvre le mode Accès');
    ok((await d.locator('.shd-access, .shl-access').count()) === 0, 'Accès : ni pastille ni bandeau d’accès');
    ok(
      (await d.locator('.shd-scope').textContent()) ===
        'Vaut pour le lien, l’intégration, les liens personnalisés et la page de la démo.',
      'Accès : « Vaut pour le lien, l’intégration, les liens personnalisés et la page de la démo. »',
    );
    await d.getByRole('radio', { name: /Avec un mot de passe/ }).check({ force: true });
    await d.locator('input[type="password"]').first().fill('Fictif-2026!');
    await shot(page, 'partager-acces');
    await axe(page, 'Accès');
    await d.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
    await page.waitForFunction(() => true);
    for (let i = 0; i < 50 && state.tables.demo_access[0]?.mode !== 'password'; i++)
      await page.waitForTimeout(100);
    ok(state.tables.demo_access[0]?.mode === 'password', 'Accès : mot de passe enregistré');
    await mode(page, 'Lien');
    await page.waitForFunction(
      () => document.querySelector('.shl-access b')?.textContent === 'Avec un mot de passe',
    );
    ok(true, 'bandeau d’accès mis à jour : « Avec un mot de passe »');
    await mode(page, 'Intégrer');
    ok(
      (await d.locator('.shl-access b').textContent()) === 'Avec un mot de passe',
      'le même bandeau dans chaque mode',
    );
    if (MOBILE) {
      await d.locator('.shd-back').click();
      await d.locator('.shd.is-menu').waitFor();
      ok(/share=menu$/.test(page.url()), '390 : « ← » revient à la liste des modes');
    }
    await page.context().close();
  }

  // ===== « Retirer la publication… » : dans le menu ⋯ de la barre de démo, avec confirmation =====
  if (!MOBILE) {
    const { page, state } = await open(`/demos/${DEMO}/edit`);
    const demo = state.tables.demos.find((x) => x.id === DEMO);
    await page.locator('.ed-bar').getByRole('button', { name: 'Plus d’options' }).click();
    const item = page.getByRole('menuitem', { name: 'Retirer la publication…' });
    await item.waitFor();
    const last = (await page.getByRole('menuitem').allTextContents()).map((x) => x.trim()).at(-1);
    ok(
      last === 'Retirer la publication…',
      `menu ⋯ de la barre : « Retirer la publication… » en bas (${last})`,
    );
    await item.click();
    const confirm = page.getByRole('dialog', { name: 'Retirer la publication de «\u202fDémo CRM\u202f» ?' });
    await confirm.waitFor();
    ok(
      (await confirm.textContent()).includes(
        'Le lien, l’intégration et les liens personnalisés cesseront de fonctionner. Vous pourrez republier à tout moment.',
      ),
      'confirmation : ce qui cesse de fonctionner, republication possible',
    );
    await confirm.getByRole('button', { name: 'Annuler' }).click();
    ok(demo.status === 'published', '« Annuler » : la démo reste publiée');
    await page.locator('.ed-bar').getByRole('button', { name: 'Plus d’options' }).click();
    await page.getByRole('menuitem', { name: 'Retirer la publication…' }).click();
    await page
      .getByRole('dialog', { name: /^Retirer la publication de/ })
      .getByRole('button', { name: 'Retirer la publication' })
      .click();
    for (let i = 0; i < 60 && demo.status === 'published'; i++) await page.waitForTimeout(100);
    ok(demo.status !== 'published', 'publication retirée');
    await page.locator('.ed-bar [data-share-open]').click();
    await dlg(page).locator('.shd-banner').waitFor();
    ok(true, 'Partager affiche alors le bandeau « Publiez la démo pour activer le lien. »');
    // Diffuser : les parcours de formation en première section
    await page.keyboard.press('Escape');
    await page.goto(`${APP}/#/demos/${DEMO}/distribute`);
    await page.locator('dialog.dif-dialog[open]').getByRole('tab').first().waitFor();
    const tabs = await page.locator('dialog.dif-dialog[open]').getByRole('tab').allTextContents();
    ok(
      tabs[0]?.trim() === 'Formation',
      `Diffuser : « Formation » en premier (${tabs.map((x) => x.trim()).join(', ')})`,
    );
    await page.context().close();
  }

  // ===== r119 : « Afficher dans le catalogue » : case du menu ⋯ (barre de démo, carte), démos choisies =====
  if (!MOBILE) {
    const { page, state } = await open(`/demos/${DEMO}/analytics`, (st) => {
      st.tables.training_centers = [
        {
          workspace_id: 'ws-1',
          slug: 'acme',
          draft: { kind: 'demo', demos: [DEMO] },
          published: { kind: 'demo', demos: [DEMO] },
          public_page: {},
          public_page_enabled: false,
        },
      ];
    });
    const centre = () => state.tables.training_centers[0];
    const more = page.locator('.dv-bar').getByRole('button', { name: 'Plus d’options' });
    await more.click();
    const box = page.getByRole('menuitemcheckbox', { name: 'Afficher dans le catalogue' });
    await box.waitFor();
    ok(
      (await box.getAttribute('aria-checked')) === 'true' &&
        (await box.locator('.menu-item__end .menu-check').count()) === 1 &&
        (await box.locator('.menu-blank').count()) === 0,
      'Catalogue à démos choisies : case cochée, coche à droite (CHOIX-01)',
    );
    await box.click();
    for (let i = 0; i < 50 && centre().draft.demos.includes(DEMO); i++) await page.waitForTimeout(100);
    ok(
      !centre().draft.demos.includes(DEMO) && !centre().published.demos.includes(DEMO),
      'décocher : la démo quitte les démos choisies (brouillon et page en ligne)',
    );
    await page.locator('.toasts').getByText('n’est plus dans le catalogue').waitFor();
    await more.click();
    await page.getByRole('menuitemcheckbox', { name: 'Afficher dans le catalogue', checked: false }).click();
    for (let i = 0; i < 50 && !centre().draft.demos.includes(DEMO); i++) await page.waitForTimeout(100);
    ok(centre().draft.demos.includes(DEMO), 'cocher : la démo revient dans le catalogue');
    // Accès restreint : entrée indisponible, avec la raison
    state.tables.demo_access = [{ demo_id: DEMO, workspace_id: 'ws-1', mode: 'password' }];
    await page.reload();
    await page.locator('.dv-bar').getByRole('button', { name: 'Plus d’options' }).click();
    const off = page.getByRole('menuitemcheckbox', { name: 'Afficher dans le catalogue' });
    await off.waitFor();
    ok(
      // r114 : la raison est visible sous le libellé et reliée par aria-describedby (plus de title)
      (await off.getAttribute('aria-disabled')) === 'true' &&
        (await off.evaluate((el) =>
          (el.getAttribute('aria-describedby') || '')
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' '),
        )) === 'Accès restreint\u00a0: la démo ne peut pas être dans le catalogue',
      'accès restreint : entrée désactivée, « Accès restreint : la démo ne peut pas être dans le catalogue »',
    );
    await page.keyboard.press('Escape');
    // Carte d'une démo : même entrée
    state.tables.demo_access = [];
    await page.goto(`${APP}/#/`);
    const card = page.locator('.demo-card, .dm-card, article').filter({ hasText: 'Démo CRM' }).first();
    await card.waitFor();
    await card
      .getByRole('button', { name: /Actions|Plus/ })
      .first()
      .click();
    ok(
      (await page.getByRole('menuitemcheckbox', { name: 'Afficher dans le catalogue' }).count()) === 1,
      'carte d’une démo : « Afficher dans le catalogue » dans le menu ⋯',
    );
    await page.keyboard.press('Escape');
    // Catalogue « toutes les démos », ou centre de formation : l'entrée n'est pas rendue (ni grisée, ni « Bientôt »)
    centre().draft = { kind: 'demo', demos: 'all' };
    await page.reload();
    await card.waitFor();
    await card
      .getByRole('button', { name: /Actions|Plus/ })
      .first()
      .click();
    await page.getByRole('menu').first().waitFor();
    ok(
      (await page.getByRole('menuitemcheckbox', { name: /catalogue|page publique/ }).count()) === 0,
      'Catalogue « toutes les démos » : pas d’entrée dans le menu',
    );
    await page.context().close();
  }

  // ===== Démo dépubliée (jamais publiée : partager-publier.e2e.cjs, SH-01) =====
  {
    const { page } = await open(`/demos/${DEMO}/analytics?share=lien`, (state, demo) => {
      demo.status = 'draft';
    });
    const d = dlg(page);
    await d.locator('.shd-banner').waitFor();
    ok(
      (await d.locator('.shd-banner').getAttribute('role')) === 'status' &&
        (await d.locator('.shd-banner span').textContent()) === 'Publiez la démo pour activer le lien.' &&
        // PUB-02 §2 (8665a118) : la vue Statistiques ne publie pas sur place, « Publier » est un lien vers ?publier=1
        (await d.locator('.shd-banner').getByRole('link', { name: 'Publier' }).count()) === 1,
      'non publiée : bandeau « Publiez la démo pour activer le lien. » + « Publier »',
    );
    ok(
      (await d.locator('.shd-head p').last().textContent()) === 'Pas encore publiée',
      'en-tête : « Pas encore publiée »',
    );
    ok(
      (await d.locator('#sh-pub').isDisabled()) &&
        (await d.getByRole('link', { name: 'Ouvrir la démo dans un nouvel onglet' }).count()) === 0,
      'non publiée : le lien est grisé, « Ouvrir » indisponible',
    );
    const off = await d
      .locator('.shl-acts .fd-btn')
      .evaluateAll((l) =>
        l.map(
          (b) =>
            b.tagName === 'BUTTON' &&
            b.getAttribute('aria-disabled') === 'true' &&
            b.dataset.tip === 'Publiez la démo pour envoyer son lien.' &&
            Number(getComputedStyle(b).opacity) < 1,
        ),
      );
    ok(
      off.length === 4 && off.every(Boolean),
      'non publiée : copie, e‑mail, message et QR code désactivés, grisés, avec la raison',
    );
    ok((await d.locator('.shl-access').count()) === 1, 'non publiée : l’accès se règle déjà');
    await shot(page, 'partager-nonpubliee');
    await axe(page, 'Non publiée');
    await d.locator('.shd-banner').getByRole('link', { name: 'Publier' }).click();
    await page.waitForFunction((id) => location.hash.startsWith(`#/demos/${id}/edit`), DEMO);
    ok(true, '« Publier » du bandeau mène à la publication, dans l’éditeur');
    await page.context().close();
  }

  ok(errors.length === 0, `aucune erreur JavaScript (${errors.join(' | ')})`);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

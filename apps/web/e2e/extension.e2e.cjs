/**
 * Page Extension (retours du 24/11, 2e série §7 ; r110 et r122 du 19/12 : l'état de l'extension, au présent, avec
 * la détection et les textes de l'étape 4 du premier lancement).
 *  - extension absente : puce des navigateurs, « Installez l’extension », « Pas encore installée sur ce navigateur »,
 *    « Ce qu’elle fait » (3 lignes) ; « Installer l’extension » vers la boutique si un lien est configuré
 *    (VITE_EXTENSION_URL), sinon « Extension TutoClick », « Importer des images » et, si l'espace a un lien de support,
 *    « Demander l'extension » pour qui l'administre (lot B du 25/12) ; plus de « Bientôt » ;
 *    la page passe seule à l'état installé quand l'extension se déclare (relue toutes les 2 s) ;
 *  - extension présente : « Installée sur ce navigateur · version … », « Démarrer une capture », l'aide, trois faits
 *    (version, dernière capture, raccourci) et « Bien capturer ».
 *  - téléphone (WIDTH=390) : ni « Démarrer une capture » ni raccourci ; l'import d'images et la phrase du premier lancement
 *    (revue du 31/12, L1-07).
 * Données fictives. Usage : [THEME=dark] [WIDTH=390] [SHOTS_DIR=…] node e2e/extension.e2e.cjs
 */
const { chromium } = require('playwright');
const { install, seed } = require('./fake-supabase.cjs');
const { avecLien } = require('./_lien-extension.cjs');
const { sfx, themedContext } = require('./_theme.cjs');
const APP = process.env.APP_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS_DIR;
const WIDTH = Number(process.env.WIDTH || 1440);
// Lot B (25/12) : sans lien d'installation, la phrase et l'import d'images prennent le relais
const SANS_LIEN =
  'L’extension TutoClick n’est pas encore disponible pour votre espace. En attendant, importez vos captures d’écran.';
const LECTEUR = 'L’extension TutoClick n’est pas encore disponible pour votre espace.';
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
const PHONE = WIDTH < 600;
const TELEPHONE =
  'Sur téléphone, importez vos captures. La capture en direct se fait sur ordinateur, avec l’extension.';

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const ok = (c, l) => {
    console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
    if (!c) process.exitCode = 1;
  };
  const open = async (prepare = () => {}, lien = false) => {
    const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 900 } });
    if (lien) await avecLien(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const state = seed();
    prepare(state);
    await install(page, state);
    await page.goto(`${APP}/#/extension`);
    await page.getByRole('heading', { name: 'Extension', level: 1 }).waitFor();
    return { page, state };
  };
  const shot = async (page, name) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${WIDTH}${sfx}.png` });
  };
  const noScroll = (page) =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

  // ===== Extension absente, lien de la boutique réglé (cas du site en ligne) =====
  {
    const { page, state } = await open(undefined, true);
    const hero = page.locator('.xt-hero');
    await hero.waitFor();
    ok(
      (await hero.locator('.xt-chip').innerText()).trim() === 'Chrome, Edge, Brave et Arc' &&
        (await hero.getByRole('heading', { name: 'Installez l’extension' }).count()) === 1 &&
        (await hero.locator('.xt-sub').innerText()).startsWith(
          'Elle enregistre une capture à chaque clic.',
        ) &&
        (await hero.locator('.xt-state').innerText()) === 'Pas encore installée sur ce navigateur',
      'r122 : absente, textes de l’étape 4 du premier lancement, « Pas encore installée sur ce navigateur »',
    );
    const what = (await hero.locator('.xt-benefits li').allInnerTexts()).map((x) => x.split(/\s/)[0]);
    ok(
      (await hero.getByRole('heading', { name: 'Ce qu’elle fait' }).count()) === 1 &&
        what.join('|') === 'Captures|Page|Vidéo',
      `r110 : « Ce qu’elle fait », 3 lignes au présent (captures, page HTML, vidéo) (${what.join('|')})`,
    );
    ok(
      !/Bientôt|créera|deviendra/.test(await page.locator('main').innerText()) &&
        (await page.locator('.fd-badge').count()) === 0,
      'r110 : plus de « Bientôt disponible » ni de futur',
    );
    const install = hero.getByRole('link', { name: /Installer l’extension/ });
    ok(
      (await install.getAttribute('target')) === '_blank' &&
        /noopener/.test((await install.getAttribute('rel')) || '') &&
        (await hero.locator('.fd-btn--primary').count()) === 1 &&
        (await install.evaluate((el) =>
          [...el.querySelectorAll('svg')].map((x) => x.getAttribute('class')).join(' '),
        )) === 'lucide lucide-arrow-up-right' &&
        /^Épinglez-la/.test(await hero.locator('.xt-help').innerText()),
      'lien configuré : « Installer l’extension », vers la boutique dans un nouvel onglet, puis « Épinglez-la… »',
    );
    ok(
      (await hero.locator('.xt-ill img').count()) === 0,
      'illustration maison (aucune capture de la boutique)',
    );
    ok(
      (await page
        .getByRole('navigation', { name: 'Utilitaires' })
        .getByRole('link', { name: 'Extension' })
        .getAttribute('aria-current')) === 'page' || WIDTH < 1024,
      'barre latérale : « Extension » est un lien, page active',
    );
    ok(await noScroll(page), 'absente : pas de défilement horizontal');
    await shot(page, 'extension-absente');
    // r122 : même détection que le premier lancement : l'extension se déclare, la page passe à l'état installé
    Object.assign(state.tables.profiles[0], {
      extension_seen_at: new Date().toISOString(),
      extension_version: '0.3.1',
    });
    await page.locator('.xt-ready').waitFor({ timeout: 6000 });
    ok(
      (await page.locator('.xt-ready [role="status"]').innerText()) ===
        'Installée sur ce navigateur · version 0.3.1',
      'r122 : extension déclarée pendant la visite, la page passe seule à « Installée sur ce navigateur »',
    );
    await page.context().close();
  }

  // ===== Lot B : sans lien d'installation, selon le rôle, avec et sans lien de support =====
  for (const role of ['owner', 'admin', 'editor', 'viewer'])
    for (const contact of ['support@acme.example', 'https://aide.acme.example/', null]) {
      const { page } = await open((s) => {
        s.tables.workspaces[0].settings = { ...s.tables.workspaces[0].settings, helpContact: contact };
        for (const m of s.tables.members) m.role = role;
      });
      const hero = page.locator('.xt-hero');
      await hero.waitFor();
      const label = `${role}, support ${contact ?? 'non renseigné'}`;
      const admin = role === 'owner' || role === 'admin';
      const ask = hero.getByRole('link', { name: 'Demander l’extension' });
      const href = (await ask.count()) ? await ask.getAttribute('href') : null;
      const imports = hero.getByRole('link', { name: 'Importer des images' });
      ok(
        (await hero.getByRole('heading', { name: 'Extension TutoClick' }).count()) === 1 &&
          (await hero.locator('.xt-sub').innerText()) === (role === 'viewer' ? LECTEUR : SANS_LIEN) &&
          (await imports.count()) === (role === 'viewer' ? 0 : 1) &&
          !/Écrivez-nous|Installez|Pas encore installée/.test(await hero.innerText()) &&
          (admin && contact
            ? href.startsWith(contact.startsWith('https:') ? contact : `mailto:${contact}`)
            : href === null),
        `${label} : « Extension TutoClick », import ${role === 'viewer' ? 'absent' : 'proposé'}, demande ${href ?? 'absente'}`,
      );
      ok(await noScroll(page), `${label} : pas de défilement horizontal`);
      if (contact?.includes('@') && (role === 'owner' || role === 'editor'))
        await shot(page, `extension-sans-lien-${role}`);
      if (role === 'owner' && contact === null) {
        await imports.click();
        const d = page.locator('dialog.new-demo-dialog[open]');
        await d.getByRole('group', { name: 'Importer des images' }).waitFor();
        ok(true, '« Importer des images » ouvre « Nouvelle démo » sur l’import');
      }
      await page.context().close();
    }

  // ===== Extension présente, version déclarée, capture connue =====
  {
    const { page, state } = await open((s) => {
      Object.assign(s.tables.profiles[0], {
        extension_seen_at: '2026-11-02T10:00:00Z',
        // Version publiée sur le Chrome Web Store (VITE_EXTENSION_VERSION, 0.3.1 par défaut)
        extension_version: '0.3.1',
        extension_last_capture_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
        extension_last_demo: DEMO,
      });
    });
    const title = state.tables.demos.find((d) => d.id === DEMO).title;
    const ready = page.locator('.xt-ready');
    await ready.waitFor();
    ok(
      (await ready.getByRole('heading', { name: 'L’extension est prête' }).count()) === 1 &&
        (await ready.locator('[role="status"]').innerText()) ===
          'Installée sur ce navigateur · version 0.3.1' &&
        (await ready.getByRole('button', { name: 'Voir l’article d’aide' }).count()) === 1,
      'r110 : présente, « Installée sur ce navigateur · version 0.3.1 », puis l’aide',
    );
    const facts = await page
      .locator('.xt-fact')
      .evaluateAll((l) =>
        l.map((f) => [f.querySelector('dt').textContent, f.querySelector('dd').textContent]),
      );
    ok(
      facts.map((f) => f[0]).join('|') === `Version|Dernière capture${PHONE ? '' : '|Raccourci'}`,
      `présente : les faits, le raccourci sur ordinateur seulement (${facts.map((f) => f[0]).join('|')})`,
    );
    ok(/^0\.3\.1 · à jour$/.test(facts[0][1].trim()), `version déclarée et à jour (${facts[0][1]})`);
    await page.waitForFunction(
      (t) => document.querySelectorAll('.xt-fact dd')[1]?.textContent.includes(t),
      title,
    );
    ok(
      /^il y a 2\sh · «\s.+\s»$/.test(await page.locator('.xt-fact dd').nth(1).innerText()),
      `dernière capture : date relative et nom de la démo (${await page.locator('.xt-fact dd').nth(1).innerText()})`,
    );
    ok(
      (await page.locator('.xt-keys kbd').allTextContents()).join('+') === (PHONE ? '' : 'Alt+Maj+S'),
      PHONE ? 'téléphone : pas de raccourci' : 'raccourci en touches',
    );
    ok(
      (await page.getByRole('heading', { name: 'Bien capturer' }).count()) === 1 &&
        (await page.locator('.xt-tips li').count()) === 3,
      'présente : « Bien capturer », trois conseils',
    );
    ok((await page.locator('.fd-btn--primary').count()) === 1, 'présente : un seul bouton primaire');
    ok(
      (await page.getByText(TELEPHONE).count()) === (PHONE ? 1 : 0) &&
        (await ready.getByRole('link', { name: 'Démarrer une capture' }).count()) === (PHONE ? 0 : 1) &&
        (await ready.getByRole('link', { name: 'Importer des images' }).count()) === (PHONE ? 1 : 0),
      PHONE
        ? 'téléphone : « Importer des images » et « Sur téléphone… » à la place de la capture'
        : 'ordinateur : « Démarrer une capture », sans la phrase du téléphone',
    );
    ok(await noScroll(page), 'présente : pas de défilement horizontal');
    await shot(page, 'extension-installee');
    const action = PHONE ? 'Importer des images' : 'Démarrer une capture';
    await ready.getByRole('link', { name: action }).click();
    await page.locator('dialog.new-demo-dialog[open]').waitFor();
    ok(true, `« ${action} » ouvre « Nouvelle démo »`);
    await page.context().close();
  }

  // ===== Extension présente, publiée avant la déclaration de version =====
  {
    const { page } = await open((s) => {
      s.tables.profiles[0].extension_seen_at = '2026-11-02T10:00:00Z';
    });
    await page.locator('.xt-fact').first().waitFor();
    ok(
      /^0\.2\.0 ou antérieure · /.test((await page.locator('.xt-fact dd').first().innerText()).trim()) &&
        (await page.locator('.xt-fact dd').nth(1).innerText()).trim() === 'Pas encore connue',
      'version non déclarée : « 0.2.0 ou antérieure », dernière capture « Pas encore connue »',
    );
    await page.context().close();
  }

  // ===== Extension présente, version plus ancienne que la version publiée =====
  // 0.2.0 (déclarée) et 0.1.0 (encore installée chez certains) : la page le dit, sans erreur
  for (const old of ['0.2.0', '0.1.0']) {
    const { page } = await open((s) => {
      Object.assign(s.tables.profiles[0], {
        extension_seen_at: '2026-11-02T10:00:00Z',
        extension_version: old,
      });
    });
    await page.locator('.xt-fact').first().waitFor();
    const version = (await page.locator('.xt-fact dd').first().innerText()).trim();
    const manage = page.locator('a.xt-manage');
    ok(
      version === `${old} · Mise à jour disponible` &&
        (await page.getByRole('heading', { name: 'L’extension est prête' }).count()) === 1 &&
        // Quand la fiche de la boutique est configurée, le lien y mène (nouvel onglet, sans référent)
        ((await manage.count()) === 0 ||
          (/^https:\/\//.test(await manage.getAttribute('href')) &&
            (await manage.getAttribute('target')) === '_blank' &&
            /noopener/.test(await manage.getAttribute('rel')))),
      `version ${old} installée : « Mise à jour disponible », la page reste utilisable (${version})`,
    );
    await page.context().close();
  }

  // ===== 0.4.25 : page ouverte par l'extension à son installation (compte qui ne l'a jamais vue) =====
  // L'extension répond après 400 ms ; « Installer l'extension » ne doit jamais apparaître, même un instant
  for (const connecte of [true, false]) {
    const ctx = await themedContext(b, { viewport: { width: WIDTH, height: 900 } });
    await avecLien(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const state = seed();
    Object.assign(state.tables.profiles[0], { extension_seen_at: null, extension_version: null });
    Object.assign(state, connecte ? {} : { signedOut: true, passwordSession: true });
    await install(page, state);
    await page.addInitScript(() => {
      window.chrome = window.chrome || {};
      window.chrome.runtime = {
        sendMessage: (_id, _msg, cb) => setTimeout(() => cb({ ok: true, version: '0.4.25' }), 400),
      };
      window.__absente = 0;
      window.__fantome = [];
      new MutationObserver(() => {
        if (document.querySelector('.xt-hero')) window.__absente++;
        const f = document.querySelector('.xt-ready[aria-busy="true"]');
        if (f)
          window.__fantome.push([
            getComputedStyle(f).visibility,
            f.innerText.trim() + f.querySelectorAll('[role], [aria-live]').length,
            Math.round(f.getBoundingClientRect().height),
          ]);
      }).observe(document, { childList: true, subtree: true, attributes: true });
    });
    await page.goto(`${APP}/#/extension`);
    const label = connecte ? 'installation, connecté' : 'installation, non connecté';
    if (!connecte) {
      await page.locator('#password').waitFor();
      ok(
        decodeURIComponent(page.url()).endsWith('/login?redirect=/extension'),
        `${label} : la connexion d’abord (${page.url().split('#')[1]})`,
      );
      await page.locator('#email').fill('alice@acme.example');
      await page.locator('#password').fill('mot-de-passe-fictif');
      await page.keyboard.press('Enter');
    }
    await page.locator('.xt-ready').waitFor();
    ok(
      page.url().endsWith('#/extension') &&
        (await page.locator('.xt-ready [role="status"]').innerText()) ===
          'Installée sur ce navigateur · version 0.4.25',
      `${label} : arrive sur la page Extension, état installé`,
    );
    ok(
      (await page.evaluate(() => window.__absente)) === 0,
      `${label} : « Installer l’extension » n’apparaît jamais`,
    );
    const fantome = await page.evaluate(() => ({
      vu: window.__fantome,
      carte: Math.round(document.querySelector('.xt-ready').getBoundingClientRect().height),
    }));
    ok(
      fantome.vu[0]?.[0] === 'hidden' &&
        fantome.vu.at(-1)[0] === 'visible' &&
        fantome.vu.every((f) => f[1] === '0') &&
        Math.abs(fantome.vu.at(-1)[2] - fantome.carte) <= 2,
      `${label} : fantôme au-delà de 300 ms, à la taille de la carte, rien d’annoncé (${JSON.stringify(fantome.vu.at(-1))}, carte ${fantome.carte})`,
    );
    await shot(page, `extension-installation-${connecte ? 'connecte' : 'connexion'}`);
    await ctx.close();
  }

  ok(errors.length === 0, `aucune erreur JS (${errors.join(' | ')})`);
  await b.close();
})();

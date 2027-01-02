/**
 * Lot 14 : l'extension sur de VRAIS sites publics (contenu, application d'une seule page, boutique de
 * démonstration, pages pièges, média avec bandeau de cookies). Pour chaque site et chaque mode, l'extension
 * construite et chargée fait une vraie capture, passe par l'écran de vérification et envoie au faux
 * Supabase (aucune écriture en production, aucun vrai compte : seuls des identifiants de test publiés par
 * le site de démonstration sont saisis).
 *
 * HORS CI : ce banc dépend du réseau et de sites qui changent. Il ne rend pas un verdict « vert / rouge »,
 * il produit un tableau site × mode à lire, et des images à regarder (jamais versées au dépôt, qui est
 * public : SHOTS_DIR doit être hors du dépôt).
 *
 * Prérequis : node e2e/mock-supabase.cjs, build WXT_E2E=1 WXT_DEBUGGER=1 (voir e2e/README de l'app).
 * Usage : node e2e/banc/vrais-sites.cjs [SITES=wikipedia,todomvc] [MODES=page,html] [SHOTS_DIR=…] [RAPPORT=…]
 *   VIVANT_PLUS=chunks,frames : allume les réglages L23 et L20 (éteints dans le paquet) ; le rapport donne alors
 *   le nombre et le poids des scripts de chaque écran. RECHARGER=1 : recharge la page une fois la capture lancée.
 *   VIVANT_DIR=dossier hors dépôt : garde les enregistrements vivants envoyés.
 *
 * Sections : 1. sites et gestes · 2. navigateur et extension · 3. modes captures · 4. modes HTML ·
 * 5. mode vidéo · 6. relecture comme le lecteur · 7. programme principal.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');

const { ouvrirDansApp } = require('./vrais-sites-app.cjs');

const MOCK = 'http://localhost:54400';
const WS = '11111111-1111-1111-1111-111111111111';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const SHOTS = process.env.SHOTS_DIR;
const RAPPORT = process.env.RAPPORT;
const VIEW = { width: 1280, height: 800 };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 10000, pas = 200) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await fn()) return true;
    await pause(pas);
  }
  return false;
};
const journal = async () => (await fetch(`${MOCK}/__log`)).json();

// ───────────────────────── 1. Sites et gestes ─────────────────────────
// Un geste = ce que ferait une personne (un clic, une saisie). `nav` : le geste change de page.
// `neutre` : un endroit sans effet où cliquer (essai de la pause).

const clic = (nom, cible, extra = {}) => ({
  nom,
  faire: async (page) => {
    // Le premier élément VISIBLE : une personne ne clique pas sur un élément caché
    const l = typeof cible === 'function' ? cible(page) : page.locator(cible).locator('visible=true').first();
    await l.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined);
    // Appui de 120 ms, comme une personne : un clic de script (0 ms) part avant la capture d'écran
    await l.click({ timeout: 8000, delay: 120 });
  },
  ...extra,
});

/** Bandeau de cookies : bouton d'accord, dans la page ou dans un cadre du prestataire de consentement. */
async function accepterCookies(page) {
  const mots =
    /^(tout accepter|accepter et fermer|accepter|j.accepte|accept all|i agree|yes, i agree|agree)$/i;
  for (const f of page.frames()) {
    const b = f.getByRole('button', { name: mots }).first();
    if (await b.isVisible().catch(() => false)) {
      await b.click({ timeout: 5000 });
      return true;
    }
  }
  return false;
}

const INTERNET = 'https://the-internet.herokuapp.com';
const SITES = [
  {
    id: 'wikipedia',
    famille: 'contenu',
    url: 'https://fr.wikipedia.org/wiki/Navigateur_web',
    pret: (p) => p.locator('#firstHeading').waitFor(),
    neutre: '#firstHeading',
    gestes: [
      clic('titre de l’article', '#firstHeading'),
      {
        nom: 'premier paragraphe',
        // Dans la marge du paragraphe : au milieu, le clic tomberait sur un lien et quitterait l'article
        faire: (p) =>
          p
            .locator('#mw-content-text p:not(:empty)')
            .locator('visible=true')
            .first()
            .click({ timeout: 8000, delay: 120, position: { x: 2, y: 2 } }),
      },
      clic('lien vers un autre article', '#mw-content-text p a[href$="/wiki/Logiciel"]', { nav: true }),
      clic('titre du second article', '#firstHeading'),
    ],
  },
  {
    id: 'mdn',
    famille: 'contenu',
    url: 'https://developer.mozilla.org/fr/docs/Web/HTML',
    pret: (p) => p.locator('h1').first().waitFor(),
    neutre: 'h1',
    gestes: [
      clic('titre', 'h1'),
      clic('premier paragraphe', 'main p'),
      clic('lien vers une autre page de documentation', 'main p a[href*="/docs/"]', { nav: true }),
      clic('titre de la seconde page', 'h1'),
    ],
  },
  {
    id: 'todomvc',
    famille: 'application d’une page',
    url: 'https://todomvc.com/examples/react/dist/',
    pret: (p) => p.locator('.new-todo').waitFor(),
    neutre: 'h1',
    gestes: [
      {
        nom: 'saisie d’une tâche puis Entrée',
        saisie: true,
        faire: async (p) => {
          await p.locator('.new-todo').click();
          await p.keyboard.type('Préparer la démo');
          await p.keyboard.press('Enter');
          await p.locator('.todo-list li').first().waitFor();
        },
      },
      clic('case de la tâche', '.todo-list li .toggle'),
      clic('filtre « Completed » (adresse changée sans rechargement)', 'a[href="#/completed"]'),
      clic('filtre « All »', 'a[href="#/"]'),
    ],
  },
  {
    id: 'excalidraw',
    famille: 'application d’une page',
    url: 'https://excalidraw.com/',
    pret: (p) => p.locator('canvas').first().waitFor(),
    neutre: null,
    gestes: [
      clic('outil rectangle', (p) => p.locator('[data-testid="toolbar-rectangle"]').first(), { force: true }),
      {
        nom: 'tracé d’un rectangle sur le canevas (glisser)',
        glisser: true,
        faire: async (p) => {
          await p.mouse.move(500, 350);
          await p.mouse.down();
          await p.mouse.move(700, 480, { steps: 8 });
          await p.mouse.up();
        },
      },
      clic('outil ellipse', (p) => p.locator('[data-testid="toolbar-ellipse"]').first()),
      { nom: 'clic sur le canevas', faire: (p) => p.mouse.click(300, 600) },
    ],
  },
  {
    id: 'saucedemo',
    famille: 'boutique de démonstration',
    url: 'https://www.saucedemo.com/',
    pret: (p) => p.locator('#user-name').waitFor(),
    neutre: '.login_logo, .app_logo',
    // Identifiants de test publiés sur la page d'accueil du site lui-même
    secret: 'secret_sauce',
    gestes: [
      {
        nom: 'saisie de l’identifiant et du mot de passe de test',
        saisie: true,
        faire: async (p) => {
          await p.locator('#user-name').click();
          await p.keyboard.type('standard_user');
          await p.locator('#password').click();
          await p.keyboard.type('secret_sauce');
        },
      },
      clic('bouton « Login » (page suivante sans rechargement)', '#login-button', { nav: true }),
      clic('« Add to cart »', '[data-test="add-to-cart-sauce-labs-backpack"]'),
      clic('panier', '.shopping_cart_link', { nav: true }),
      clic('« Checkout »', '[data-test="checkout"]', { nav: true }),
    ],
  },
  {
    id: 'media-cookies',
    famille: 'média avec bandeau de cookies',
    url: 'https://www.20minutes.fr/',
    pret: async (p) => {
      await p.locator('body').waitFor();
      await pause(4000);
    },
    neutre: null,
    gestes: [
      { nom: 'accord du bandeau de cookies', cookies: true, faire: accepterCookies },
      clic('premier titre de la une', 'main a h2, main h2 a, article a', { nav: true }),
      clic('titre de l’article', 'h1'),
    ],
  },
  // ── Pages pièges ──
  {
    id: 'piege-iframe',
    famille: 'pièges',
    url: `${INTERNET}/iframe`,
    pret: (p) => p.locator('iframe').first().waitFor(),
    neutre: 'h3',
    gestes: [
      clic('titre de la page', 'h3'),
      {
        nom: 'clic dans le cadre (éditeur de texte)',
        cadre: true,
        faire: (p) => p.frameLocator('iframe').first().locator('body').click({ timeout: 8000 }),
      },
    ],
  },
  {
    id: 'piege-modale',
    famille: 'pièges',
    url: `${INTERNET}/entry_ad`,
    pret: (p) => p.locator('.modal').first().waitFor({ state: 'visible' }),
    neutre: null,
    gestes: [
      clic('texte de la fenêtre modale', '.modal .modal-body p'),
      clic('« Close » de la fenêtre modale', '.modal .modal-footer p'),
      clic('titre de la page', 'h3'),
    ],
  },
  {
    id: 'piege-survol',
    famille: 'pièges',
    url: `${INTERNET}/hovers`,
    pret: (p) => p.locator('.figure').first().waitFor(),
    neutre: 'h3',
    gestes: [
      {
        nom: 'survol d’une image puis clic sur le lien apparu',
        nav: true,
        faire: async (p) => {
          await p.locator('.figure').first().hover();
          await p.locator('.figure').first().locator('a').click({ timeout: 8000 });
        },
      },
    ],
  },
  {
    id: 'piege-glisser',
    famille: 'pièges',
    url: `${INTERNET}/drag_and_drop`,
    pret: (p) => p.locator('#column-a').waitFor(),
    neutre: 'h3',
    gestes: [
      {
        nom: 'glisser A sur B',
        glisser: true,
        faire: (p) => p.locator('#column-a').dragTo(p.locator('#column-b')),
      },
      clic('colonne après le glisser', '#column-a'),
    ],
  },
  {
    id: 'piege-nouvel-onglet',
    famille: 'pièges',
    url: `${INTERNET}/windows`,
    pret: (p) => p.locator('.example a').first().waitFor(),
    neutre: 'h3',
    gestes: [
      clic('lien qui ouvre un nouvel onglet', '.example a', { onglet: true }),
      {
        nom: 'clic dans le nouvel onglet',
        ailleurs: true,
        faire: async (p) => {
          const n = p
            .context()
            .pages()
            .find((x) => /\/windows\/new/.test(x.url()));
          if (!n) throw new Error('nouvel onglet introuvable');
          await n.bringToFront();
          await n.locator('h3').click({ timeout: 8000 });
        },
      },
    ],
  },
  {
    id: 'piege-alertes',
    famille: 'pièges',
    url: `${INTERNET}/javascript_alerts`,
    pret: (p) => p.locator('button').first().waitFor(),
    neutre: 'h3',
    // Les fenêtres du navigateur sont acceptées comme le ferait une personne (réglé à l'ouverture)
    gestes: [
      clic('bouton qui ouvre une alerte', 'button[onclick="jsAlert()"]'),
      clic('bouton qui ouvre une confirmation', 'button[onclick="jsConfirm()"]'),
      clic('résultat affiché', '#result'),
    ],
  },
  {
    id: 'piege-chargement-lent',
    famille: 'pièges',
    url: `${INTERNET}/dynamic_loading/2`,
    pret: (p) => p.locator('#start button').waitFor(),
    neutre: 'h3',
    gestes: [
      clic('« Start » (contenu qui arrive 5 s plus tard)', '#start button'),
      {
        nom: 'clic sur le texte arrivé après l’attente',
        faire: async (p) => {
          await p.locator('#finish h4').waitFor({ state: 'visible', timeout: 15000 });
          await p.locator('#finish h4').click();
        },
      },
    ],
  },
  {
    id: 'piege-defilement-infini',
    famille: 'pièges',
    url: `${INTERNET}/infinite_scroll`,
    pret: (p) => p.locator('.jscroll-added').first().waitFor(),
    neutre: 'h3',
    gestes: [
      {
        nom: 'défilement de trois écrans puis clic sur un paragraphe',
        faire: async (p) => {
          for (let i = 0; i < 3; i++) {
            await p.mouse.wheel(0, 900);
            await pause(700);
          }
          await p.locator('.jscroll-added').last().click({ timeout: 8000 });
        },
      },
      clic('titre, après retour en haut', 'h3'),
    ],
  },
  // ── Lot 15 : administration, onglets, glisser-déposer, pages longues, formulaires, site lent ──
  ...require('./vrais-sites-lot15.cjs')({ clic, pause }),
  // ── Lot 16 : éditeurs de texte, tableaux, cartes et graphiques (canevas), sites en français ──
  ...require('./vrais-sites-lot16.cjs')({ clic, pause }),
  // ── Lot 18 : logiciels métier avec démo publique (CRM, gestion, parc, agenda, tableurs) ──
  ...require('./vrais-sites-lot18.cjs')({ clic, pause }),
  // ── Banc du 25/12 : tableaux de bord et applications de gestion riches (supervision, audience, administration) ──
  ...require('./vrais-sites-lot24.cjs')({ clic, pause }),
  // ── Banc du 25/12 (soir) : tableau de bord, boutique et documentation, trois sites jamais essayés ──
  ...require('./vrais-sites-lot26.cjs')({ clic, pause }),
];

// ───────────────────────── 2. Navigateur et extension ─────────────────────────

/** Ouvre Chromium avec l'extension, le site prêt et le popup connecté (faux compte du faux Supabase). */
async function ouvrir(site) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  // Profil neuf, gestionnaire de mots de passe de Chrome coupé : sa bulle « mot de passe compromis »
  // (le mot de passe de test du site de démonstration est public) avale les clics suivants, avec ou sans
  // l'extension. Une personne la fermerait ; ici personne n'est là pour le faire.
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-vrai-'));
  fs.mkdirSync(path.join(profil, 'Default'), { recursive: true });
  fs.writeFileSync(
    path.join(profil, 'Default', 'Preferences'),
    JSON.stringify({
      credentials_enable_service: false,
      profile: { password_manager_enabled: false, password_manager_leak_detection: false },
    }),
  );
  const ctx = await chromium.launchPersistentContext(profil, {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: VIEW,
    ...(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {}),
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      '--use-fake-device-for-media-stream',
    ],
  });
  ctx.setDefaultTimeout(20000);
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  const erreursPage = [];
  page.on('pageerror', (e) => erreursPage.push(String(e.message).slice(0, 160)));
  page.on('dialog', (d) => d.accept().catch(() => undefined));
  await page.goto(site.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await site.pret(page);
  await pause(1200);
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
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id ?? null,
    page.url(),
  );
  if (tabId == null) throw new Error('onglet du site introuvable');
  const envoyerMsg = (m) =>
    popup.evaluate(
      (x) =>
        chrome.runtime
          .sendMessage(x)
          .then((r) => r ?? null)
          .catch((e) => ({ erreur: e.message })),
      m,
    );
  const status = () => envoyerMsg({ type: 'fd:status' });
  // Le micro simulé est accordé à l'extension, comme une personne qui a déjà dit oui à Chrome
  const cdp = await ctx.newCDPSession(popup);
  await cdp
    .send('Browser.setPermission', {
      permission: { name: 'microphone' },
      setting: 'granted',
      origin: `chrome-extension://${extId}`,
    })
    .catch(() => undefined);
  return { ctx, page, popup, tabId, envoyerMsg, status, erreursPage, extId };
}

/** Joue les gestes ; pour chacun, dit si le compteur d'étapes du service a avancé. */
async function jouer(s, site, attente = 9000, shots = null) {
  const faits = [];
  let dernier = 0;
  for (const g of site.gestes) {
    const avant = (await s.status())?.steps ?? 0;
    // Anti double-clic des barres : 400 ms entre deux clics, comme une personne
    while (Date.now() - dernier < 500) await pause(50);
    let erreur = null;
    try {
      await g.faire(s.page);
    } catch (e) {
      erreur = String(e.message).split('\n')[0].slice(0, 140);
    }
    dernier = Date.now();
    if (g.nav) await s.page.waitForLoadState('domcontentloaded').catch(() => undefined);
    const compte = erreur
      ? false
      : await until(async () => ((await s.status())?.steps ?? 0) > avant, attente);
    // Copie HTML : la barre dit « Capture de la page… Attendez la fin avant de cliquer ». Le banc fait comme une
    // personne qui suit cette consigne : il attend que la barre ait fini (12 s au plus) avant le geste suivant.
    const patiente = !(await until(
      () =>
        s.page
          .evaluate(
            () =>
              ![...document.querySelectorAll('[data-fd-ui]')].some((h) =>
                h.shadowRoot?.querySelector('.bar.is-busy'),
              ),
          )
          .catch(() => true),
      12000,
    ));
    const st = await s.status();
    faits.push({
      geste: g.nom,
      erreur,
      compte,
      etapes: st?.steps ?? 0,
      manque: !!st?.missed,
      ...(patiente ? { barreOccupee: true } : {}),
    });
    // Une image après chaque geste : ce que la personne a sous les yeux à ce moment-là
    if (shots) await s.page.screenshot({ path: `${shots}-geste-${faits.length}.png` }).catch(() => undefined);
    await pause(600);
  }
  return faits;
}

const barre = (page) =>
  page.evaluate(() => {
    const h = [...document.querySelectorAll('[data-fd-ui]')].find((e) => e.shadowRoot?.querySelector('.bar'));
    const b = h?.shadowRoot.querySelector('.bar');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return {
      visible: r.width > 0 && r.height > 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1,
      w: Math.round(r.width),
      h: Math.round(r.height),
      texte: b.innerText.replace(/\s+/g, ' ').trim().slice(0, 160),
    };
  });

// ───────────────────────── 3. Modes captures (Page, Élément, Zone, guidée, ajout) ─────────────────────────

const FILL = {
  demoId: '33333333-3333-3333-3333-333333333333',
  title: 'Prise en main',
  steps: [
    { id: 's-a', title: 'Se connecter' },
    { id: 's-b', title: 'Repérer le menu' },
  ],
};
const DEMO = { id: '55555555-5555-4555-8555-555555555555', title: 'Créer une facture' };

async function captures(site, variante, shots) {
  const s = await ouvrir(site);
  const r = { variante };
  try {
    const debut = (await journal()).length;
    const extra =
      variante === 'guidee' ? { fill: FILL, title: '' } : variante === 'ajout' ? { appendDemo: DEMO } : {};
    r.depart = await s.envoyerMsg({
      type: 'fd:start',
      workspaceId: WS,
      title: `Vrai site, ${site.id}`,
      tabId: s.tabId,
      ...extra,
    });
    await s.page.bringToFront();
    r.barreVue = await until(async () => !!(await barre(s.page)), 8000);
    r.barre = await barre(s.page);
    if (variante === 'element' || variante === 'zone') {
      await s.page.locator(`[data-fd-ui] .seg button[data-mode="${variante}"]`).click();
      if (variante === 'zone') await s.page.locator('[data-fd-ui] .ok').click();
      await pause(400);
    }
    if (shots) await s.page.screenshot({ path: `${shots}-barre.png` });
    // Pause : un clic ne doit rien capturer ; reprise : la capture revient
    if (site.neutre && variante === 'page') {
      await s.envoyerMsg({ type: 'fd:pause' });
      const enPause = (await s.status())?.paused === true;
      const avant = (await s.status())?.steps ?? 0;
      await s.page
        .locator(site.neutre)
        .first()
        .click({ timeout: 8000 })
        .catch(() => undefined);
      await pause(2000);
      r.pause = { enPause, rienCapture: ((await s.status())?.steps ?? 0) === avant };
      await s.envoyerMsg({ type: 'fd:pause' });
      r.pause.reprise = (await s.status())?.paused === false;
      await pause(500);
    }
    r.gestes = await jouer(s, site, 9000, shots);
    r.onglets = ((await s.status())?.tabs ?? []).length;
    // Les captures gardées dans le navigateur, lues AVANT l'arrêt : sans donnée personnelle repérée,
    // l'envoi part seul (L60 §3) et l'écran de vérification ne reste pas ouvert.
    // Chaque image : taille réelle, et « vide » si elle est d'une seule couleur (capture ratée)
    const prises = await s.popup.evaluate(async (garder) => {
      const db = await new Promise((res, rej) => {
        const q = indexedDB.open('fd-pending', 1);
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
      const all = await new Promise((res) => {
        const g = db.transaction('captures').objectStore('captures').getAll();
        g.onsuccess = () => res(g.result);
      });
      const out = [];
      for (const c of all.sort((a, b) => a.order - b.order)) {
        const bmp = await createImageBitmap(c.image);
        const k = new OffscreenCanvas(64, 40);
        const x = k.getContext('2d');
        x.drawImage(bmp, 0, 0, 64, 40);
        const d = x.getImageData(0, 0, 64, 40).data;
        const couleurs = new Set();
        for (let i = 0; i < d.length; i += 4)
          couleurs.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4));
        const crop = c.frame?.crop;
        const b64 = garder
          ? await new Promise((res) => {
              const f = new FileReader();
              f.onload = () => res(String(f.result).split(',')[1]);
              f.readAsDataURL(c.image);
            })
          : null;
        out.push({
          w: bmp.width,
          h: bmp.height,
          couleurs: couleurs.size,
          titre: (c.label || c.title || '').slice(0, 60),
          url: String(c.url ?? '').slice(0, 80),
          cadre: crop ? [crop.x, crop.y, crop.w, crop.h].map((n) => Math.round(n * 100)).join(',') : '',
          zones: (c.zones ?? []).length,
          b64,
        });
      }
      return out;
    }, !!shots);
    prises.forEach((c, i) => {
      if (shots && c.b64) fs.writeFileSync(`${shots}-capture-${i + 1}.png`, Buffer.from(c.b64, 'base64'));
      delete c.b64;
    });
    r.images = prises;
    const reviewP = s.ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 30000 });
    await s.envoyerMsg({ type: 'fd:stop' });
    const review = await reviewP;
    await review.setViewportSize({ width: 1440, height: 900 }).catch(() => undefined);
    await review.waitForSelector('#state.is-done', { timeout: 60000 }).catch(() => undefined);
    await pause(400);
    r.donnees = await review
      .locator('.rv-row')
      .count()
      .catch(() => null);
    r.bouton = (
      await review
        .locator('#send')
        .innerText({ timeout: 3000 })
        .catch(() => '')
    ).trim();
    // L60 §3 : sans donnée personnelle repérée, l'envoi part seul et la barre de l'onglet montre l'avancement
    r.envoiSeul =
      !r.bouton || /^Envoi/.test(r.bouton) || review.isClosed() || !review.url().includes('/review.html');
    if (shots && !r.envoiSeul)
      await review.screenshot({ path: `${shots}-verification.png`, fullPage: true }).catch(() => undefined);
    if (shots && r.envoiSeul)
      await s.page.screenshot({ path: `${shots}-envoi-seul.png` }).catch(() => undefined);
    if (!r.envoiSeul) await review.click('#send', { timeout: 5000 }).catch(() => undefined);
    r.envoi = await until(async () => {
      const log = (await journal()).slice(debut);
      return (
        log.filter((l) => l.u.startsWith('/storage/v1/object/captures/')).length >= r.images.length &&
        r.images.length > 0
      );
    }, 30000);
    await pause(1500);
    const log = (await journal()).slice(debut);
    r.envoyes = {
      images: log.filter((l) => l.u.startsWith('/storage/v1/object/captures/')).length,
      etapes: log.filter((l) => /^(POST|PATCH)$/.test(l.m) && l.u.startsWith('/rest/v1/steps')).length,
    };
    // Arrivée dans l'app : l'écran rend la main à l'éditeur de la démo
    r.arrivee = review.isClosed() ? 'onglet fermé' : review.url().replace(/^.*#/, '#').slice(0, 80);
    r.erreurEnvoi = (
      await review
        .locator('#send-err:not([hidden])')
        .innerText({ timeout: 1500 })
        .catch(() => '')
    ).slice(0, 160);
  } catch (e) {
    r.erreur = String(e.message).split('\n')[0].slice(0, 200);
    if (process.env.DEBUG) console.log(e.stack);
  }
  r.dernierMessage = (await s.status().catch(() => null))?.lastError ?? null;
  r.erreursPage = s.erreursPage.slice(0, 3);
  await s.ctx.close();
  return r;
}

// ───────────────────────── 4. Modes HTML (démo HTML guidée, Sandbox) ─────────────────────────

async function html(site, kind, shots) {
  const s = await ouvrir(site);
  const r = { variante: kind };
  try {
    const debut = (await journal()).length;
    // Image du site vivant, avant la barre : référence pour juger la copie rejouée
    r.vivant = (await s.page.screenshot()).toString('base64');
    await s.popup.evaluate(
      (k) => chrome.storage.local.set({ 'fd.htmlKind': k, 'fd.htmlNoticeOk': true }),
      kind,
    );
    // L23 et L20 : réglages éteints dans le paquet, allumés ici à la demande (VIVANT_PLUS=chunks,frames)
    const plus = (process.env.VIVANT_PLUS ?? '').split(',').filter(Boolean);
    if (plus.length)
      await s.popup.evaluate(
        (p) =>
          chrome.storage.session.set({
            'fd.e2e.liveChunks': p.includes('chunks'),
            'fd.e2e.liveFrames': p.includes('frames'),
          }),
        plus,
      );
    r.depart = await s.envoyerMsg({
      type: 'fd:start',
      workspaceId: WS,
      title: `Vrai site, ${site.id}`,
      tabId: s.tabId,
      mode: 'html',
    });
    await s.page.bringToFront();
    r.premierePage = await until(async () => ((await s.status())?.steps ?? 0) >= 1, 20000);
    r.barre = await barre(s.page);
    if (shots) await s.page.screenshot({ path: `${shots}-barre.png` });
    // L23 : la page où la capture démarre était déjà chargée (le navigateur n'a gardé que ses 250 premières
    // ressources). RECHARGER=1 la recharge une fois la capture lancée, pour comparer le nombre de scripts gardés.
    if (process.env.RECHARGER === '1') {
      const avant = (await s.status())?.steps ?? 0;
      await s.page.reload();
      await site.pret(s.page).catch(() => undefined);
      r.rechargee = await until(async () => ((await s.status())?.steps ?? 0) > avant, 30000);
    }
    r.gestes = await jouer(s, site, 6000, shots);
    const reviewP = s.ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), {
      timeout: 30000,
    });
    await s.envoyerMsg({ type: 'fd:stop' });
    const review = await reviewP;
    await review.setViewportSize({ width: 1440, height: 900 });
    await review.waitForSelector('#send', { timeout: 30000 });
    await pause(1500);
    r.pages = await review.evaluate(
      () =>
        new Promise((res) => {
          const q = indexedDB.open('fd-html', 1);
          q.onsuccess = () => {
            const g = q.result.transaction('pages').objectStore('pages').getAll();
            g.onsuccess = () =>
              res(
                g.result.map((p) => ({
                  url: String(p.url ?? '').slice(0, 90),
                  octets: (p.html ?? '').length,
                  lien: p.clickLabel ?? null,
                  saisie: p.clickTyped ?? null,
                  vivant: !!p.live,
                })),
              );
          };
        }),
    );
    r.groupes = await review.evaluate(() =>
      [...document.querySelectorAll('section.grp')].map((g) => ({
        titre: g.querySelector('h2, h3')?.textContent.trim(),
        lignes: g.querySelectorAll('li').length,
      })),
    );
    if (
      await review
        .locator(`#kind [data-kind="${kind}"]`)
        .isVisible()
        .catch(() => false)
    )
      await review.click(`#kind [data-kind="${kind}"]`);
    r.resume = (
      await review
        .locator('#sumbar')
        .innerText({ timeout: 1500 })
        .catch(() => '')
    )
      .replace(/\s+/g, ' ')
      .slice(0, 200);
    if (shots) await review.screenshot({ path: `${shots}-verification.png`, fullPage: true });
    await review.click('#send');
    r.envoi = await until(async () => {
      const log = (await journal()).slice(debut);
      const pages = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.html).length;
      const steps = log.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps')).length;
      return pages > 0 && steps >= pages;
    }, 90000);
    // Les dernières écritures (bulles, liens) suivent les étapes : on attend que le journal ne bouge plus
    let taille = -1;
    await until(async () => {
      const n = (await journal()).length;
      const calme = n === taille;
      taille = n;
      await pause(1200);
      return calme;
    }, 20000);
    const log = (await journal()).slice(debut);
    r.copies = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.html).map((l) => l.html);
    r.vivantes = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.live).map((l) => l.live);
    // VIVANT_DIR (hors dépôt) : les enregistrements vivants tels qu'envoyés, pour chercher la cause d'un écart
    if (process.env.VIVANT_DIR) {
      fs.mkdirSync(process.env.VIVANT_DIR, { recursive: true });
      fs.writeFileSync(
        path.join(process.env.VIVANT_DIR, `${site.id}-${kind}.json`),
        JSON.stringify(r.vivantes),
      );
    }
    // L23 et L20 : scripts et cadres de chaque enregistrement vivant, en nombre et en poids (Mo)
    const mo = (xs) =>
      Math.round(((xs ?? []).reduce((n, x) => n + (x.code ?? '').length, 0) / 1048576) * 100) / 100;
    r.scripts = r.vivantes.map((l) => ({
      url: String(l.url).slice(0, 80),
      scripts: (l.scripts ?? []).length,
      modules: (l.modules ?? []).length,
      chunks: l.chunks ? l.chunks.length : null,
      cadres: l.frames ? l.frames.length : null,
      moScripts: mo(l.scripts),
      moModules: mo(l.modules),
      moChunks: mo(l.chunks),
    }));
    r.etapes = log.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps')).length;
    // Ce que l'extension a écrit (démo, étapes, bulles) : rouvert ensuite dans la vraie app
    const ecrit = (u) =>
      log.filter((l) => l.m === 'POST' && l.u.startsWith(u) && l.body).map((l) => JSON.parse(l.body));
    r.envoi = r.envoi && true;
    r.ecrit = {
      demo: ecrit('/rest/v1/demos')[0] ?? null,
      steps: ecrit('/rest/v1/steps'),
      hotspots: ecrit('/rest/v1/hotspots'),
    };
    r.erreurEnvoi = (
      await review
        .locator('#send-err:not([hidden])')
        .innerText({ timeout: 1500 })
        .catch(() => '')
    ).slice(0, 160);
    // Secret saisi pendant la capture (mot de passe de test) : jamais dans la valeur d'un champ envoyé ni
    // dans une étape. (Le site de démonstration l'écrit lui-même en clair sur sa page : ce texte-là reste.)
    if (site.secret) {
      const pages = JSON.stringify([r.copies, r.vivantes]);
      const etapes = log.filter((l) => l.u.startsWith('/rest/v1/steps')).map((l) => l.body ?? '');
      r.fuite =
        new RegExp(`value=\\\\?["']${site.secret}`).test(pages) || etapes.join(' ').includes(site.secret);
      // Où le secret a été trouvé (60 caractères avant), pour le rapport
      r.fuiteOu = etapes
        .join(' ')
        .split(site.secret)
        .slice(0, -1)
        .map((avant) => avant.slice(-60))
        .slice(0, 4);
    }
  } catch (e) {
    r.erreur = String(e.message).split('\n')[0].slice(0, 200);
    if (process.env.DEBUG) console.log(e.stack);
  }
  r.dernierMessage = (await s.status().catch(() => null))?.lastError ?? null;
  r.erreursPage = s.erreursPage.slice(0, 3);
  await s.ctx.close();
  return r;
}

// ───────────────────────── 5. Mode vidéo (faux flux, avec ou sans micro simulé) ─────────────────────────

async function video(site, micro, shots) {
  const s = await ouvrir(site);
  const r = { variante: micro ? 'video-micro' : 'video' };
  try {
    r.depart = await s.envoyerMsg({
      type: 'fd:start',
      workspaceId: WS,
      title: `Vrai site, ${site.id}`,
      tabId: s.tabId,
      mode: 'video',
      streamId: 'fd-e2e-faux-flux',
      mic: micro,
    });
    await s.page.bringToFront();
    r.demarre = await until(async () => {
      const st = await s.status();
      return st?.recording === true && !st.countdown && !st.pausedAt;
    }, 15000);
    const st0 = await s.status();
    r.micro = { demande: micro, actif: !!st0?.micOn, refuse: !!st0?.micDenied, attente: !!st0?.accessAsked };
    r.barre = await barre(s.page);
    if (shots) await s.page.screenshot({ path: `${shots}-barre.png` });
    // Pause et reprise par la barre du service
    await s.envoyerMsg({ type: 'fd:video-pause' });
    const enPause = !!(await s.status())?.pausedAt;
    await pause(800);
    await s.envoyerMsg({ type: 'fd:video-pause' });
    r.pause = { enPause, reprise: !(await s.status())?.pausedAt };
    r.gestes = await jouer(s, site, 6000, shots);
    await pause(1500);
    const reviewP = s.ctx.waitForEvent('page', (p) => p.url().includes('/video-review.html'), {
      timeout: 40000,
    });
    await s.envoyerMsg({ type: 'fd:video-stop' });
    await s.envoyerMsg({ type: 'fd:stop' });
    const review = await reviewP;
    await review.waitForLoadState('domcontentloaded');
    await pause(1500);
    r.video = await review.evaluate(
      () =>
        new Promise((res) => {
          const q = indexedDB.open('fd-video', 1);
          q.onsuccess = () => {
            const g = q.result.transaction('video').objectStore('video').get('current');
            g.onsuccess = () => {
              const x = g.result;
              if (!x) return res(null);
              const blobs = Object.entries(x).filter(([, b]) => b instanceof Blob);
              res({
                fichiers: blobs.map(([k, b]) => `${k}:${b.type}:${b.size}`),
                dureeMs: x.durationMs ?? x.duration ?? null,
                reperes: (x.marks ?? []).map((m) => m.label),
                audio: x.hasAudio ?? x.audio ?? null,
                // Données repérées et suivies pour le flou : combien, et combien dès le début de la vidéo (une
                // donnée déjà à l'écran quand l'enregistrement commence doit l'être tout de suite). Extraits masqués
                aFlouter: (x.masks ?? []).length,
                desLeDebut: (x.masks ?? []).filter((m) => {
                  const t = m.frames.find((f) => f.rects.length)?.t;
                  return t !== undefined && t <= 1500;
                }).length,
                exemples: (x.masks ?? []).slice(0, 4).map((m) => `${m.type} ${m.excerpt}`),
              });
            };
          };
          q.onerror = () => res(null);
        }),
    );
    if (shots) await review.screenshot({ path: `${shots}-revue.png`, fullPage: true });
  } catch (e) {
    r.erreur = String(e.message).split('\n')[0].slice(0, 200);
    if (process.env.DEBUG) console.log(e.stack);
  }
  r.dernierMessage = (await s.status().catch(() => null))?.lastError ?? null;
  r.erreursPage = s.erreursPage.slice(0, 3);
  await s.ctx.close();
  return r;
}

// ───────────────────────── 6. Relecture comme le lecteur ─────────────────────────

const HOTE = `<!doctype html><html><head><style>html,body{margin:0}iframe{border:0;width:${VIEW.width}px;height:${VIEW.height}px;display:block}</style></head>
<body><iframe id="f" sandbox="allow-scripts"></iframe><script>
  window.__ready = 0;
  addEventListener('message', (e) => { if (e.data && e.data.fd === 1 && e.data.t === 'ready') window.__ready++; });
</script></body></html>`;

/** Rejoue chaque copie envoyée dans l'iframe du lecteur ; rend l'image, les sorties réseau, les erreurs. */
async function relire(b, docs, shots, suffixe) {
  const ctx = await b.newContext({ viewport: VIEW, locale: 'fr-FR' });
  const page = await ctx.newPage();
  // Demandes faites pendant la relecture, relevées par l'outil de débogage : adresse sans sa requête, type de
  // ressource, initiateur. Celles que la règle de la coque arrête (`bloquee`) ne sont pas sorties.
  // SORTIES=fichier.json garde ce détail
  const detail = [];
  {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    // Une demande annoncée puis arrêtée par la règle de la coque n'est pas sortie : elle est comptée à part
    cdp.on('Network.loadingFailed', (e) => {
      const d = detail.find((x) => x.id === e.requestId);
      if (d && e.blockedReason) d.bloquee = e.blockedReason;
    });
    cdp.on('Network.requestWillBeSent', (e) => {
      if (/^(data|about|blob):/.test(e.request.url)) return;
      const pile = e.initiator.stack?.callFrames?.[0];
      detail.push({
        id: e.requestId,
        relecture: suffixe || '-fixe',
        adresse: e.request.url.split(/[?#]/)[0].slice(0, 160),
        type: e.type,
        initiateur: e.initiator.type,
        depuis: (e.initiator.url ?? pile?.url ?? '').split(/[?#]/)[0].slice(0, 120),
        fonction: pile?.functionName ?? '',
      });
    });
  }
  const erreurs = [];
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text().slice(0, 140)));
  await page.setContent(HOTE);
  const images = [];
  for (let i = 0; i < docs.length; i++) {
    const avant = await page.evaluate(() => window.__ready);
    await page.evaluate((d) => (document.getElementById('f').srcdoc = d), docs[i]);
    await page.waitForFunction((n) => window.__ready > n, avant, { timeout: 8000 }).catch(() => undefined);
    await page.evaluate(() =>
      document
        .getElementById('f')
        .contentWindow.postMessage(
          { fd: 1, t: 'init', mode: 'player', ops: [], autoLinks: [], unlinked: 'toast' },
          '*',
        ),
    );
    await pause(1500);
    const png = await page.screenshot();
    images.push(png.toString('base64'));
    if (shots) fs.writeFileSync(`${shots}-relecture${suffixe}-${i + 1}.png`, png);
  }
  if (process.env.SORTIES && detail.length) {
    const deja = fs.existsSync(process.env.SORTIES)
      ? JSON.parse(fs.readFileSync(process.env.SORTIES, 'utf8'))
      : [];
    fs.writeFileSync(process.env.SORTIES, JSON.stringify([...deja, ...detail], null, 1));
  }
  await ctx.close();
  const sorties = detail.filter((d) => !d.bloquee).map((d) => d.adresse.slice(0, 100));
  return {
    images,
    sorties: [...new Set(sorties)].slice(0, 6),
    nSorties: sorties.length,
    bloquees: detail.length - sorties.length,
    erreurs: erreurs.slice(0, 4),
  };
}

/** Part des pixels proches entre deux images de même taille (0 à 100). */
async function similitude(page, a, c) {
  return page.evaluate(
    async ([x, y]) => {
      const img = async (s) => {
        const i = new Image();
        i.src = `data:image/png;base64,${s}`;
        await i.decode();
        const k = document.createElement('canvas');
        k.width = 320;
        k.height = 200;
        const g = k.getContext('2d');
        g.drawImage(i, 0, 0, 320, 200);
        return g.getImageData(0, 0, 320, 200).data;
      };
      const [p, q] = [await img(x), await img(y)];
      let same = 0;
      for (let i = 0; i < p.length; i += 4)
        if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) < 48)
          same++;
      return Math.round((same / (p.length / 4)) * 1000) / 10;
    },
    [a, c],
  );
}

// ───────────────────────── 7. Programme principal ─────────────────────────

const MODES = {
  page: (s, sh) => captures(s, 'page', sh),
  element: (s, sh) => captures(s, 'element', sh),
  zone: (s, sh) => captures(s, 'zone', sh),
  guidee: (s, sh) => captures(s, 'guidee', sh),
  ajout: (s, sh) => captures(s, 'ajout', sh),
  html: (s, sh) => html(s, 'guided', sh),
  sandbox: (s, sh) => html(s, 'sandbox', sh),
  video: (s, sh) => video(s, false, sh),
  'video-micro': (s, sh) => video(s, true, sh),
};

async function principal() {
  require('node:module').register(
    `data:text/javascript,${encodeURIComponent(
      "export async function resolve(s, c, n) { try { return await n(s, c); } catch (e) { if (s.startsWith('.') && !/\\.\\w+$/.test(s)) return n(s + '.ts', c); throw e; } }",
    )}`,
  );
  const { buildSrcdoc } = await import('../../../../packages/player-core/src/htmlFrame.ts');
  const { mergeResponses } = await import('../../../../packages/player-core/src/liveFrame.ts');
  // Comme le lecteur et le contrôle de l'éditeur : la page vivante est rejouée dans sa coque (buildLiveHost), qui
  // porte la règle bloquant ce que le code du site demande à son site en tournant. buildLiveSrcdoc seul ne l'a pas
  const { buildLiveHost } = await import('../../../../packages/player-core/src/liveShell.ts');
  await fetch(`${MOCK}/__html-capture`, {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  const sites = SITES.filter((s) => !process.env.SITES || process.env.SITES.split(',').includes(s.id));
  const modes = Object.keys(MODES).filter(
    (m) => !process.env.MODES || process.env.MODES.split(',').includes(m),
  );
  const b = await chromium.launch();
  const outil = await (await b.newContext()).newPage();
  const rapport = [];
  for (const site of sites)
    for (const mode of modes) {
      const shots = SHOTS ? path.join(SHOTS, `${site.id}-${mode}`) : null;
      let r;
      try {
        r = await MODES[mode](site, shots);
      } catch (e) {
        r = { erreur: `ouverture : ${String(e.message).split('\n')[0].slice(0, 200)}` };
      }
      if (r.copies) {
        // Copies fixes, puis enregistrements vivants (Sandbox), rejoués comme dans le lecteur
        try {
          const fixes = await relire(b, await Promise.all(r.copies.map((h) => buildSrcdoc(h))), shots, '');
          r.relecture = { sorties: fixes.nSorties, exemples: fixes.sorties, erreurs: fixes.erreurs };
          if (fixes.images[0]) r.relecture.fidelite = await similitude(outil, r.vivant, fixes.images[0]);
          if (r.vivantes.length) {
            const vivantes = r.vivantes.map((l) => ({
              url: l.url,
              html: l.html,
              scripts: l.scripts,
              modules: l.modules,
              ...(l.chunks ? { chunks: l.chunks } : {}),
              ...(l.frames ? { frames: l.frames } : {}),
              responses: l.responses,
            }));
            const pages = vivantes.map((p) => ({ ...p, responses: mergeResponses(p, vivantes) }));
            // Ce que l'enregistrement embarque (noms de fichiers seuls) : pour savoir, quand la relecture demande
            // encore un script au site, s'il manquait à la capture
            r.embarque = vivantes.map((p) => ({
              scripts: p.scripts.length,
              modules: (p.modules ?? []).map((m) => String(m.url).split('/').pop().slice(0, 40)),
              chunks: (p.chunks ?? []).map((c) => String(c.url).split('/').pop().slice(0, 40)),
            }));
            const v = await relire(
              b,
              await Promise.all(pages.map((p) => buildLiveHost(p))),
              shots,
              '-vivant',
            );
            r.relectureVivante = {
              sorties: v.nSorties,
              bloquees: v.bloquees,
              exemples: v.sorties,
              erreurs: v.erreurs,
            };
            if (v.images[0]) r.relectureVivante.fidelite = await similitude(outil, r.vivant, v.images[0]);
          }
        } catch (e) {
          r.relecture = { erreur: String(e.message).split('\n')[0].slice(0, 200) };
        }
        if (process.env.APP !== '0' && r.ecrit)
          r.app = await ouvrirDansApp(b, { ...r.ecrit, pages: r.copies }, shots).catch((e) => ({
            erreur: String(e.message).split('\n')[0].slice(0, 200),
          }));
        delete r.ecrit;
        r.copies = r.copies.map((h) => h.length);
        r.vivantes = r.vivantes.length;
      }
      if (shots && r.vivant) fs.writeFileSync(`${shots}-site.png`, Buffer.from(r.vivant, 'base64'));
      delete r.vivant;
      rapport.push({ site: site.id, famille: site.famille, mode, ...r });
      console.log(`# ${site.id} · ${mode} : ${JSON.stringify(r)}`);
    }
  await b.close();
  if (RAPPORT) fs.writeFileSync(RAPPORT, JSON.stringify(rapport, null, 2));
  // Un navigateur resté ouvert après une ouverture ratée ne doit pas retenir le programme
  process.exit(0);
}

if (require.main === module)
  principal().catch((e) => {
    console.error(e);
    process.exit(1);
  });

module.exports = { SITES, MODES };

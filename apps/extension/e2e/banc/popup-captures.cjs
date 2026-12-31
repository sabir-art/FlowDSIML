/**
 * Banc de rangement : le popup dans 32 états, en clair et en sombre. Pour chaque état, une image et la
 * structure de la page (HTML et élément qui a le focus). Sert à prouver qu'un rangement du code ne change rien :
 * lancer avant, lancer après, comparer avec popup-compare.cjs. Hors CI (durée, bruit de rendu des images).
 * Usage : node e2e/banc/popup-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé ; le dossier reste
 * hors du dépôt). Passe « zoom de Chrome » : LARGEUR=360 HAUTEUR=400 ECHELLE=1.5 PLEINE=0 MESURES=1 (150 %),
 * HAUTEUR=480 ECHELLE=1.25 (125 %) ; MESURES=1 écrit mesures.json (ce qui dépasse, est coupé ou sort de la fenêtre).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Passe « zoom de Chrome » : à 125 % ou 150 %, la fenêtre du popup (800 × 600 au plus) ne laisse que 640 × 480 ou
// 533 × 400 px à la page. LARGEUR, HAUTEUR : fenêtre en px de page ; ECHELLE : densité des images ; THEMES.
const LARGEUR = Number(process.env.LARGEUR || 400);
const HAUTEUR = Number(process.env.HAUTEUR || 640);
const ECHELLE = Number(process.env.ECHELLE || 1);
const THEMES = (process.env.THEMES || 'light,dark').split(',');
/** Mesures de chaque état (MESURES=1) : ce qui dépasse, ce qui est coupé, ce qui sort de la fenêtre. */
const mesures = [];
const mesurer = () => {
  const vw = innerWidth;
  const vh = innerHeight;
  const visible = (e) => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const nom = (e) =>
    `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.classList[0] ? `.${e.classList[0]}` : ''} « ${(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)} »`;
  const doc = document.scrollingElement;
  const tous = [...document.querySelectorAll('body *')].filter(visible);
  return {
    // En-tête et pied affichés : entièrement dans la fenêtre ?
    entete: [...document.querySelectorAll('.pph')].filter(visible).every((e) => {
      const r = e.getBoundingClientRect();
      return r.top >= -1 && r.bottom <= vh + 1;
    }),
    pied: [...document.querySelectorAll('.ppf')].filter(visible).every((e) => {
      const r = e.getBoundingClientRect();
      return r.top >= -1 && r.bottom <= vh + 1;
    }),
    // Revue du 31/12 (X1-01) : la ligne de destination (« Dans … · Changer ») est entièrement visible sans défiler,
    // au-dessus du pied (null : elle n'est pas affichée dans cet état)
    destination: (() => {
      const d = document.getElementById('dest-row');
      if (!d || !visible(d)) return null;
      const r = d.getBoundingClientRect();
      const pied = Math.min(
        vh,
        ...[...document.querySelectorAll('.ppf')].filter(visible).map((e) => e.getBoundingClientRect().top),
      );
      const entete = Math.max(
        0,
        ...[...document.querySelectorAll('.pph')]
          .filter(visible)
          .map((e) => e.getBoundingClientRect().bottom),
      );
      return r.top >= entete - 1 && r.bottom <= pied + 1;
    })(),
    // Menu ⋯ ouvert : son dernier élément est entièrement dans la fenêtre (null : menu fermé)
    menuDansFenetre: (() => {
      const menu = document.getElementById('more-menu');
      if (!menu || !visible(menu)) return null;
      const dernier = [...menu.querySelectorAll('[role=menuitem]')].filter(visible).pop();
      const r = (dernier || menu).getBoundingClientRect();
      return r.top >= 0 && r.bottom <= vh && menu.getBoundingClientRect().bottom <= vh;
    })(),
    pageDefileX: doc.scrollWidth > doc.clientWidth,
    pageDefileY: doc.scrollHeight > doc.clientHeight ? doc.scrollHeight - doc.clientHeight : 0,
    // Zones qui défilent à l'intérieur de la page (une seconde barre de défilement dans le popup)
    zonesDefilantes: tous
      .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1)
      .map(nom),
    // Texte coupé par « … » ou par sa boîte
    coupes: tous
      .filter(
        (e) =>
          e.children.length === 0 &&
          e.scrollWidth > e.clientWidth + 1 &&
          /hidden|clip/.test(getComputedStyle(e).overflowX) &&
          (e.textContent || '').trim().length > 0,
      )
      .map(nom)
      .slice(0, 8),
    // Boutons, liens et champs qui sortent de la fenêtre sur le côté, ou hors de vue sans défilement
    horsCote: tous
      .filter((e) => e.matches('button, a[href], input, select, [role=switch], [role=menuitem]'))
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.right > vw + 1 || r.left < -1;
      })
      .map(nom)
      .slice(0, 8),
    sousLaFenetre: tous
      .filter((e) => e.matches('button.btn--primary, button[type=submit], #mv-start, .btn.primary'))
      .filter((e) => e.getBoundingClientRect().bottom > vh + 1)
      .map(nom)
      .slice(0, 4),
    // Cibles de moins de 24 px (repère d'accessibilité)
    petites: tous
      .filter((e) => e.matches('button, a[href], [role=switch]'))
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width < 24 || r.height < 24;
      })
      // Un lien au milieu d'une phrase n'est pas une cible isolée (exception de la règle)
      .filter((e) => {
        const p = e.parentElement;
        const autour = [...(p?.childNodes ?? [])].some(
          (n) => n !== e && n.nodeType === 3 && (n.textContent || '').trim().length > 0,
        );
        return !(e.matches('a') && autour);
      })
      .map((e) => `${nom(e)} (${Math.round(e.getBoundingClientRect().height * 10) / 10} px)`)
      .slice(0, 6),
  };
};
// Compte rendu par le faux serveur (partagé avec les autres essais : remis au compte de départ à la fin)
const COMPTE_A = { id: '00000000-0000-0000-0000-0000000000aa', email: 'a@b.c' };
const compte = (u) => fetch('http://localhost:54400/__user', { method: 'POST', body: JSON.stringify(u) });
// Espaces rendus par le faux serveur (remis à ceux de départ à la fin)
const espaces = (l) => fetch('http://localhost:54400/__members', { method: 'POST', body: JSON.stringify(l) });
const DOUZE = [
  'Acme',
  'Agence Lumière et Compagnie, communication digitale',
  'Formation interne',
  'Support client niveau 2 (Europe, Moyen-Orient et Afrique)',
  ...Array.from({ length: 8 }, (_, i) => `Espace ${i + 5}`),
].map((name, i) => ({
  id: i ? `${String(i + 1).padStart(8, '0')}-1111-1111-1111-111111111111` : WS,
  name,
  role: i === 2 ? 'viewer' : 'owner',
  count: [1, 3, 12, 140][i % 4],
}));
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head><body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1><button id="a" style="font-size:18px;padding:10px">Trier</button></body></html>',
  );
});
(async () => {
  // Port libre choisi au lancement : un port fixe peut être déjà pris sur la machine de la CI
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  for (const theme of THEMES) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-shots-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      viewport: { width: LARGEUR, height: HAUTEUR },
      deviceScaleFactor: ECHELLE,
      colorScheme: theme,
      args: [
        `--disable-extensions-except=${ext}`,
        `--load-extension=${ext}`,
        '--disable-gpu',
        '--disable-lcd-text',
        '--force-color-profile=srgb',
        '--font-render-hinting=none',
        '--disable-skia-runtime-opts',
      ],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto(`${SITE}/catalogue`);
    const popup = await ctx.newPage();
    let n = 0;
    const shot = async (nom) => {
      await popup.mouse.move(LARGEUR - 1, HAUTEUR - 1);
      await pause(900);
      n += 1;
      if (process.env.MESURES) mesures.push({ theme, etat: nom, ...(await popup.evaluate(mesurer)) });
      await popup.screenshot({
        path: `${OUT}/${theme}-${String(n).padStart(2, '0')}-${nom}.png`,
        // PLEINE=0 : seulement ce que la fenêtre montre (passe « zoom »)
        fullPage: process.env.PLEINE !== '0',
        animations: 'disabled',
        caret: 'hide',
      });
      // Structure de la page et élément qui a le focus : comparés à l'identique
      const dom = await popup.evaluate(
        () =>
          `<!-- focus: ${document.activeElement?.id || document.activeElement?.tagName} -->\n` +
          document.documentElement.outerHTML,
      );
      fs.writeFileSync(`${OUT}/${theme}-${String(n).padStart(2, '0')}-${nom}.html`, dom);
    };
    const ouvrir = async (q = '', actif = true) => {
      // « actif » : l'onglet du site est l'onglet actif vu par le popup (sinon c'est le popup lui-même)
      if (actif) await page.bringToFront();
      await popup.goto(`chrome-extension://${extId}/popup.html${q}`);
      await popup.evaluate((t) => chrome.storage.local.set({ 'fd.appearance': t }), theme);
      await popup.reload();
      await pause(900);
    };
    // Connexion
    await ouvrir('?connect=0');
    await shot('connexion');
    await ouvrir('');
    await shot('connexion-avec-tutoclick');
    // 0.4.25 (P2-3) : formulaire déplié par « Utiliser une autre adresse e‑mail », erreur sous le champ
    await popup.click('#login-other');
    await shot('connexion-depliee');
    await popup.click('button[form=login]');
    await shot('connexion-champ-vide');
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    // Popup rouvert : un seul chargement des espaces (juste après la connexion, deux se chevauchent)
    await ouvrir('');
    await shot('accueil');
    // Page impossible à capturer : le popup est lui-même l'onglet actif
    await popup.bringToFront();
    await popup.reload();
    await pause(1200);
    await shot('accueil-page-impossible');
    // Vidéo interrompue dont rien n'a pu être retrouvé : le popup le dit une fois (bandeau d'avertissement)
    await popup.evaluate(() => chrome.storage.local.set({ 'fd.videoLost': true }));
    await ouvrir('');
    await shot('accueil-video-perdue');
    await ouvrir('');
    await popup.click('#more');
    await shot('menu');
    await popup.keyboard.press('Escape');
    for (const m of ['clicks', 'html', 'video', 'sandbox']) {
      await popup.click(`#modes [data-mode="${m}"]`);
      await shot(`mode-${m}`);
      if (m === 'html') {
        await popup.click('#mv-start');
        await shot('mode-html-avertissement');
      }
      await popup.click('#mv-back');
    }
    // 0.4.25 (P1-1) : Chrome bloque le micro, la vue Vidéo le dit au-dessus du bouton
    {
      const cdp = await ctx.newCDPSession(popup);
      const micro = (setting) =>
        cdp.send('Browser.setPermission', {
          permission: { name: 'microphone' },
          setting,
          origin: `chrome-extension://${extId}`,
        });
      await micro('denied');
      await popup.click('#modes [data-mode="video"]');
      await popup.locator('#mv-mic-allow').waitFor();
      await shot('mode-video-micro-bloque');
      await popup.click('#mv-back');
      await micro('prompt');
      await cdp.detach();
    }
    // 0.4.25 (P3-7) : accueil après un envoi, « Démo envoyée : … · Ouvrir dans TutoClick »
    await popup.evaluate(
      (userId) =>
        chrome.storage.local.set({
          'fd.lastSent': {
            demoId: '22222222-2222-2222-2222-222222222222',
            title: 'Tableau de bord des ventes, quatrième trimestre',
            userId,
          },
        }),
      COMPTE_A.id,
    );
    await ouvrir('');
    await shot('accueil-demo-envoyee');
    await popup.click('#sent-close');
    await popup.click('#dest-change');
    await shot('destination-nouvelle');
    await popup.click('#dest-kind [data-value="append"]');
    await shot('destination-ajout');
    await popup.fill('#demo-q', 'fact');
    await shot('destination-recherche');
    await popup.click('#dest-kind [data-value="new"]');
    await popup.click('#dest-back');
    await popup.click('#settings-btn');
    await shot('reglages');
    await popup.click('#settings-back');
    // Capture en cours
    const tabId = await popup.evaluate(
      async (u) => (await chrome.tabs.query({ url: `${u}/*` })).pop().id,
      SITE,
    );
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Catalogue',
          tabId: a.tabId,
        }),
      { WS, tabId },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
    await pause(800);
    await page.locator('#a').click({ delay: 120 });
    await pause(2500);
    await popup.reload();
    await popup.waitForSelector('#recording:not([hidden])');
    await shot('capture-en-cours');
    await popup.click('#pause');
    await pause(500);
    await shot('capture-en-pause');
    await popup.click('#pause');
    await popup.click('#cancel');
    await shot('capture-annuler');
    await popup.click('#cancel-no');
    await popup.click('#more');
    await popup.click('#logout');
    await shot('capture-deconnexion');
    await popup.click('#logout-no');
    // Capture gardée, pas envoyée : date fixée pour une image stable
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    // 0.4.33 : avec une seule capture il n'y a plus de miniature ; l'écran est prêt quand la capture est affichée
    await review.waitForSelector('#stage img');
    await review.close();
    await popup.evaluate(async () => {
      const d = (await chrome.storage.local.get('fd.draft'))['fd.draft'];
      if (d)
        await chrome.storage.local.set({ 'fd.draft': { ...d, at: new Date(2026, 11, 24, 9, 5).getTime() } });
    });
    await ouvrir('');
    await popup.waitForSelector('#unsent:not([hidden])');
    await shot('capture-non-envoyee');
    // La même capture vue par un autre compte : ni titre, ni nombre d'étapes, « Supprimer » seul (sécurité S1)
    await popup.click('#more');
    await popup.click('#logout');
    await popup.waitForSelector('#login:not([hidden])');
    await compte({ id: '99999999-9999-4999-8999-999999999999', email: 'b@acme.example' });
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'b@acme.example');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await ouvrir('');
    await popup.waitForSelector('#unsent:not([hidden])');
    await shot('capture-autre-compte');
    await popup.click('#unsent-delete');
    await shot('capture-autre-compte-supprimer');
    await popup.click('#unsent-keep');
    await popup.click('#more');
    await popup.click('#logout');
    await popup.waitForSelector('#login:not([hidden])');
    await compte(COMPTE_A);
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await ouvrir('');
    await popup.waitForSelector('#unsent:not([hidden])');
    await popup.click('#unsent-delete');
    await shot('capture-non-envoyee-supprimer');
    await popup.click('#unsent-yes');
    await pause(2500);
    await shot('accueil-apres-suppression');
    await popup.click('#more');
    await popup.click('#logout');
    await popup.waitForSelector('#login:not([hidden])');
    await shot('apres-deconnexion');
    // Douze espaces, dont des noms longs (A2, A3) : ligne « Espace : … » de l'accueil, menu dont la liste défile
    await espaces(DOUZE);
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await pause(1500);
    await shot('accueil-12-espaces');
    await popup.click('#ws-line');
    await pause(400);
    await shot('menu-12-espaces');
    await popup.locator('#ws-items [data-ws]').nth(3).click();
    await pause(1200);
    await shot('accueil-espace-nom-long');
    await espaces(null);
    await ctx.close();
  }
  site.close();
  if (process.env.MESURES) fs.writeFileSync(`${OUT}/mesures.json`, JSON.stringify(mesures, null, 1));
  console.log('captures :', fs.readdirSync(OUT).length);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() =>
    compte(COMPTE_A)
      .then(() => espaces(null))
      .catch(() => undefined)
      .then(() => process.exit(process.exitCode ?? 0)),
  );

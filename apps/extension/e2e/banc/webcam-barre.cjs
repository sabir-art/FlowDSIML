/**
 * VIDEO-ZOOM-01 §1b : bouton et menu Webcam de la barre de capture vidéo, sur le banc (faux flux d'onglet, fausse
 * caméra de Chromium), d'après la maquette docs/ux/maquettes/refonte/video-zoom-01/webcam-barre.html.
 *  1. vignette de 32 px (image réelle de la webcam) avec chevron, après « Son de l'onglet », avant le filet ;
 *  2. menu de 264 px au-dessus de la barre, centré sur le bouton ; Position (2 × 2) et Taille, groupes radio au
 *     clavier ; effet immédiat et gardé ; Échap et clic à l'extérieur ferment, le focus revient au bouton ;
 *  3. webcam absente : vignette grise, « Webcam indisponible », le menu dit pourquoi.
 * Prérequis : node e2e/mock-supabase.cjs, node e2e/banc/serveur.cjs, build WXT_E2E=1.
 * Usage : node e2e/banc/webcam-barre.cjs [SHOTS_DIR=…]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const BANC = 'http://localhost:54410';
const WS = '11111111-1111-1111-1111-111111111111';
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const SHOTS = process.env.SHOTS_DIR;

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const until = async (fn, ms = 15000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
};

/** Contexte avec l'extension ; fausse caméra ou aucune caméra. */
async function open(theme, fakeCamera) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-banc-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      ...(fakeCamera ? ['--use-fake-device-for-media-stream'] : []),
    ],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const origin = `chrome-extension://${extId}`;
  const page = await ctx.newPage();
  await page.goto(`${BANC}/app`);
  await page.getByRole('heading', { name: 'Accueil' }).waitFor();
  const popup = await ctx.newPage();
  await popup.goto(`${origin}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.evaluate((t) => chrome.storage.local.set({ 'fd.appearance': t, 'fd.webcamLook': null }), theme);
  const cdp = await ctx.newCDPSession(popup);
  await cdp.send('Browser.setPermission', {
    permission: { name: 'camera' },
    setting: 'granted',
    origin,
  });
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: u + '/*' }))[0].id, BANC);
  await popup.evaluate(
    (a) =>
      chrome.runtime
        .sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Banc, webcam',
          tabId: a.tabId,
          mode: 'video',
          streamId: 'fd-e2e-faux-flux',
          mic: false,
          tabAudio: true,
          webcam: true,
        })
        .catch(() => null),
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  ok(
    await until(async () => (await status())?.recording === true && !(await status())?.countdown, 20000),
    `${theme} : l’enregistrement démarre avec la webcam`,
  );
  return { ctx, page, popup, status };
}

/** Bouton Webcam, sa place dans la barre et son menu, dans la page. */
const read = (page) =>
  page.evaluate(() => {
    const host = [...document.querySelectorAll('[data-fd-ui]')].find((e) =>
      e.shadowRoot?.querySelector('.bar'),
    );
    const r = host.shadowRoot;
    const b = r.querySelector('.cam');
    const box = (e) => {
      const x = e.getBoundingClientRect();
      return { l: x.left, t: x.top, w: x.width, h: x.height, r: x.right, b: x.bottom };
    };
    const vig = b.querySelector('.vig');
    const menu = r.querySelector('.menu');
    const checked = (sel) =>
      menu
        ? [...menu.querySelectorAll(`${sel} [role=radio]`)].findIndex(
            (x) => x.getAttribute('aria-checked') === 'true',
          )
        : -1;
    return {
      shown: !b.hidden && b.getClientRects().length > 0,
      prev: b.previousElementSibling?.className,
      // À l'écran : après « Son de l'onglet », avant le groupe des actions (E8 : plus de filet)
      tabR: r.querySelector('.tab-audio').getBoundingClientRect().right,
      sepL: r.querySelector('.pause').getBoundingClientRect().left,
      btn: box(b),
      bar: box(r.querySelector('.bar')),
      vig: box(vig),
      img: !!vig.querySelector('img') && vig.classList.contains('has-img'),
      off: vig.classList.contains('off'),
      chevron: b.querySelector(':scope > svg')?.getAttribute('width'),
      label: b.getAttribute('aria-label'),
      expanded: b.getAttribute('aria-expanded'),
      menu: menu ? box(menu) : null,
      head: menu?.querySelector('.mh small')?.textContent ?? null,
      why: menu?.querySelector('.why')?.textContent ?? null,
      pos: checked('.corners'),
      size: checked('.seg'),
      corners: menu
        ? [...menu.querySelectorAll('.corners [role=radio]')].map((x) => x.getAttribute('aria-label'))
        : [],
      alert: !r.querySelector('.alert').hidden,
      focus: r.activeElement
        ? (r.activeElement.getAttribute('aria-label') ?? r.activeElement.textContent)
        : null,
      vw: innerWidth,
    };
  });

(async () => {
  for (const theme of ['light', 'dark']) {
    const { ctx, page, popup } = await open(theme, true);
    await until(async () => (await read(page)).img, 8000);
    let m = await read(page);
    ok(
      m.shown && m.prev === 'tab-audio' && m.btn.l >= m.tabR && m.btn.r <= m.sepL && m.btn.h === 36,
      `${theme} : bouton Webcam après « Son de l’onglet », avant les actions, 36 px (${m.prev}, ${Math.round(m.tabR)} ≤ ${Math.round(m.btn.l)}, ${Math.round(m.btn.r)} ≤ ${Math.round(m.sepL)})`,
    );
    ok(
      m.vig.w === 32 && m.vig.h === 32 && m.img && m.chevron === '14',
      `${theme} : vignette de 32 px avec l’image de la webcam, chevron de 14 px`,
    );
    ok(m.label === 'Webcam\u00a0: en bas à droite, moyenne', `${theme} : nom du bouton (« ${m.label} »)`);
    if (SHOTS) await page.locator('.bar').screenshot({ path: `${SHOTS}/barre-webcam-${theme}.png` });

    // Menu ouvert : au-dessus de la barre, centré sur le bouton, 264 px
    await page.locator('.cam').click();
    await until(async () => !!(await read(page)).menu, 3000);
    m = await read(page);
    const center = Math.abs(m.menu.l + m.menu.w / 2 - (m.btn.l + m.btn.w / 2));
    ok(
      m.menu.w === 264 && m.menu.b <= m.bar.t && (center <= 1 || m.menu.r <= m.vw - 8),
      `${theme} : menu de ${m.menu.w} px au-dessus de la barre, centré sur le bouton (écart ${center.toFixed(1)} px)`,
    );
    ok(
      m.expanded === 'true' && m.head === 'Visible dans la vidéo' && m.pos === 3 && m.size === 1,
      `${theme} : menu ouvert, en bas à droite et Moyenne choisis par défaut`,
    );
    ok(
      m.corners.join('|') === 'En haut à gauche|En haut à droite|En bas à gauche|En bas à droite' &&
        m.focus === 'En bas à droite',
      `${theme} : Position en grille de 2 × 2, focus sur le coin choisi`,
    );
    if (SHOTS)
      await page.screenshot({
        path: `${SHOTS}/barre-webcam-menu-${theme}.png`,
        clip: { x: 0, y: 400, width: 1280, height: 400 },
      });

    // Clavier : flèche vers le haut (en haut à droite), Tab vers Taille, flèche à droite (Grande) ; effet immédiat
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowRight');
    m = await read(page);
    const saved = await popup.evaluate(
      async () => (await chrome.storage.local.get('fd.webcamLook'))['fd.webcamLook'],
    );
    ok(
      m.pos === 1 && m.size === 2 && m.focus === 'Grande' && saved?.pos === 'tr' && saved?.size === 'l',
      `${theme} : flèches et Tab, choix pris en compte tout de suite et gardé (${JSON.stringify(saved)})`,
    );
    ok(
      m.label === 'Webcam\u00a0: en haut à droite, grande',
      `${theme} : nom du bouton à jour (« ${m.label} »)`,
    );
    // Échap ferme, le focus revient au bouton ; clic à l'extérieur ferme aussi
    await page.keyboard.press('Escape');
    m = await read(page);
    ok(
      !m.menu && m.expanded === 'false' && m.focus === m.label,
      `${theme} : Échap ferme le menu, focus sur le bouton`,
    );
    await page.locator('.cam').click();
    await until(async () => !!(await read(page)).menu, 3000);
    await page.mouse.click(200, 200);
    m = await read(page);
    ok(!m.menu, `${theme} : clic à l’extérieur, menu fermé`);
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }).catch(() => undefined));
    await ctx.close();
  }

  // Webcam absente : pas de caméra du tout
  {
    const { ctx, page, popup } = await open('light', false);
    await until(async () => (await read(page)).shown && (await read(page)).off, 8000);
    let m = await read(page);
    ok(
      m.shown && m.off && m.label === 'Webcam indisponible' && m.alert,
      `webcam absente : vignette grise, « Webcam indisponible » (« ${m.label} »), message rouge visible`,
    );
    await page.locator('.cam').click();
    await until(async () => !!(await read(page)).menu, 3000);
    m = await read(page);
    ok(
      m.head === 'Webcam indisponible' && /Webcam bloquée par Chrome/.test(m.why ?? '') && m.pos === -1,
      `webcam absente : le menu dit pourquoi, sans réglages (« ${m.why} »)`,
    );
    // Recette UX : un seul message à la fois ; le message rouge revient à la fermeture du menu
    ok(!m.alert, 'webcam absente : menu ouvert, message rouge caché');
    if (SHOTS)
      await page.screenshot({
        path: `${SHOTS}/barre-webcam-indisponible.png`,
        clip: { x: 0, y: 400, width: 1280, height: 400 },
      });
    await page.keyboard.press('Escape');
    m = await read(page);
    ok(!m.menu && m.alert, 'webcam absente : menu fermé, le message rouge revient');
    if (SHOTS)
      await page.screenshot({
        path: `${SHOTS}/barre-webcam-indisponible-message.png`,
        clip: { x: 0, y: 400, width: 1280, height: 400 },
      });
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }).catch(() => undefined));
    await ctx.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

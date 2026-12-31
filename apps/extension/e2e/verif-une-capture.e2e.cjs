/**
 * 0.4.33 (spec ext-verification-une-capture) : écran de vérification des captures avec une seule capture.
 *  1. Une capture : pas de colonne de miniatures, l'aperçu prend la place, une ligne au-dessus donne le nom de la
 *     capture et son compteur ; le cadre reste posé sur sa donnée et une zone tracée reste à l'endroit tracé ;
 *     la tabulation ne s'arrête sur aucune miniature.
 *  2. Rappel de relire l'image dans le bandeau ; la consigne sur le décochage est sous la liste des détections.
 *  3. Trois captures : la colonne des miniatures est là, pas de ligne de titre (écran inchangé).
 * Le test sert lui-même son site. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
// L'image attend que l'affichage soit posé : prise juste après un changement de taille de la fenêtre, elle montrait
// l'en-tête une seconde fois à la place de la barre du bas (défaut de prise de vue, pas de l'écran)
const SHOT = async (p, nom) => {
  if (!process.env.SHOTS_DIR) return;
  await p.waitForTimeout(600);
  await p.screenshot({
    path: `${process.env.SHOTS_DIR}/${nom}-${process.env.THEME === 'dark' ? 'sombre' : 'clair'}.png`,
  });
};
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

const ext = path.resolve(__dirname, '../.output/chrome-mv3');

/** Une capture de `clics` étapes, jusqu'à l'écran de vérification ; rend ce qu'il montre. */
async function verifier(clics) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    // Images pour la revue d'interface : SHOTS_DIR pour le dossier, THEME=dark pour le sombre
    colorScheme: process.env.THEME === 'dark' ? 'dark' : 'light',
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
  for (const id of clics) {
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
  await review.waitForSelector('#stage .rv-zone');
  const lire = () =>
    review.evaluate(() => {
      const vu = (el) => !!el && !el.hidden && el.getClientRects().length > 0;
      const boite = (el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      };
      const texte = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
      const stage = document.getElementById('stage');
      const img = stage.querySelector('img');
      return {
        rail: vu(document.getElementById('rail-wrap')),
        vignettes: [...document.querySelectorAll('#rail .rv-thumb')].filter(vu).length,
        titre: vu(document.getElementById('stage-title'))
          ? texte(document.getElementById('stage-title'))
          : '',
        // Revue du 31/12 (X2-03) : pas de double espace, et le même écart de chaque côté du point médian
        titreBrut: document.getElementById('stage-title').textContent,
        ecarts: (() => {
          const b = (q) => document.querySelector(`#stage-title ${q}`)?.getBoundingClientRect();
          const [n, s, c] = [
            b('.rv-stage-title__name'),
            b('.rv-stage-title__sep'),
            b('.rv-stage-title__count'),
          ];
          return n && s && c ? [s.left - n.right, c.left - s.right] : null;
        })(),
        titreStyle:
          getComputedStyle(document.getElementById('stage-title')).fontSize +
          ' ' +
          getComputedStyle(document.getElementById('stage-title')).fontWeight,
        pastille: document.querySelector('#stage-title .rv-pill')?.getAttribute('aria-label') ?? '',
        stage: boite(stage),
        panneau: boite(document.querySelector('.rv-panel')),
        proportions: Math.abs(stage.clientWidth / stage.clientHeight - img.naturalWidth / img.naturalHeight),
        zones: [...stage.querySelectorAll('.rv-zone')].map(boite),
        bandeau: texte(document.getElementById('summary')),
        consigne: vu(document.getElementById('uncheck-hint'))
          ? texte(document.getElementById('uncheck-hint'))
          : '',
        consigneAvantBouton: !!(
          document
            .getElementById('uncheck-hint')
            .compareDocumentPosition(document.getElementById('blur-all')) & Node.DOCUMENT_POSITION_FOLLOWING
        ),
      };
    });
  const avant = await lire();
  await SHOT(review, `verif-captures-${clics.length === 1 ? 'une-capture' : `${clics.length}-captures`}`);
  // Rien ne déborde, à 1440 puis à 1280 px de large : ni la page, ni l'aperçu hors de sa colonne
  const deborde = [];
  for (const largeur of [1440, 1280]) {
    await review.setViewportSize({ width: largeur, height: 900 });
    await review.waitForTimeout(150);
    const d = await review.evaluate(() => {
      const stage = document.getElementById('stage').getBoundingClientRect();
      const panneau = document.querySelector('.rv-panel').getBoundingClientRect();
      const boite = document.querySelector('.rv-capture').getBoundingClientRect();
      return {
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        aperçu: Math.max(0, stage.right - boite.right, boite.left - stage.left),
        chevauche: stage.right > panneau.left + 1 && stage.bottom > panneau.top && panneau.bottom > stage.top,
      };
    });
    if (d.page > 0 || d.aperçu > 0.5 || d.chevauche) deborde.push({ largeur, ...d });
  }
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForTimeout(150);
  // Zone tracée en glissant sur l'aperçu, loin de la donnée
  const s = avant.stage;
  const trace = { x: s.x + s.w * 0.6, y: s.y + s.h * 0.6, w: s.w * 0.2, h: s.h * 0.15 };
  await review.mouse.move(trace.x, trace.y);
  await review.mouse.down();
  await review.mouse.move(trace.x + trace.w / 2, trace.y + trace.h / 2, { steps: 4 });
  await review.mouse.move(trace.x + trace.w, trace.y + trace.h, { steps: 4 });
  await review.mouse.up();
  await review.waitForTimeout(300);
  const apres = await lire();
  // Tabulation du haut de la page jusqu'au bouton d'envoi : où s'arrête-t-elle ?
  await review.evaluate(() => document.activeElement?.blur?.());
  const arrets = [];
  for (let i = 0; i < 40; i++) {
    await review.keyboard.press('Tab');
    const ou = await review.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body) return 'page';
      if (a.id === 'send') return 'envoi';
      if (a.closest('#rail-wrap')) return 'miniatures';
      if (a.closest('#stage')) return 'aperçu';
      if (a.closest('.rv-panel')) return 'liste';
      return 'autre';
    });
    if (arrets.at(-1) !== ou) arrets.push(ou);
    if (ou === 'envoi') break;
  }
  await ctx.close();
  return { avant, apres, trace, arrets, deborde };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  const proche = (a, b, t = 3) => Math.abs(a - b) <= t;

  // ===== Une seule capture =====
  const u = await verifier(['#a']);
  ok(
    !u.avant.rail && u.avant.vignettes === 0,
    `une capture : aucune colonne de miniatures (${u.avant.vignettes} vignette visible)`,
  );
  ok(
    u.avant.titre === 'Catalogue · 1 détection1' &&
      u.avant.pastille === '1 zone masquée' &&
      u.avant.titreStyle === '14px 600',
    `une capture : la ligne au-dessus de l’aperçu donne le nom et le compteur, avec la pastille (« ${u.avant.titre} », ${u.avant.pastille}, ${u.avant.titreStyle})`,
  );
  ok(
    /^1 détection · 1 sera masquée Regardez aussi l’image : chaque cadre doit couvrir sa donnée\. Glissez sur la capture pour masquer ce qui reste visible\.$/.test(
      u.avant.bandeau,
    ),
    `bandeau : le rappel de relire l’image suit le compteur (« ${u.avant.bandeau} »)`,
  );
  ok(
    u.avant.consigne ===
      'Décochez une détection seulement si ce n’est pas une donnée réelle (exemple fictif, libellé).' &&
      u.avant.consigneAvantBouton,
    `la consigne sur le décochage est sous la liste, avant « Tout masquer sur cette capture » (« ${u.avant.consigne} »)`,
  );
  const z = u.apres.zones.at(-1);
  ok(
    u.apres.zones.length === u.avant.zones.length + 1 &&
      proche(z.x, u.trace.x) &&
      proche(z.y, u.trace.y) &&
      proche(z.w, u.trace.w) &&
      proche(z.h, u.trace.h),
    `une zone tracée en glissant reste à l’endroit tracé (${JSON.stringify(z)} pour ${JSON.stringify(u.trace)})`,
  );
  ok(
    !u.arrets.includes('miniatures') &&
      u.arrets.join(' > ').replace(/^(autre > )?/, '') !== '' &&
      u.arrets.indexOf('aperçu') < u.arrets.indexOf('liste') &&
      u.arrets.at(-1) === 'envoi',
    `clavier : l’aperçu, puis la liste, puis l’envoi, sans arrêt sur une colonne absente (${u.arrets.join(' > ')})`,
  );

  ok(
    u.deborde.length === 0,
    `une capture : rien ne déborde à 1440 ni à 1280 px (${JSON.stringify(u.deborde)})`,
  );

  ok(
    !/\s{2}/.test(u.avant.titreBrut) &&
      !!u.avant.ecarts &&
      u.avant.ecarts[0] > 2 &&
      Math.abs(u.avant.ecarts[0] - u.avant.ecarts[1]) <= 1,
    `une capture : une seule espace de chaque côté du point médian (« ${u.avant.titreBrut} », écarts ${JSON.stringify(u.avant.ecarts)})`,
  );

  // ===== Trois captures : écran inchangé =====
  const t = await verifier(['#a', '#b', '#a']);
  ok(
    t.avant.rail && t.avant.vignettes === 3 && t.avant.titre === '',
    `trois captures : la colonne des miniatures est là, pas de ligne de titre (${t.avant.vignettes} vignettes)`,
  );
  ok(
    u.avant.stage.w > t.avant.stage.w + 150 && proche(u.avant.panneau.w, t.avant.panneau.w, 1),
    `une capture : l’aperçu est plus large, la liste garde sa largeur (${Math.round(u.avant.stage.w)} px contre ${Math.round(t.avant.stage.w)} px)`,
  );
  // Le cadre de la donnée est au même endroit de l'image dans les deux vues (en part de l'aperçu)
  const part = (v) => {
    const c = v.zones[0];
    return [(c.x - v.stage.x) / v.stage.w, (c.y - v.stage.y) / v.stage.h, c.w / v.stage.w, c.h / v.stage.h];
  };
  ok(
    t.deborde.length === 0,
    `trois captures : rien ne déborde à 1440 ni à 1280 px (${JSON.stringify(t.deborde)})`,
  );
  const [p1, p3] = [part(u.avant), part(t.avant)];
  ok(
    u.avant.proportions < 0.01 && p1.every((x, i) => Math.abs(x - p3[i]) < 0.004),
    `une capture : l’image garde ses proportions et le cadre reste posé sur sa donnée (${p1.map((x) => x.toFixed(3))} contre ${p3.map((x) => x.toFixed(3))})`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
